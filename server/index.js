import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, hashPassword, verifyPassword, logActivity, CATEGORIES } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '1mb' }));

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const now = () => new Date().toISOString();
const SESSION_DAYS = 7;

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setSessionCookie(res, token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  res.setHeader(
    'Set-Cookie',
    `mehfilo_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'mehfilo_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  return token;
}

function publicUser(row) {
  if (!row) return null;
  const artist = row.role === 'artist'
    ? db.prepare(
        `SELECT a.*, (SELECT COUNT(*) FROM performances p WHERE p.artist_id = a.id) AS performance_count
         FROM artists a WHERE a.user_id = ?`
      ).get(row.id)
    : null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    artist: artist ? artistOut(artist) : null,
  };
}

function artistOut(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    category: row.category,
    city: row.city,
    bio: row.bio,
    priceMin: row.price_min,
    priceMax: row.price_max,
    photoUrl: row.photo_url,
    status: row.status,
    userStatus: row.user_status ?? 'active',
    performanceCount: row.performance_count ?? 0,
    createdAt: row.created_at,
  };
}

function performanceOut(row) {
  return {
    id: row.id,
    artistId: row.artist_id,
    title: row.title,
    description: row.description,
    eventType: row.event_type,
    videoUrl: row.video_url,
    createdAt: row.created_at,
  };
}

function bookingOut(row) {
  return {
    id: row.id,
    artistId: row.artist_id,
    customerId: row.customer_id,
    artistName: row.artist_name,
    artistCategory: row.artist_category,
    artistUserId: row.artist_user_id,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    eventType: row.event_type,
    eventDate: row.event_date,
    location: row.location,
    budget: row.budget,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    messageCount: row.message_count ?? 0,
  };
}

const BOOKING_SELECT = `
  SELECT b.*, au.name AS artist_name, a.category AS artist_category, a.user_id AS artist_user_id,
         cu.name AS customer_name, cu.email AS customer_email,
         (SELECT COUNT(*) FROM messages m WHERE m.booking_id = b.id) AS message_count
  FROM bookings b
  JOIN artists a ON a.id = b.artist_id
  JOIN users au ON au.id = a.user_id
  JOIN users cu ON cu.id = b.customer_id
`;

function getBookingRow(id) {
  return db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(id);
}

function getArtistForUser(userId) {
  return db.prepare('SELECT * FROM artists WHERE user_id = ?').get(userId);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function fail(res, status, error) {
  return res.status(status).json({ error });
}

/* ------------------------------------------------------------------ */
/* Auth middleware                                                     */
/* ------------------------------------------------------------------ */

app.use((req, _res, next) => {
  req.user = null;
  const token = parseCookies(req).mehfilo_session;
  if (!token) return next();
  const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!session) return next();
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return next();
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
  if (user) req.user = user;
  next();
});

function requireAuth(req, res, next) {
  if (!req.user) return fail(res, 401, 'Please log in to continue.');
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return fail(res, 401, 'Please log in to continue.');
    if (req.user.role !== role) return fail(res, 403, 'You do not have access to this action.');
    if (req.user.status !== 'active') return fail(res, 403, 'Your account is suspended.');
    next();
  };
}

/* ------------------------------------------------------------------ */
/* Public                                                              */
/* ------------------------------------------------------------------ */

app.get('/api/categories', (_req, res) => {
  res.json({ categories: CATEGORIES });
});

app.get('/api/stats', (_req, res) => {
  const artists = db.prepare("SELECT COUNT(*) AS c FROM artists a JOIN users u ON u.id = a.user_id WHERE a.status = 'approved' AND u.status = 'active'").get().c;
  const performances = db.prepare("SELECT COUNT(*) AS c FROM performances p JOIN artists a ON a.id = p.artist_id JOIN users u ON u.id = a.user_id WHERE a.status = 'approved' AND u.status = 'active'").get().c;
  const bookings = db.prepare('SELECT COUNT(*) AS c FROM bookings').get().c;
  const cities = db.prepare("SELECT COUNT(DISTINCT city) AS c FROM artists a JOIN users u ON u.id = a.user_id WHERE a.status = 'approved' AND u.status = 'active'").get().c;
  res.json({
    artists, performances, bookings, cities,
    categories: CATEGORIES.length,
  });
});

app.get('/api/artists', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const city = String(req.query.city || '').trim();

  let rows = db.prepare(
    `SELECT a.*, u.name, u.status AS user_status,
            (SELECT COUNT(*) FROM performances p WHERE p.artist_id = a.id) AS performance_count
     FROM artists a JOIN users u ON u.id = a.user_id
     WHERE a.status = 'approved' AND u.status = 'active'
     ORDER BY a.created_at DESC`
  ).all();

  if (category) rows = rows.filter((r) => r.category === category);
  if (city) rows = rows.filter((r) => r.city === city);
  if (q) {
    rows = rows.filter((r) =>
      [r.name, r.city, r.bio, r.category].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }

  const cities = [...new Set(
    db.prepare(
      `SELECT DISTINCT a.city FROM artists a JOIN users u ON u.id = a.user_id
       WHERE a.status = 'approved' AND u.status = 'active' AND a.city != '' ORDER BY a.city`
    ).all().map((r) => r.city)
  )];

  res.json({ artists: rows.map(artistOut), cities });
});

app.get('/api/artists/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(
    `SELECT a.*, u.name, u.status AS user_status,
            (SELECT COUNT(*) FROM performances p WHERE p.artist_id = a.id) AS performance_count
     FROM artists a JOIN users u ON u.id = a.user_id WHERE a.id = ?`
  ).get(id);
  if (!row) return fail(res, 404, 'Artist not found.');

  const viewer = req.user;
  const isOwner = viewer && viewer.role === 'artist' && row.user_id === viewer.id;
  const isAdmin = viewer && viewer.role === 'admin';
  const isPublic = row.status === 'approved' && row.user_status === 'active';
  if (!isPublic && !isOwner && !isAdmin) return fail(res, 404, 'Artist not found.');

  const performances = db.prepare('SELECT * FROM performances WHERE artist_id = ? ORDER BY created_at DESC').all(id);
  res.json({ artist: artistOut(row), performances: performances.map(performanceOut) });
});

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role, category, city } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanRole = role === 'artist' ? 'artist' : 'customer';

  if (cleanName.length < 2) return fail(res, 400, 'Please enter your name.');
  if (!isEmail(cleanEmail)) return fail(res, 400, 'Please enter a valid email address.');
  if (String(password || '').length < 6) return fail(res, 400, 'Password must be at least 6 characters.');
  if (cleanRole === 'artist') {
    if (!CATEGORIES.includes(category)) return fail(res, 400, 'Please choose an artist category.');
    if (!String(city || '').trim()) return fail(res, 400, 'Please enter your city.');
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail)) {
    return fail(res, 409, 'An account with this email already exists.');
  }

  const info = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(cleanName, cleanEmail, hashPassword(String(password)), cleanRole, 'active', now());
  const userId = Number(info.lastInsertRowid);

  if (cleanRole === 'artist') {
    db.prepare(
      "INSERT INTO artists (user_id, category, city, bio, price_min, price_max, photo_url, status, created_at) VALUES (?, ?, ?, '', 0, 0, '', 'pending', ?)"
    ).run(userId, category, String(city).trim(), now());
    logActivity(userId, 'New artist registered', `${cleanName} joined as ${category} in ${String(city).trim()} and is waiting for approval.`);
  } else {
    logActivity(userId, 'New customer registered', `${cleanName} joined MEHFILO.`);
  }

  const token = createSession(userId);
  setSessionCookie(res, token);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.status(201).json({ user: publicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return fail(res, 401, 'Incorrect email or password.');
  }
  if (user.status !== 'active') return fail(res, 403, 'Your account is suspended. Please contact the admin.');

  const token = createSession(user.id);
  setSessionCookie(res, token);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = parseCookies(req).mehfilo_session;
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: publicUser(req.user) });
});

/* ------------------------------------------------------------------ */
/* Artist area                                                         */
/* ------------------------------------------------------------------ */

app.put('/api/artist/profile', requireRole('artist'), (req, res) => {
  const artist = getArtistForUser(req.user.id);
  if (!artist) return fail(res, 404, 'Artist profile not found.');

  const { name, category, city, bio, priceMin, priceMax, photoUrl } = req.body || {};
  const cleanName = String(name ?? req.user.name).trim();
  if (cleanName.length < 2) return fail(res, 400, 'Please enter your name.');
  if (!CATEGORIES.includes(category)) return fail(res, 400, 'Please choose a valid category.');
  if (!String(city || '').trim()) return fail(res, 400, 'Please enter your city.');

  const min = Math.max(0, Math.round(Number(priceMin) || 0));
  const max = Math.max(0, Math.round(Number(priceMax) || 0));
  if (max > 0 && max < min) return fail(res, 400, 'Maximum price must be higher than minimum price.');

  const cleanPhoto = String(photoUrl || '').trim();
  if (cleanPhoto && !isHttpUrl(cleanPhoto)) return fail(res, 400, 'Photo URL must start with http:// or https://.');

  db.prepare(
    'UPDATE artists SET category = ?, city = ?, bio = ?, price_min = ?, price_max = ?, photo_url = ? WHERE id = ?'
  ).run(category, String(city).trim(), String(bio || '').trim().slice(0, 1200), min, max, cleanPhoto, artist.id);
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(cleanName, req.user.id);
  logActivity(req.user.id, 'Profile updated', `${cleanName} updated their artist profile.`);

  const row = db.prepare(
    `SELECT a.*, u.name, u.status AS user_status,
            (SELECT COUNT(*) FROM performances p WHERE p.artist_id = a.id) AS performance_count
     FROM artists a JOIN users u ON u.id = a.user_id WHERE a.id = ?`
  ).get(artist.id);
  res.json({ artist: artistOut(row) });
});

app.post('/api/artist/performances', requireRole('artist'), (req, res) => {
  const artist = getArtistForUser(req.user.id);
  if (!artist) return fail(res, 404, 'Artist profile not found.');
  const title = String(req.body?.title || '').trim();
  const videoUrl = String(req.body?.videoUrl || '').trim();
  if (title.length < 2) return fail(res, 400, 'Please enter a performance title.');
  if (!isHttpUrl(videoUrl)) return fail(res, 400, 'Video URL must start with http:// or https://.');

  const info = db.prepare(
    'INSERT INTO performances (artist_id, title, description, event_type, video_url, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    artist.id,
    title.slice(0, 140),
    String(req.body?.description || '').trim().slice(0, 800),
    String(req.body?.eventType || '').trim().slice(0, 60),
    videoUrl,
    now()
  );
  logActivity(req.user.id, 'Performance added', `${req.user.name} added "${title}".`);
  const row = db.prepare('SELECT * FROM performances WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ performance: performanceOut(row) });
});

app.put('/api/artist/performances/:id', requireRole('artist'), (req, res) => {
  const artist = getArtistForUser(req.user.id);
  const perf = db.prepare('SELECT * FROM performances WHERE id = ?').get(Number(req.params.id));
  if (!perf || !artist || perf.artist_id !== artist.id) return fail(res, 404, 'Performance not found.');

  const title = String(req.body?.title ?? perf.title).trim();
  const videoUrl = String(req.body?.videoUrl ?? perf.video_url).trim();
  if (title.length < 2) return fail(res, 400, 'Please enter a performance title.');
  if (!isHttpUrl(videoUrl)) return fail(res, 400, 'Video URL must start with http:// or https://.');

  db.prepare(
    'UPDATE performances SET title = ?, description = ?, event_type = ?, video_url = ? WHERE id = ?'
  ).run(
    title.slice(0, 140),
    String(req.body?.description ?? perf.description).trim().slice(0, 800),
    String(req.body?.eventType ?? perf.event_type).trim().slice(0, 60),
    videoUrl,
    perf.id
  );
  logActivity(req.user.id, 'Performance updated', `${req.user.name} updated "${title}".`);
  res.json({ performance: performanceOut(db.prepare('SELECT * FROM performances WHERE id = ?').get(perf.id)) });
});

app.delete('/api/artist/performances/:id', requireRole('artist'), (req, res) => {
  const artist = getArtistForUser(req.user.id);
  const perf = db.prepare('SELECT * FROM performances WHERE id = ?').get(Number(req.params.id));
  if (!perf || !artist || perf.artist_id !== artist.id) return fail(res, 404, 'Performance not found.');
  db.prepare('DELETE FROM performances WHERE id = ?').run(perf.id);
  logActivity(req.user.id, 'Performance removed', `${req.user.name} removed "${perf.title}".`);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Bookings & messages                                                 */
/* ------------------------------------------------------------------ */

app.get('/api/bookings', requireAuth, (req, res) => {
  let rows;
  if (req.user.role === 'admin') {
    rows = db.prepare(`${BOOKING_SELECT} ORDER BY b.created_at DESC`).all();
  } else if (req.user.role === 'artist') {
    rows = db.prepare(`${BOOKING_SELECT} WHERE a.user_id = ? ORDER BY b.created_at DESC`).all(req.user.id);
  } else {
    rows = db.prepare(`${BOOKING_SELECT} WHERE b.customer_id = ? ORDER BY b.created_at DESC`).all(req.user.id);
  }
  res.json({ bookings: rows.map(bookingOut) });
});

app.post('/api/bookings', requireRole('customer'), (req, res) => {
  const { artistId, eventType, eventDate, location, budget, message } = req.body || {};
  const artist = db.prepare(
    `SELECT a.*, u.status AS user_status FROM artists a JOIN users u ON u.id = a.user_id WHERE a.id = ?`
  ).get(Number(artistId));
  if (!artist || artist.status !== 'approved' || artist.user_status !== 'active') {
    return fail(res, 404, 'This artist is not available for booking.');
  }
  const cleanEventType = String(eventType || '').trim();
  const cleanDate = String(eventDate || '').trim();
  const cleanLocation = String(location || '').trim();
  const cleanMessage = String(message || '').trim();

  if (!cleanEventType) return fail(res, 400, 'Please choose an event type.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return fail(res, 400, 'Please choose a valid event date.');
  if (new Date(`${cleanDate}T23:59:59`).getTime() < Date.now() - 24 * 60 * 60 * 1000) {
    return fail(res, 400, 'The event date must be today or later.');
  }
  if (!cleanLocation) return fail(res, 400, 'Please enter the event location.');
  if (cleanMessage.length < 10) return fail(res, 400, 'Please write a short message for the artist (at least 10 characters).');

  const info = db.prepare(
    'INSERT INTO bookings (artist_id, customer_id, event_type, event_date, location, budget, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    artist.id, req.user.id, cleanEventType.slice(0, 80), cleanDate, cleanLocation.slice(0, 160),
    String(budget || '').trim().slice(0, 60), cleanMessage.slice(0, 1500), 'pending', now()
  );
  const bookingId = Number(info.lastInsertRowid);
  db.prepare('INSERT INTO messages (booking_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)').run(
    bookingId, req.user.id, cleanMessage.slice(0, 1500), now()
  );
  logActivity(req.user.id, 'Booking requested', `${req.user.name} sent a booking request to ${artist.name}.`);
  res.status(201).json({ booking: bookingOut(getBookingRow(bookingId)) });
});

app.patch('/api/bookings/:id', requireAuth, (req, res) => {
  const booking = getBookingRow(Number(req.params.id));
  if (!booking) return fail(res, 404, 'Booking not found.');
  const status = String(req.body?.status || '');

  const isArtist = req.user.role === 'artist' && booking.artist_user_id === req.user.id;
  const isCustomer = req.user.role === 'customer' && booking.customer_id === req.user.id;
  const isAdmin = req.user.role === 'admin';

  const allowed = new Set(['accepted', 'declined', 'completed', 'cancelled', 'pending']);
  if (!allowed.has(status)) return fail(res, 400, 'Invalid booking status.');

  const current = booking.status;
  let ok = false;

  if (isArtist) {
    if (current === 'pending' && (status === 'accepted' || status === 'declined')) ok = true;
    if (current === 'accepted' && status === 'completed') ok = true;
  } else if (isCustomer) {
    if ((current === 'pending' || current === 'accepted') && status === 'cancelled') ok = true;
  } else if (isAdmin) {
    ok = true;
  }

  if (!ok) return fail(res, 403, 'This status change is not allowed.');

  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, booking.id);
  const labels = {
    accepted: 'accepted', declined: 'declined', completed: 'marked as completed',
    cancelled: 'cancelled', pending: 'reopened',
  };
  logActivity(req.user.id, 'Booking updated', `${req.user.name} ${labels[status]} the booking from ${booking.customer_name} to ${booking.artist_name}.`);
  res.json({ booking: bookingOut(getBookingRow(booking.id)) });
});

function canAccessBooking(user, booking) {
  if (!user || !booking) return false;
  return user.role === 'admin' || booking.customer_id === user.id || (user.role === 'artist' && booking.artist_user_id === user.id);
}

app.get('/api/bookings/:id/messages', requireAuth, (req, res) => {
  const booking = getBookingRow(Number(req.params.id));
  if (!booking) return fail(res, 404, 'Booking not found.');
  if (!canAccessBooking(req.user, booking)) return fail(res, 403, 'You do not have access to this conversation.');

  const messages = db.prepare(
    `SELECT m.id, m.booking_id, m.sender_id, m.body, m.created_at, u.name AS sender_name, u.role AS sender_role
     FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.booking_id = ? ORDER BY m.created_at ASC, m.id ASC`
  ).all(booking.id);
  res.json({
    messages: messages.map((m) => ({
      id: m.id, bookingId: m.booking_id, senderId: m.sender_id, body: m.body,
      createdAt: m.created_at, senderName: m.sender_name, senderRole: m.sender_role,
    })),
  });
});

app.post('/api/bookings/:id/messages', requireAuth, (req, res) => {
  const booking = getBookingRow(Number(req.params.id));
  if (!booking) return fail(res, 404, 'Booking not found.');
  if (!canAccessBooking(req.user, booking)) return fail(res, 403, 'You do not have access to this conversation.');
  if (['declined', 'cancelled'].includes(booking.status)) {
    return fail(res, 400, 'This booking is closed. Messages are no longer available.');
  }
  const body = String(req.body?.body || '').trim();
  if (!body) return fail(res, 400, 'Please type a message.');
  if (body.length > 1000) return fail(res, 400, 'Message is too long (maximum 1000 characters).');

  const info = db.prepare('INSERT INTO messages (booking_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)').run(
    booking.id, req.user.id, body, now()
  );
  const m = db.prepare(
    `SELECT m.id, m.booking_id, m.sender_id, m.body, m.created_at, u.name AS sender_name, u.role AS sender_role
     FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`
  ).get(Number(info.lastInsertRowid));
  res.status(201).json({
    message: {
      id: m.id, bookingId: m.booking_id, senderId: m.sender_id, body: m.body,
      createdAt: m.created_at, senderName: m.sender_name, senderRole: m.sender_role,
    },
  });
});

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

app.post('/api/reports', requireAuth, (req, res) => {
  const targetType = String(req.body?.targetType || '');
  const targetId = Number(req.body?.targetId);
  const reason = String(req.body?.reason || '').trim();
  if (!['profile', 'performance'].includes(targetType)) return fail(res, 400, 'Invalid report type.');
  if (reason.length < 10) return fail(res, 400, 'Please describe the problem in at least 10 characters.');

  let targetLabel = '';
  let ownerUserId = null;

  if (targetType === 'profile') {
    const artist = db.prepare(
      'SELECT a.*, u.name, u.id AS uid FROM artists a JOIN users u ON u.id = a.user_id WHERE a.id = ?'
    ).get(targetId);
    if (!artist) return fail(res, 404, 'Profile not found.');
    if (artist.uid === req.user.id) return fail(res, 400, 'You cannot report your own profile.');
    targetLabel = `${artist.name} — artist profile`;
    ownerUserId = artist.uid;
  } else {
    const perf = db.prepare(
      'SELECT p.*, u.name AS artist_name, a.user_id AS uid FROM performances p JOIN artists a ON a.id = p.artist_id JOIN users u ON u.id = a.user_id WHERE p.id = ?'
    ).get(targetId);
    if (!perf) return fail(res, 404, 'Performance not found.');
    if (perf.uid === req.user.id) return fail(res, 400, 'You cannot report your own performance.');
    targetLabel = `${perf.title} — ${perf.artist_name}`;
    ownerUserId = perf.uid;
  }

  const duplicate = db.prepare(
    "SELECT id FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'"
  ).get(req.user.id, targetType, targetId);
  if (duplicate) return fail(res, 409, 'You have already reported this content. The admin will review it.');

  db.prepare(
    'INSERT INTO reports (reporter_id, target_type, target_id, target_label, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, targetType, targetId, targetLabel, reason.slice(0, 1000), 'open', now());
  logActivity(req.user.id, 'Content reported', `${req.user.name} reported ${targetLabel}.`);
  res.status(201).json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

const adminOnly = requireRole('admin');

app.get('/api/admin/stats', adminOnly, (req, res) => {
  const one = (sql) => db.prepare(sql).get().c;
  const stats = {
    totalUsers: one('SELECT COUNT(*) AS c FROM users'),
    artists: one("SELECT COUNT(*) AS c FROM users WHERE role = 'artist'"),
    customers: one("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'"),
    pendingArtists: one("SELECT COUNT(*) AS c FROM artists WHERE status = 'pending'"),
    suspendedUsers: one("SELECT COUNT(*) AS c FROM users WHERE status = 'suspended'"),
    performances: one('SELECT COUNT(*) AS c FROM performances'),
    bookings: one('SELECT COUNT(*) AS c FROM bookings'),
    pendingBookings: one("SELECT COUNT(*) AS c FROM bookings WHERE status = 'pending'"),
    openReports: one("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'"),
  };
  const activity = db.prepare(
    `SELECT ac.id, ac.action, ac.detail, ac.created_at, u.name AS user_name, u.role AS user_role
     FROM activity ac LEFT JOIN users u ON u.id = ac.user_id ORDER BY ac.created_at DESC, ac.id DESC LIMIT 25`
  ).all().map((a) => ({
    id: a.id, action: a.action, detail: a.detail, createdAt: a.created_at,
    userName: a.user_name || 'System', userRole: a.user_role || 'system',
  }));
  const recentBookings = db.prepare(`${BOOKING_SELECT} ORDER BY b.created_at DESC, b.id DESC LIMIT 6`).all().map(bookingOut);
  res.json({ stats, activity, recentBookings });
});

app.get('/api/admin/users', adminOnly, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = db.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.status, u.created_at,
            a.id AS artist_id, a.category AS artist_category, a.status AS artist_status, a.city AS artist_city
     FROM users u LEFT JOIN artists a ON a.user_id = u.id ORDER BY u.created_at DESC`
  ).all();
  if (q) {
    rows = rows.filter((r) => [r.name, r.email, r.role].some((v) => String(v).toLowerCase().includes(q)));
  }
  res.json({
    users: rows.map((r) => ({
      id: r.id, name: r.name, email: r.email, role: r.role, status: r.status, createdAt: r.created_at,
      artistId: r.artist_id, artistCategory: r.artist_category, artistStatus: r.artist_status, artistCity: r.artist_city,
    })),
  });
});

app.patch('/api/admin/users/:id', adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '');
  if (!['active', 'suspended'].includes(status)) return fail(res, 400, 'Invalid status.');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return fail(res, 404, 'User not found.');
  if (user.role === 'admin') return fail(res, 400, 'Admin accounts cannot be suspended.');
  if (user.id === req.user.id) return fail(res, 400, 'You cannot change your own account.');

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, id);
  if (status === 'suspended') {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  logActivity(req.user.id, status === 'suspended' ? 'User suspended' : 'User reactivated', `${req.user.name} ${status === 'suspended' ? 'suspended' : 'reactivated'} ${user.name} (${user.email}).`);
  res.json({ ok: true });
});

app.get('/api/admin/artists', adminOnly, (req, res) => {
  const status = String(req.query.status || '').trim();
  let rows = db.prepare(
    `SELECT a.*, u.name, u.email, u.status AS user_status,
            (SELECT COUNT(*) FROM performances p WHERE p.artist_id = a.id) AS performance_count
     FROM artists a JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC`
  ).all();
  if (status) rows = rows.filter((r) => r.status === status);
  res.json({ artists: rows.map(artistOut) });
});

app.patch('/api/admin/artists/:id', adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '');
  if (!['pending', 'approved', 'rejected'].includes(status)) return fail(res, 400, 'Invalid status.');
  const artist = db.prepare('SELECT a.*, u.name FROM artists a JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(id);
  if (!artist) return fail(res, 404, 'Artist not found.');

  db.prepare('UPDATE artists SET status = ? WHERE id = ?').run(status, id);
  const verb = status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'moved back to pending';
  logActivity(req.user.id, 'Artist profile ' + verb, `${req.user.name} ${verb} the profile of ${artist.name}.`);
  res.json({ ok: true });
});

app.get('/api/admin/reports', adminOnly, (_req, res) => {
  const rows = db.prepare(
    `SELECT r.*, u.name AS reporter_name, u.email AS reporter_email
     FROM reports r JOIN users u ON u.id = r.reporter_id
     ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC`
  ).all();
  res.json({
    reports: rows.map((r) => ({
      id: r.id, reporterName: r.reporter_name, reporterEmail: r.reporter_email,
      targetType: r.target_type, targetId: r.target_id, targetLabel: r.target_label,
      reason: r.reason, status: r.status, createdAt: r.created_at,
    })),
  });
});

app.patch('/api/admin/reports/:id', adminOnly, (req, res) => {
  const id = Number(req.params.id);
  const action = String(req.body?.action || '');
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  if (!report) return fail(res, 404, 'Report not found.');
  if (!['dismiss', 'remove'].includes(action)) return fail(res, 400, 'Invalid action.');
  if (report.status !== 'open') return fail(res, 400, 'This report is already closed.');

  if (action === 'dismiss') {
    db.prepare("UPDATE reports SET status = 'dismissed' WHERE id = ?").run(id);
    logActivity(req.user.id, 'Report dismissed', `${req.user.name} dismissed the report on ${report.target_label}.`);
  } else {
    let removed = '';
    if (report.target_type === 'performance') {
      const perf = db.prepare('SELECT id, title FROM performances WHERE id = ?').get(report.target_id);
      if (perf) {
        db.prepare('DELETE FROM performances WHERE id = ?').run(perf.id);
        removed = `Removed performance "${perf.title}".`;
      }
    } else {
      const artist = db.prepare('SELECT id, name FROM artists WHERE id = ?').get(report.target_id);
      if (artist) {
        db.prepare("UPDATE artists SET status = 'rejected' WHERE id = ?").run(artist.id);
        removed = `Removed profile of ${artist.name}.`;
      }
    }
    db.prepare("UPDATE reports SET status = 'resolved' WHERE id = ?").run(id);
    logActivity(req.user.id, 'Report resolved', `${req.user.name} resolved the report on ${report.target_label}. ${removed}`.trim());
  }
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Static frontend                                                     */
/* ------------------------------------------------------------------ */

const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use('/api', (_req, res) => fail(res, 404, 'API route not found.'));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`MEHFILO server running on http://localhost:${PORT}`);
});
