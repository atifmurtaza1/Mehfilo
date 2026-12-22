import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, initials, formatDateTime, formatPrice, formatDate } from './api.js';

export const CATEGORY_META = {
  Singers: { icon: '🎤', blurb: 'Voices for weddings and private gatherings' },
  Musicians: { icon: '🎸', blurb: 'Live music for concerts and celebrations' },
  Dancers: { icon: '💃', blurb: 'Performances that energise any event' },
  'Visual artists': { icon: '🎨', blurb: 'Creative work presented through profiles' },
  Performers: { icon: '🎭', blurb: 'Stage acts and entertainment' },
};

export const EVENT_TYPES = ['Wedding', 'Private gathering', 'Concert', 'Corporate event', 'Birthday', 'Festival', 'Other'];

const GRADIENTS = [
  'linear-gradient(135deg,#f2b84b,#d9607a)',
  'linear-gradient(135deg,#e2627a,#7b4bd8)',
  'linear-gradient(135deg,#4bc5c0,#2c6bd8)',
  'linear-gradient(135deg,#d8a24b,#8f4a2c)',
  'linear-gradient(135deg,#8f6be8,#e2627a)',
  'linear-gradient(135deg,#3f9f7a,#a7c94b)',
];

function hash(str) {
  let h = 0;
  for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) >>> 0;
  return h;
}

export function Avatar({ name, src, size = 56 }) {
  const grad = GRADIENTS[hash(name) % GRADIENTS.length];
  const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (src) {
    return <img className="avatar" style={style} src={src} alt={name} onError={(e) => { e.currentTarget.style.display = 'none'; }} />;
  }
  return (
    <span className="avatar" style={{ ...style, background: grad }}>
      {initials(name)}
    </span>
  );
}

export function CategoryChip({ category }) {
  const meta = CATEGORY_META[category];
  return (
    <span className="chip chip-category">
      <span aria-hidden="true">{meta?.icon || '✨'}</span> {category}
    </span>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{String(status).replace('_', ' ')}</span>;
}

export function Alert({ kind = 'error', children }) {
  if (!children) return null;
  return <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function EmptyState({ icon = '✨', title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">{icon}</div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return <div className="loading"><span className="spinner" /> {label}</div>;
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function ArtistCard({ artist }) {
  const meta = CATEGORY_META[artist.category];
  return (
    <Link to={`/artists/${artist.id}`} className="artist-card">
      <div className="artist-card-top">
        <Avatar name={artist.name} src={artist.photoUrl} size={64} />
        <span className="artist-card-icon" aria-hidden="true">{meta?.icon}</span>
      </div>
      <h3>{artist.name}</h3>
      <CategoryChip category={artist.category} />
      <p className="artist-card-bio">{artist.bio || 'Artist on MEHFILO.'}</p>
      <div className="artist-card-meta">
        <span>📍 {artist.city || 'Pakistan'}</span>
        <span>🎬 {artist.performanceCount} {artist.performanceCount === 1 ? 'performance' : 'performances'}</span>
      </div>
      <div className="artist-card-foot">
        <span className="price">{formatPrice(artist.priceMin, artist.priceMax)}</span>
        <span className="link-arrow">View profile →</span>
      </div>
    </Link>
  );
}

export function PerformanceCard({ performance, actions }) {
  const url = performance.videoUrl || '';
  const isVideoFile = /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
  return (
    <article className="perf-card">
      <div className="perf-thumb">
        {isVideoFile ? (
          <video controls preload="metadata" src={url} />
        ) : (
          <div className="perf-thumb-inner">
            <span className="perf-play" aria-hidden="true">▶</span>
            <span className="perf-thumb-label">Performance video</span>
          </div>
        )}
      </div>
      <div className="perf-body">
        <div className="perf-head">
          <h4>{performance.title}</h4>
          {performance.eventType && <span className="chip chip-small">{performance.eventType}</span>}
        </div>
        {performance.description && <p>{performance.description}</p>}
        <div className="perf-foot">
          {url ? (
            <a className="link" href={url} target="_blank" rel="noreferrer">Watch performance ↗</a>
          ) : (
            <span className="muted">No video link</span>
          )}
          {actions}
        </div>
      </div>
    </article>
  );
}

export function BookingDetails({ booking }) {
  return (
    <div className="booking-meta">
      <div><span className="meta-label">Event</span><span>{booking.eventType}</span></div>
      <div><span className="meta-label">Date</span><span>{formatDate(booking.eventDate)}</span></div>
      <div><span className="meta-label">Location</span><span>{booking.location}</span></div>
      <div><span className="meta-label">Budget</span><span>{booking.budget || 'Not specified'}</span></div>
    </div>
  );
}

export function BookingThread({ booking, user, onSent }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);
  const closed = ['declined', 'cancelled'].includes(booking.status);

  useEffect(() => {
    let active = true;
    api(`/bookings/${booking.id}/messages`)
      .then((d) => { if (active) setMessages(d.messages); })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [booking.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError('');
    try {
      const d = await api(`/bookings/${booking.id}/messages`, { method: 'POST', body: { body } });
      setMessages((prev) => [...prev, d.message]);
      setText('');
      onSent?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="thread">
      <div className="thread-list">
        {loading && <span className="muted">Loading messages…</span>}
        {!loading && messages.length === 0 && <span className="muted">No messages yet. Start the conversation.</span>}
        {messages.map((m) => {
          const mine = m.senderId === user.id;
          return (
            <div key={m.id} className={`bubble-row ${mine ? 'mine' : ''}`}>
              <div className="bubble">
                <div className="bubble-meta">{m.senderName} · {m.senderRole} · {formatDateTime(m.createdAt)}</div>
                <div className="bubble-body">{m.body}</div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {closed ? (
        <div className="thread-closed">This booking is closed. You can no longer send messages.</div>
      ) : (
        <form className="thread-form" onSubmit={send}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a message…"
            maxLength={1000}
            aria-label="Message"
          />
          <button className="btn btn-primary btn-sm" disabled={sending || !text.trim()}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </div>
  );
}

export function ReportForm({ targetType, targetId, onDone }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/reports', { method: 'POST', body: { targetType, targetId, reason } });
      setSent(true);
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <Alert kind="success">Thank you. The admin will review your report.</Alert>;

  return (
    <form className="form" onSubmit={submit}>
      <Alert kind="error">{error}</Alert>
      <div className="field">
        <label htmlFor="report-reason">What is wrong with this content?</label>
        <textarea
          id="report-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Describe the problem in a few words…"
          maxLength={1000}
        />
      </div>
      <button className="btn btn-danger btn-sm" disabled={busy || reason.trim().length < 10}>
        {busy ? 'Sending…' : 'Submit report'}
      </button>
    </form>
  );
}
