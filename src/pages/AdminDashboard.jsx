import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, formatDateTime, timeAgo } from '../api.js';
import { Alert, Avatar, BookingDetails, CATEGORY_META, EmptyState, Spinner, StatusBadge } from '../components.jsx';
import { useAuth } from '../auth.jsx';

const TABS = [
  { id: 'approvals', label: '✅ Approvals' },
  { id: 'users', label: '👥 Users' },
  { id: 'reports', label: '🚩 Reports' },
  { id: 'activity', label: '📈 Activity' },
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('approvals');
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [recentBookings, setRecentBookings] = useState([]);
  const [artists, setArtists] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [userQuery, setUserQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, a, u, r] = await Promise.all([
        api('/admin/stats'),
        api('/admin/artists'),
        api('/admin/users'),
        api('/admin/reports'),
      ]);
      setStats(s.stats);
      setActivity(s.activity);
      setRecentBookings(s.recentBookings);
      setArtists(a.artists);
      setUsers(u.users);
      setReports(r.reports);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function setArtistStatus(artist, status) {
    setError(''); setSuccess('');
    try {
      await api(`/admin/artists/${artist.id}`, { method: 'PATCH', body: { status } });
      setSuccess(`${artist.name}'s profile is now ${status}.`);
      await load();
    } catch (e) { setError(e.message); }
  }

  async function setUserStatus(u, status) {
    if (status === 'suspended' && !window.confirm(`Suspend ${u.name}? They will not be able to log in.`)) return;
    setError(''); setSuccess('');
    try {
      await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { status } });
      setSuccess(`${u.name} is now ${status}.`);
      await load();
    } catch (e) { setError(e.message); }
  }

  async function handleReport(report, action) {
    if (action === 'remove' && !window.confirm(`Remove the reported content?\n\n${report.targetLabel}\n\nThis cannot be undone.`)) return;
    setError(''); setSuccess('');
    try {
      await api(`/admin/reports/${report.id}`, { method: 'PATCH', body: { action } });
      setSuccess(action === 'dismiss' ? 'The report was dismissed.' : 'The content was removed and the report resolved.');
      await load();
    } catch (e) { setError(e.message); }
  }

  if (loading) return <div className="page"><div className="container"><Spinner label="Loading admin dashboard…" /></div></div>;

  const pending = artists.filter((a) => a.status === 'pending');
  const openReports = reports.filter((r) => r.status === 'open');
  const otherArtists = artists.filter((a) => a.status !== 'pending');
  const shownUsers = users.filter((u) =>
    !userQuery.trim() || [u.name, u.email, u.role].some((v) => String(v).toLowerCase().includes(userQuery.trim().toLowerCase()))
  );

  return (
    <div className="page">
      <div className="container">
        <div className="dash-head">
          <div className="dash-id">
            <Avatar name={user.name} size={72} />
            <div>
              <p className="eyebrow"><span className="eyebrow-bar" />Admin dashboard</p>
              <h1>Platform overview</h1>
              <p className="muted small">Approve artists, manage users, review reported content and monitor activity.</p>
            </div>
          </div>
          <div className="dash-head-actions">
            <Link to="/discover" className="btn btn-ghost btn-sm">View public site ↗</Link>
          </div>
        </div>

        {success && <Alert kind="success">{success}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}

        {stats && (
          <div className="stat-row stat-row-6">
            <div className="stat-card"><span>Total users</span><strong>{stats.totalUsers}</strong><em>{stats.customers} customers · {stats.artists} artists</em></div>
            <div className="stat-card stat-highlight"><span>Pending approvals</span><strong>{stats.pendingArtists}</strong><em>Artist profiles waiting</em></div>
            <div className="stat-card"><span>Bookings</span><strong>{stats.bookings}</strong><em>{stats.pendingBookings} waiting for reply</em></div>
            <div className="stat-card stat-danger"><span>Open reports</span><strong>{stats.openReports}</strong><em>Need review</em></div>
            <div className="stat-card"><span>Performances</span><strong>{stats.performances}</strong><em>Published across profiles</em></div>
            <div className="stat-card"><span>Suspended users</span><strong>{stats.suspendedUsers}</strong><em>Blocked from login</em></div>
          </div>
        )}

        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => { setTab(t.id); setSuccess(''); }}>
              {t.label}
              {t.id === 'approvals' && pending.length > 0 && <span className="tab-count">{pending.length}</span>}
              {t.id === 'reports' && openReports.length > 0 && <span className="tab-count">{openReports.length}</span>}
            </button>
          ))}
        </div>

        {tab === 'approvals' && (
          <>
            <section className="card">
              <h2 className="card-title">Pending artist approvals</h2>
              <p className="muted small">Approve a profile to make it visible in discovery. Reject it to keep it hidden.</p>
              {pending.length === 0 ? (
                <EmptyState icon="✅" title="No pending approvals">Every artist profile has been reviewed.</EmptyState>
              ) : (
                <div className="approval-list">
                  {pending.map((a) => (
                    <div className="approval-item" key={a.id}>
                      <div className="booking-who">
                        <Avatar name={a.name} size={48} src={a.photoUrl} />
                        <div>
                          <h3><Link to={`/artists/${a.id}`} className="link-plain">{a.name}</Link></h3>
                          <p className="muted small">{a.email} · {a.city} · Requested {formatDate(a.createdAt)}</p>
                          <div className="approval-tags">
                            <span className="chip chip-small">{CATEGORY_META[a.category]?.icon} {a.category}</span>
                            <span className="chip chip-small">{a.performanceCount} {a.performanceCount === 1 ? 'performance' : 'performances'}</span>
                          </div>
                          {a.bio && <p className="approval-bio">{a.bio}</p>}
                        </div>
                      </div>
                      <div className="approval-actions">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setArtistStatus(a, 'approved')}>Approve</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArtistStatus(a, 'rejected')}>Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <h2 className="card-title">All artist profiles</h2>
              {otherArtists.length === 0 ? (
                <p className="muted">No other artist profiles.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Artist</th><th>Category</th><th>City</th><th>Status</th><th>Performances</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {otherArtists.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <div className="table-person">
                              <Avatar name={a.name} size={32} src={a.photoUrl} />
                              <div><strong>{a.name}</strong><span className="muted small">{a.email}</span></div>
                            </div>
                          </td>
                          <td>{a.category}</td>
                          <td>{a.city}</td>
                          <td><StatusBadge status={a.status} /></td>
                          <td>{a.performanceCount}</td>
                          <td>
                            {a.status === 'approved' ? (
                              <button type="button" className="link-btn link-danger" onClick={() => setArtistStatus(a, 'rejected')}>Remove profile</button>
                            ) : (
                              <button type="button" className="link-btn" onClick={() => setArtistStatus(a, 'approved')}>Approve again</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'users' && (
          <section className="card">
            <div className="card-head-row">
              <div>
                <h2 className="card-title">Platform users</h2>
                <p className="muted small">Suspend an account to block login and hide an artist profile from discovery.</p>
              </div>
              <input
                className="table-search"
                type="search"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Search by name, email, role…"
                aria-label="Search users"
              />
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {shownUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="table-person">
                          <Avatar name={u.name} size={32} />
                          <div><strong>{u.name}</strong><span className="muted small">{u.email}</span></div>
                        </div>
                      </td>
                      <td>
                        <span className="chip chip-small">{u.role === 'artist' ? `🎤 Artist${u.artistCategory ? ` · ${u.artistCategory}` : ''}` : u.role === 'admin' ? '🛡️ Admin' : '🙋 Customer'}</span>
                      </td>
                      <td><StatusBadge status={u.status} /></td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td>
                        {u.role === 'admin' ? (
                          <span className="muted small">Protected</span>
                        ) : u.status === 'active' ? (
                          <button type="button" className="link-btn link-danger" onClick={() => setUserStatus(u, 'suspended')}>Suspend</button>
                        ) : (
                          <button type="button" className="link-btn" onClick={() => setUserStatus(u, 'active')}>Reactivate</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {shownUsers.length === 0 && (
                    <tr><td colSpan={5} className="muted">No users match your search.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'reports' && (
          <section className="card">
            <h2 className="card-title">Reported content</h2>
            <p className="muted small">Dismiss a report when the content is fine. Remove the content to delete a performance or hide an artist profile.</p>
            {reports.length === 0 ? (
              <EmptyState icon="🚩" title="No reports">Customers can report a profile or performance from its page.</EmptyState>
            ) : (
              <div className="approval-list">
                {reports.map((r) => (
                  <div className="approval-item" key={r.id}>
                    <div>
                      <div className="approval-tags">
                        <span className="chip chip-small">{r.targetType === 'profile' ? '🎭 Profile' : '🎬 Performance'}</span>
                        <StatusBadge status={r.status} />
                        <span className="muted small">{formatDateTime(r.createdAt)}</span>
                      </div>
                      <h3 className="report-target">{r.targetLabel}</h3>
                      <blockquote className="booking-quote">“{r.reason}”</blockquote>
                      <p className="muted small">Reported by {r.reporterName} ({r.reporterEmail})</p>
                    </div>
                    {r.status === 'open' ? (
                      <div className="approval-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleReport(r, 'dismiss')}>Dismiss</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleReport(r, 'remove')}>Remove content</button>
                      </div>
                    ) : (
                      <span className="muted small">Closed</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'activity' && (
          <>
            <section className="card">
              <h2 className="card-title">Recent platform activity</h2>
              {activity.length === 0 ? (
                <p className="muted">No activity yet.</p>
              ) : (
                <ul className="activity-list">
                  {activity.map((a) => (
                    <li key={a.id}>
                      <span className="activity-dot" aria-hidden="true" />
                      <div>
                        <div className="activity-head"><strong>{a.action}</strong><span className="muted small">{timeAgo(a.createdAt)}</span></div>
                        <p className="muted small">{a.detail} — {a.userName}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h2 className="card-title">Latest booking requests</h2>
              {recentBookings.length === 0 ? (
                <p className="muted">No bookings yet.</p>
              ) : (
                <div className="booking-list">
                  {recentBookings.map((b) => (
                    <div className="booking-card booking-card-flat" key={b.id}>
                      <div className="booking-head">
                        <h3>{b.customerName} → {b.artistName}</h3>
                        <StatusBadge status={b.status} />
                      </div>
                      <BookingDetails booking={b} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
