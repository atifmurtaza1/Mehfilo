import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'mehfilo.db'));
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const check = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(check, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const CATEGORIES = ['Singers', 'Musicians', 'Dancers', 'Visual artists', 'Performers'];

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('artist','customer','admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS artists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    price_min INTEGER NOT NULL DEFAULT 0,
    price_max INTEGER NOT NULL DEFAULT 0,
    photo_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS performances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL DEFAULT '',
    video_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    event_date TEXT NOT NULL,
    location TEXT NOT NULL,
    budget TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','completed','cancelled')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('profile','performance')),
    target_id INTEGER NOT NULL,
    target_label TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
`);

export function logActivity(userId, action, detail = '') {
  db.prepare('INSERT INTO activity (user_id, action, detail, created_at) VALUES (?, ?, ?, ?)').run(
    userId ?? null,
    action,
    detail,
    new Date().toISOString()
  );
}

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

function daysAhead(n) {
  return new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function seed() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return;

  const addUser = (name, email, password, role, createdAt, status = 'active') => {
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(name, email, hashPassword(password), role, status, createdAt);
    return Number(info.lastInsertRowid);
  };

  const addArtist = (userId, category, city, bio, priceMin, priceMax, status, createdAt) => {
    const info = db
      .prepare(
        'INSERT INTO artists (user_id, category, city, bio, price_min, price_max, photo_url, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(userId, category, city, bio, priceMin, priceMax, '', status, createdAt);
    return Number(info.lastInsertRowid);
  };

  const addPerformance = (artistId, title, description, eventType, videoUrl, createdAt) => {
    db.prepare(
      'INSERT INTO performances (artist_id, title, description, event_type, video_url, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(artistId, title, description, eventType, videoUrl, createdAt);
  };

  const adminId = addUser('MEHFILO Admin', 'admin@mehfilo.com', 'admin123', 'admin', daysAgo(60));
  const aishaId = addUser('Aisha Rehman', 'aisha@example.com', 'password123', 'customer', daysAgo(24));
  const omarId = addUser('Omar Siddiqui', 'omar@example.com', 'password123', 'customer', daysAgo(15));

  const artists = [
    {
      name: 'Zara Khan', email: 'zara@example.com', category: 'Singers', city: 'Lahore',
      bio: 'Ghazal and playback singer with ten years on stage. Zara performs at weddings, mehfils and private gatherings with a live acoustic ensemble.',
      priceMin: 25000, priceMax: 60000,
      performances: [
        ['Ghazal Night — Live in Lahore', 'A three-song ghazal set recorded at a rooftop mehfil.', 'Private gathering', 'https://example.com/videos/zara-ghazal'],
        ['Wedding Sangeet Set', 'Upbeat playback songs for a sangeet evening.', 'Wedding', 'https://example.com/videos/zara-sangeet'],
        ['Acoustic Cover Session', 'Voice and guitar session in a studio setting.', 'Concert', 'https://example.com/videos/zara-acoustic'],
      ],
    },
    {
      name: 'Hamza Ali', email: 'hamza@example.com', category: 'Singers', city: 'Karachi',
      bio: 'Sufi and qawwali vocalist. Hamza leads a five-piece qawwali group and brings an energetic traditional sound to formal events.',
      priceMin: 30000, priceMax: 75000,
      performances: [
        ['Sufi Evening at the Shrine', 'A live qawwali recording from a Sufi evening.', 'Concert', 'https://example.com/videos/hamza-sufi'],
        ['Qawwali for a Mehfil', 'Traditional qawwali performance for an intimate gathering.', 'Private gathering', 'https://example.com/videos/hamza-mehfil'],
      ],
    },
    {
      name: 'Bilal Ahmed', email: 'bilal@example.com', category: 'Musicians', city: 'Islamabad',
      bio: 'Guitarist, composer and music producer. Bilal plays instrumental sets and also builds custom background music for events.',
      priceMin: 20000, priceMax: 50000,
      performances: [
        ['Instrumental Guitar Set', 'Fingerstyle guitar instrumentals for a calm evening.', 'Corporate event', 'https://example.com/videos/bilal-guitar'],
        ['Studio Jam — Fusion', 'Guitar and keys fusion improvisation.', 'Concert', 'https://example.com/videos/bilal-fusion'],
      ],
    },
    {
      name: 'Sana Malik', email: 'sana@example.com', category: 'Dancers', city: 'Lahore',
      bio: 'Kathak and contemporary dancer and choreographer. Sana creates stage performances for weddings and cultural events.',
      priceMin: 22000, priceMax: 55000,
      performances: [
        ['Kathak — Tarana', 'A classical Kathak piece performed on stage.', 'Concert', 'https://example.com/videos/sana-kathak'],
        ['Mehndi Dance Medley', 'A lively choreography for a mehndi night.', 'Wedding', 'https://example.com/videos/sana-mehndi'],
      ],
    },
    {
      name: 'Rehan Qureshi', email: 'rehan@example.com', category: 'Performers', city: 'Multan',
      bio: 'Stand-up performer and stage host. Rehan keeps audiences engaged with comedy, improvisation and event hosting.',
      priceMin: 15000, priceMax: 40000,
      performances: [
        ['Stand-up — City Stories', 'A twenty-minute comedy set recorded live.', 'Private gathering', 'https://example.com/videos/rehan-standup'],
        ['Event Hosting Showreel', 'Highlights of stage hosting and audience work.', 'Corporate event', 'https://example.com/videos/rehan-host'],
      ],
    },
    {
      name: 'Mehreen Fatima', email: 'mehreen@example.com', category: 'Visual artists', city: 'Karachi',
      bio: 'Calligrapher and live painter. Mehreen creates live art at events and exhibits her calligraphy work through her profile.',
      priceMin: 18000, priceMax: 45000,
      performances: [
        ['Live Calligraphy Wall', 'A live calligraphy installation at an exhibition.', 'Private gathering', 'https://example.com/videos/mehreen-calligraphy'],
        ['Portrait in Twenty Minutes', 'A speed painting demonstration.', 'Corporate event', 'https://example.com/videos/mehreen-portrait'],
      ],
    },
    {
      name: 'Usman Tariq', email: 'usman@example.com', category: 'Musicians', city: 'Faisalabad',
      bio: 'Tabla player and percussionist. Usman performs with classical and folk ensembles and runs percussion workshops.',
      priceMin: 12000, priceMax: 35000,
      performances: [
        ['Tabla Solo — Teentaal', 'A classical tabla solo in Teentaal.', 'Concert', 'https://example.com/videos/usman-tabla'],
      ],
    },
    {
      name: 'Areeba Shah', email: 'areeba@example.com', category: 'Dancers', city: 'Islamabad',
      bio: 'Folk and Bollywood dancer. Areeba designs group dance performances for weddings and festivals.',
      priceMin: 16000, priceMax: 42000,
      performances: [
        ['Folk Dance — Punjab', 'A traditional folk dance stage performance.', 'Concert', 'https://example.com/videos/areeba-folk'],
        ['Bollywood Medley', 'A group medley performance for a reception.', 'Wedding', 'https://example.com/videos/areeba-medley'],
      ],
    },
  ];

  const ids = {};
  artists.forEach((a, i) => {
    const userId = addUser(a.name, a.email, 'password123', 'artist', daysAgo(20 - i));
    const artistId = addArtist(userId, a.category, a.city, a.bio, a.priceMin, a.priceMax, 'approved', daysAgo(20 - i));
    ids[a.email] = artistId;
    a.performances.forEach((p, j) => addPerformance(artistId, p[0], p[1], p[2], p[3], daysAgo(18 - i - j)));
  });

  // A pending artist, so the admin approval screen has work to show.
  const pendingUser = addUser('Danish Ali', 'danish@example.com', 'password123', 'artist', daysAgo(1));
  const pendingArtist = addArtist(
    pendingUser, 'Singers', 'Peshawar',
    'Folk and modern vocalist. I perform at family gatherings and small concerts.', 14000, 30000, 'pending', daysAgo(1)
  );
  addPerformance(pendingArtist, 'Folk Song Session', 'A short folk song performance recorded at home.', 'Private gathering', 'https://example.com/videos/danish-folk', daysAgo(1));

  // Bookings
  const addBooking = (artistId, customerId, eventType, eventDate, location, budget, message, status, createdAt) => {
    const info = db
      .prepare(
        'INSERT INTO bookings (artist_id, customer_id, event_type, event_date, location, budget, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(artistId, customerId, eventType, eventDate, location, budget, message, status, createdAt);
    return Number(info.lastInsertRowid);
  };
  const addMessage = (bookingId, senderId, body, createdAt) => {
    db.prepare('INSERT INTO messages (booking_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)').run(
      bookingId, senderId, body, createdAt
    );
  };

  const zaraUser = db.prepare("SELECT user_id FROM artists WHERE id = ?").get(ids['zara@example.com']).user_id;

  const b1 = addBooking(
    ids['zara@example.com'], aishaId, 'Wedding', daysAhead(21), 'Pearl Continental, Lahore', 'Rs 45,000 - 60,000',
    'Assalam-o-Alaikum Zara. We are looking for a singer for our sangeet night. Around 200 guests. Are you available?',
    'accepted', daysAgo(6)
  );
  addMessage(b1, aishaId, 'Assalam-o-Alaikum Zara. We are looking for a singer for our sangeet night. Are you available?', daysAgo(6));
  addMessage(b1, zaraUser, 'Walaikum Assalam Aisha! Yes, that date is open. I can do a 90-minute set with my acoustic ensemble.', daysAgo(5));
  addMessage(b1, aishaId, 'That sounds perfect. Can you share your sound requirements?', daysAgo(4));
  addMessage(b1, zaraUser, 'I need two microphones, a mixer and one monitor. If the venue has a sound system, I can work with it.', daysAgo(4));

  addBooking(
    ids['bilal@example.com'], aishaId, 'Corporate event', daysAhead(35), 'Blue Area, Islamabad', 'Rs 30,000 - 45,000',
    'Hello Bilal, we need instrumental background music for an annual dinner. Please let us know your availability.', 'pending', daysAgo(2)
  );
  const b3 = addBooking(
    ids['sana@example.com'], omarId, 'Wedding', daysAhead(14), 'Royal Palm, Lahore', 'Rs 40,000 - 55,000',
    'Hi Sana, we would love a Kathak and contemporary fusion piece for our mehndi. Can you share your team size?', 'pending', daysAgo(1)
  );
  addMessage(b3, omarId, 'Hi Sana, we would love a Kathak and contemporary fusion piece for our mehndi.', daysAgo(1));
  addBooking(
    ids['usman@example.com'], aishaId, 'Concert', daysAhead(-20), 'Alhamra Arts Council, Lahore', 'Rs 20,000 - 30,000',
    'We need a tabla player for a classical concert. Thank you for the beautiful performance!', 'completed', daysAgo(40)
  );

  // Reports for the admin moderation screen
  db.prepare(
    'INSERT INTO reports (reporter_id, target_type, target_id, target_label, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    aishaId, 'performance',
    db.prepare("SELECT id FROM performances WHERE artist_id = ? LIMIT 1").get(ids['areeba@example.com']).id,
    'Folk Dance — Punjab — Areeba Shah',
    'The video link does not show the artist. It looks like a random clip.', 'open', daysAgo(2)
  );

  logActivity(adminId, 'Platform started', 'MEHFILO demo data was loaded.');
}

seed();
