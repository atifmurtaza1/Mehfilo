import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, formatPrice, formatDate } from '../api.js';
import {
  Alert, Avatar, BookingThread, CATEGORY_META, CategoryChip, EmptyState, EVENT_TYPES, Modal,
  PerformanceCard, ReportForm, Spinner,
} from '../components.jsx';
import { useAuth } from '../auth.jsx';

function todayStr(offset = 0) {
  const d = new Date(Date.now() + offset * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function ArtistProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reportTarget, setReportTarget] = useState(null);
  const [booking, setBooking] = useState(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    api(`/artists/${id}`)
      .then((d) => { if (active) setData(d); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [id]);

  if (error) {
    return (
      <div className="page"><div className="container">
        <EmptyState icon="🎭" title="Artist not found" action={<Link className="btn btn-primary" to="/discover">Back to discover</Link>}>
          {error}
        </EmptyState>
      </div></div>
    );
  }
  if (!data) return <div className="page"><div className="container"><Spinner label="Loading profile…" /></div></div>;

  const { artist, performances } = data;
  const isOwner = user && user.role === 'artist' && user.artist?.id === artist.id;
  const isCustomer = user && user.role === 'customer';
  const canReport = user && !isOwner && user.role !== 'admin';
  const meta = CATEGORY_META[artist.category];

  return (
    <div className="page">
      <div className="container">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/discover">Discover</Link> <span>/</span> <Link to={`/discover?category=${encodeURIComponent(artist.category)}`}>{artist.category}</Link> <span>/</span> <span>{artist.name}</span>
        </nav>

        <section className="profile-head card">
          <div className="profile-id">
            <Avatar name={artist.name} src={artist.photoUrl} size={104} />
            <div>
              <div className="profile-badges">
                <CategoryChip category={artist.category} />
                {artist.status !== 'approved' && <span className={`badge badge-${artist.status}`}>{artist.status}</span>}
              </div>
              <h1>{artist.name}</h1>
              <p className="profile-sub">📍 {artist.city || 'Pakistan'} · Member since {formatDate(artist.createdAt)}</p>
              <p className="profile-price">{formatPrice(artist.priceMin, artist.priceMax)}</p>
            </div>
          </div>
          <div className="profile-actions">
            {isOwner ? (
              <Link to="/artist" className="btn btn-primary">Edit profile & performances</Link>
            ) : isCustomer ? (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setBooking(true)}>📩 Send booking request</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportTarget({ type: 'profile', id: artist.id })}>Report profile</button>
              </>
            ) : !user ? (
              <>
                <Link to={`/login?next=/artists/${artist.id}`} className="btn btn-primary">Log in to book</Link>
                <Link to="/register?role=customer" className="btn btn-ghost">Create customer account</Link>
              </>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportTarget({ type: 'profile', id: artist.id })}>Report profile</button>
            )}
          </div>
        </section>

        <div className="profile-grid">
          <section className="card">
            <h2 className="card-title"><span aria-hidden="true">{meta?.icon}</span> About {artist.name.split(' ')[0]}</h2>
            <p className="profile-bio">{artist.bio || 'This artist has not added a bio yet.'}</p>
            <div className="profile-stats">
              <div><strong>{artist.performanceCount}</strong><span>Performances</span></div>
              <div><strong>{artist.city || '—'}</strong><span>Based in</span></div>
              <div><strong>{artist.category}</strong><span>Category</span></div>
            </div>
          </section>

          <aside className="card booking-cta">
            <h3>Book {artist.name.split(' ')[0]} for your event</h3>
            <p>Send your event date, location and budget. The artist replies and you plan the details together in one place.</p>
            {isCustomer ? (
              <button type="button" className="btn btn-primary" onClick={() => setBooking(true)}>Start a booking request</button>
            ) : isOwner ? (
              <Link to="/artist" className="btn btn-ghost">Open artist dashboard</Link>
            ) : !user ? (
              <Link to={`/login?next=/artists/${artist.id}`} className="btn btn-primary">Log in as a customer</Link>
            ) : (
              <p className="muted small">Only customer accounts can send booking requests.</p>
            )}
            <ul className="tick-list">
              <li>Direct contact with the artist</li>
              <li>MEHFILO does not collect payments</li>
              <li>Track every request in your dashboard</li>
            </ul>
          </aside>
        </div>

        <section className="section-tight">
          <div className="section-head section-head-row">
            <div>
              <p className="eyebrow"><span className="eyebrow-bar" />Performances</p>
              <h2>Watch {artist.name.split(' ')[0]} on stage</h2>
            </div>
          </div>
          {performances.length === 0 ? (
            <EmptyState icon="🎬" title="No performances yet">
              {isOwner ? 'Add your first performance from your dashboard.' : 'This artist has not added performances yet.'}
            </EmptyState>
          ) : (
            <div className="perf-grid">
              {performances.map((p) => (
                <PerformanceCard
                  key={p.id}
                  performance={p}
                  actions={canReport ? (
                    <button type="button" className="link-btn" onClick={() => setReportTarget({ type: 'performance', id: p.id })}>
                      Report
                    </button>
                  ) : null}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {booking && (
        <BookingModal
          artist={artist}
          onClose={() => setBooking(false)}
          onCreated={(b) => { setBooking(null); navigate('/customer', { state: { highlight: b.id } }); }}
        />
      )}

      {reportTarget && (
        <Modal title="Report content" onClose={() => setReportTarget(null)}>
          <p className="muted small">Tell the admin what is wrong. Reports are reviewed before any action is taken.</p>
          <ReportForm targetType={reportTarget.type} targetId={reportTarget.id} />
        </Modal>
      )}
    </div>
  );
}

function BookingModal({ artist, onClose, onCreated }) {
  const [form, setForm] = useState({
    eventType: 'Wedding',
    eventDate: todayStr(14),
    location: '',
    budget: '',
    message: '',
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
      const d = await api('/bookings', { method: 'POST', body: { artistId: artist.id, ...form } });
      onCreated(d.booking);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Book ${artist.name}`} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <Alert kind="error">{error}</Alert>
        <div className="field-row">
          <div className="field">
            <label htmlFor="bk-type">Event type</label>
            <select id="bk-type" value={form.eventType} onChange={(e) => update('eventType', e.target.value)}>
              {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="bk-date">Event date</label>
            <input id="bk-date" type="date" value={form.eventDate} min={todayStr(0)} onChange={(e) => update('eventDate', e.target.value)} required />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="bk-loc">Location</label>
            <input id="bk-loc" value={form.location} onChange={(e) => update('location', e.target.value)} placeholder="Venue and city" required />
          </div>
          <div className="field">
            <label htmlFor="bk-budget">Budget (optional)</label>
            <input id="bk-budget" value={form.budget} onChange={(e) => update('budget', e.target.value)} placeholder="e.g. Rs 40,000 – 50,000" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="bk-msg">Message to the artist</label>
          <textarea
            id="bk-msg"
            rows={4}
            value={form.message}
            onChange={(e) => update('message', e.target.value)}
            placeholder="Tell the artist about your event: timing, audience size, stage setup…"
            required
          />
          <span className="hint">Minimum 10 characters. This message starts your conversation.</span>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send booking request'}</button>
        </div>
      </form>
    </Modal>
  );
}
