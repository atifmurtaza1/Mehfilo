import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, formatDate } from '../api.js';
import { Alert, Avatar, BookingDetails, BookingThread, CategoryChip, EmptyState, Spinner, StatusBadge } from '../components.jsx';
import { useAuth } from '../auth.jsx';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [threadId, setThreadId] = useState(null);
  const [success, setSuccess] = useState(location.state?.highlight ? 'Your booking request was sent. The artist will reply soon.' : '');

  useEffect(() => {
    api('/bookings')
      .then((d) => {
        setBookings(d.bookings);
        if (location.state?.highlight) {
          const b = d.bookings.find((x) => x.id === location.state.highlight);
          if (b) setThreadId(b.id);
        }
      })
      .catch((e) => setError(e.message));
  }, [location.state]);

  async function cancelBooking(booking) {
    if (!window.confirm('Cancel this booking request?')) return;
    setError('');
    try {
      const d = await api(`/bookings/${booking.id}`, { method: 'PATCH', body: { status: 'cancelled' } });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? d.booking : b)));
      setSuccess('The booking was cancelled.');
    } catch (e) {
      setError(e.message);
    }
  }

  function refreshCounts() {
    api('/bookings').then((d) => setBookings(d.bookings)).catch(() => {});
  }

  const active = bookings?.filter((b) => ['pending', 'accepted'].includes(b.status)).length || 0;

  return (
    <div className="page">
      <div className="container">
        <div className="dash-head">
          <div className="dash-id">
            <Avatar name={user.name} size={72} />
            <div>
              <p className="eyebrow"><span className="eyebrow-bar" />Customer dashboard</p>
              <h1>Hello, {user.name.split(' ')[0]}</h1>
              <p className="muted small">Track your booking requests and talk with artists in one place.</p>
            </div>
          </div>
          <div className="dash-head-actions">
            <Link to="/discover" className="btn btn-primary btn-sm">🔍 Discover artists</Link>
          </div>
        </div>

        {success && <Alert kind="success">{success}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}

        <div className="stat-row">
          <div className="stat-card"><span>Total requests</span><strong>{bookings ? bookings.length : '—'}</strong></div>
          <div className="stat-card"><span>Active requests</span><strong>{bookings ? active : '—'}</strong></div>
          <div className="stat-card"><span>Completed events</span><strong>{bookings ? bookings.filter((b) => b.status === 'completed').length : '—'}</strong></div>
        </div>

        <div className="card-head-row">
          <div>
            <h2 className="card-title">Your booking requests</h2>
            <p className="muted small">Open messages to plan the details with the artist. MEHFILO does not collect payments.</p>
          </div>
        </div>

        {!bookings ? (
          <Spinner label="Loading your bookings…" />
        ) : bookings.length === 0 ? (
          <EmptyState icon="🎭" title="No booking requests yet" action={<Link to="/discover" className="btn btn-primary">Find an artist</Link>}>
            Discover artists, open a profile and send your first booking request.
          </EmptyState>
        ) : (
          <div className="booking-list">
            {bookings.map((b) => (
              <article className="card booking-card" key={b.id}>
                <div className="booking-head">
                  <div className="booking-who">
                    <Avatar name={b.artistName} size={44} />
                    <div>
                      <h3><Link to={`/artists/${b.artistId}`} className="link-plain">{b.artistName}</Link></h3>
                      <div className="booking-sub"><CategoryChip category={b.artistCategory} /> <span className="muted small">Requested {formatDate(b.createdAt)}</span></div>
                    </div>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
                <BookingDetails booking={b} />
                {b.message && <blockquote className="booking-quote">“{b.message}”</blockquote>}
                <div className="booking-actions">
                  {['pending', 'accepted'].includes(b.status) && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => cancelBooking(b)}>Cancel request</button>
                  )}
                  {b.status === 'declined' && <Link to={`/artists/${b.artistId}`} className="btn btn-ghost btn-sm">View artist profile</Link>}
                  {b.status === 'completed' && <Link to={`/artists/${b.artistId}`} className="btn btn-ghost btn-sm">Book again</Link>}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setThreadId(threadId === b.id ? null : b.id)}>
                    💬 Messages ({b.messageCount})
                  </button>
                </div>
                {threadId === b.id && <BookingThread booking={b} user={user} onSent={refreshCounts} />}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
