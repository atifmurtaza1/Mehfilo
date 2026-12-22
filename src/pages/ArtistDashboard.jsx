import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, formatPrice } from '../api.js';
import {
  Alert, Avatar, BookingDetails, BookingThread, CATEGORY_META, EmptyState, EVENT_TYPES,
  Modal, PerformanceCard, Spinner, StatusBadge,
} from '../components.jsx';
import { useAuth } from '../auth.jsx';

const TABS = [
  { id: 'profile', label: '🎨 Profile' },
  { id: 'performances', label: '🎬 Performances' },
  { id: 'bookings', label: '📩 Booking requests' },
];

export default function ArtistDashboard() {
  const { user, refresh } = useAuth();
  const [tab, setTab] = useState('profile');
  const [artist, setArtist] = useState(null);
  const [performances, setPerformances] = useState([]);
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // performance object or 'new'
  const [threadId, setThreadId] = useState(null);
  const [success, setSuccess] = useState('');

  const artistId = user.artist?.id;

  useEffect(() => {
    if (!artistId) return;
    api(`/artists/${artistId}`)
      .then((d) => { setArtist(d.artist); setPerformances(d.performances); })
      .catch((e) => setError(e.message));
    api('/bookings')
      .then((d) => setBookings(d.bookings))
      .catch((e) => setError(e.message));
  }, [artistId]);

  async function saveProfile(payload) {
    const d = await api('/artist/profile', { method: 'PUT', body: payload });
    setArtist(d.artist);
    await refresh();
  }

  async function updateBooking(booking, status) {
    setError('');
    try {
      const d = await api(`/bookings/${booking.id}`, { method: 'PATCH', body: { status } });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? d.booking : b)));
      setSuccess(`Booking marked as ${status}.`);
    } catch (e) {
      setError(e.message);
    }
  }

  if (!user.artist) return <div className="page"><div className="container"><Spinner /></div></div>;
  if (!artist) return <div className="page"><div className="container">{error ? <Alert kind="error">{error}</Alert> : <Spinner label="Loading dashboard…" />}</div></div>;

  const pendingCount = bookings?.filter((b) => b.status === 'pending').length || 0;

  return (
    <div className="page">
      <div className="container">
        <div className="dash-head">
          <div className="dash-id">
            <Avatar name={artist.name} src={artist.photoUrl} size={72} />
            <div>
              <p className="eyebrow"><span className="eyebrow-bar" />Artist dashboard</p>
              <h1>Welcome, {artist.name.split(' ')[0]}</h1>
              <p className="muted small">Results for <strong>{artist.name}</strong> · {artist.category} · {formatPrice(artist.priceMin, artist.priceMax)}</p>
            </div>
          </div>
          <div className="dash-head-actions">
            <Link to={`/artists/${artist.id}`} className="btn btn-ghost btn-sm">View public profile ↗</Link>
          </div>
        </div>

        {artist.status === 'pending' && (
          <Alert kind="info">⏳ Your profile is waiting for admin approval. Customers cannot see it yet. You can still complete your profile and add performances.</Alert>
        )}
        {artist.status === 'rejected' && (
          <Alert kind="error">Your profile is not approved at the moment. Please contact the admin for more information.</Alert>
        )}
        {success && <Alert kind="success">{success}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}

        <div className="stat-row">
          <div className="stat-card"><span>Profile status</span><strong><StatusBadge status={artist.status} /></strong></div>
          <div className="stat-card"><span>Performances</span><strong>{performances.length}</strong></div>
          <div className="stat-card"><span>Booking requests</span><strong>{bookings ? bookings.length : '—'}</strong></div>
          <div className="stat-card"><span>Waiting for reply</span><strong>{bookings ? pendingCount : '—'}</strong></div>
        </div>

        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => { setTab(t.id); setSuccess(''); }}>
              {t.label}{t.id === 'bookings' && pendingCount > 0 ? <span className="tab-count">{pendingCount}</span> : null}
            </button>
          ))}
        </div>

        {tab === 'profile' && <ProfileForm artist={artist} onSave={saveProfile} />}

        {tab === 'performances' && (
          <section className="card">
            <div className="card-head-row">
              <div>
                <h2 className="card-title">Your performances</h2>
                <p className="muted small">Add videos so customers can see your work. A video link is required for each performance.</p>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>+ Add performance</button>
            </div>
            {performances.length === 0 ? (
              <EmptyState icon="🎬" title="No performances yet" action={<button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>Add your first performance</button>}>
                Performances show customers what you can do on stage.
              </EmptyState>
            ) : (
              <div className="perf-grid">
                {performances.map((p) => (
                  <PerformanceCard
                    key={p.id}
                    performance={p}
                    actions={
                      <span className="row-actions">
                        <button type="button" className="link-btn" onClick={() => setEditing(p)}>Edit</button>
                        <DeletePerformance
                          performance={p}
                          onDeleted={() => {
                            setPerformances((prev) => prev.filter((x) => x.id !== p.id));
                            setArtist((a) => ({ ...a, performanceCount: Math.max(0, a.performanceCount - 1) }));
                            setSuccess(`"${p.title}" was removed.`);
                            refresh();
                          }}
                        />
                      </span>
                    }
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'bookings' && (
          <section>
            {!bookings ? (
              <Spinner label="Loading booking requests…" />
            ) : bookings.length === 0 ? (
              <EmptyState icon="📩" title="No booking requests yet">
                When a customer sends you a request, it will appear here.
              </EmptyState>
            ) : (
              <div className="booking-list">
                {bookings.map((b) => (
                  <article className="card booking-card" key={b.id}>
                    <div className="booking-head">
                      <div className="booking-who">
                        <Avatar name={b.customerName} size={44} />
                        <div>
                          <h3>{b.customerName}</h3>
                          <span className="muted small">Requested {formatDate(b.createdAt)} · {b.customerEmail}</span>
                        </div>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                    <BookingDetails booking={b} />
                    {b.message && <blockquote className="booking-quote">“{b.message}”</blockquote>}
                    <div className="booking-actions">
                      {b.status === 'pending' && (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => updateBooking(b, 'accepted')}>Accept booking</button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateBooking(b, 'declined')}>Decline</button>
                        </>
                      )}
                      {b.status === 'accepted' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => updateBooking(b, 'completed')}>Mark as completed</button>
                      )}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setThreadId(threadId === b.id ? null : b.id)}>
                        💬 Messages ({b.messageCount})
                      </button>
                    </div>
                    {threadId === b.id && <BookingThread booking={b} user={user} onSent={() => api('/bookings').then((d) => setBookings(d.bookings)).catch(() => {})} />}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {editing && (
        <PerformanceModal
          artistId={artist.id}
          performance={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(p, isNew) => {
            setPerformances((prev) => (isNew ? [p, ...prev] : prev.map((x) => (x.id === p.id ? p : x))));
            setArtist((a) => ({ ...a, performanceCount: isNew ? a.performanceCount + 1 : a.performanceCount }));
            setEditing(null);
            setSuccess(isNew ? `"${p.title}" was added.` : `"${p.title}" was updated.`);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function ProfileForm({ artist, onSave }) {
  const [form, setForm] = useState({
    name: artist.name,
    category: artist.category,
    city: artist.city,
    priceMin: artist.priceMin || '',
    priceMax: artist.priceMax || '',
    photoUrl: artist.photoUrl || '',
    bio: artist.bio || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function update(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSave(form);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">Profile details</h2>
      <p className="muted small">This information appears on your public profile.</p>
      <form className="form form-narrow" onSubmit={submit}>
        <Alert kind="error">{error}</Alert>
        {saved && <Alert kind="success">Profile saved.</Alert>}
        <div className="field-row">
          <div className="field">
            <label htmlFor="ap-name">Display name</label>
            <input id="ap-name" value={form.name} onChange={(e) => update('name', e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="ap-category">Category</label>
            <select id="ap-category" value={form.category} onChange={(e) => update('category', e.target.value)}>
              {Object.entries(CATEGORY_META).map(([name, meta]) => (
                <option key={name} value={name}>{meta.icon} {name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="ap-city">City</label>
            <input id="ap-city" value={form.city} onChange={(e) => update('city', e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="ap-photo">Photo URL (optional)</label>
            <input id="ap-photo" value={form.photoUrl} onChange={(e) => update('photoUrl', e.target.value)} placeholder="https://…" />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="ap-min">Minimum price (Rs)</label>
            <input id="ap-min" type="number" min="0" value={form.priceMin} onChange={(e) => update('priceMin', e.target.value)} placeholder="25000" />
          </div>
          <div className="field">
            <label htmlFor="ap-max">Maximum price (Rs)</label>
            <input id="ap-max" type="number" min="0" value={form.priceMax} onChange={(e) => update('priceMax', e.target.value)} placeholder="60000" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="ap-bio">About you</label>
          <textarea id="ap-bio" rows={5} value={form.bio} onChange={(e) => update('bio', e.target.value)} placeholder="Tell customers about your work, experience and the events you perform at." maxLength={1200} />
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
        </div>
      </form>
    </section>
  );
}

function DeletePerformance({ performance, onDeleted }) {
  const [busy, setBusy] = useState(false);
  async function del() {
    if (!window.confirm(`Remove "${performance.title}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await api(`/artist/performances/${performance.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (e) {
      window.alert(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <button type="button" className="link-btn link-danger" onClick={del} disabled={busy}>{busy ? 'Removing…' : 'Delete'}</button>;
}

function PerformanceModal({ performance, onClose, onSaved }) {
  const isNew = !performance;
  const [form, setForm] = useState({
    title: performance?.title || '',
    eventType: performance?.eventType || 'Wedding',
    videoUrl: performance?.videoUrl || '',
    description: performance?.description || '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function update(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const d = isNew
        ? await api('/artist/performances', { method: 'POST', body: form })
        : await api(`/artist/performances/${performance.id}`, { method: 'PUT', body: form });
      onSaved(d.performance, isNew);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={isNew ? 'Add performance' : 'Edit performance'} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <Alert kind="error">{error}</Alert>
        <div className="field-row">
          <div className="field">
            <label htmlFor="pf-title">Title</label>
            <input id="pf-title" value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="e.g. Ghazal Night — Live in Lahore" required />
          </div>
          <div className="field">
            <label htmlFor="pf-type">Event type</label>
            <select id="pf-type" value={form.eventType} onChange={(e) => update('eventType', e.target.value)}>
              {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="pf-url">Video URL</label>
          <input id="pf-url" value={form.videoUrl} onChange={(e) => update('videoUrl', e.target.value)} placeholder="https://…" required />
          <span className="hint">Paste a link to a YouTube video, a video file (.mp4) or any page with your performance.</span>
        </div>
        <div className="field">
          <label htmlFor="pf-desc">Description (optional)</label>
          <textarea id="pf-desc" rows={3} value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="What happens in this performance?" maxLength={800} />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add performance' : 'Save changes'}</button>
        </div>
      </form>
    </Modal>
  );
}
