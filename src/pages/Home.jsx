import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { ArtistCard, CATEGORY_META, Spinner } from '../components.jsx';
import { useAuth, homeForRole } from '../auth.jsx';

const STEPS = [
  { n: '01', title: 'Discover', text: 'Search artists by category, city or name to find the right fit for your event.' },
  { n: '02', title: 'Explore', text: 'Open a profile to read about the artist and watch their performances.' },
  { n: '03', title: 'Request', text: 'Send a booking request with your event details directly to the artist.' },
  { n: '04', title: 'Connect', text: 'Talk with the artist in one place, from the first message to the final plan.' },
];

const ROLES = [
  {
    icon: '🎨', title: 'For Artists', lead: 'Show your talent and get booked.',
    points: ['Build and manage a profile', 'Showcase performances', 'Receive booking requests', 'Communicate with customers'],
    cta: { label: 'Join as an artist', to: '/register?role=artist' },
  },
  {
    icon: '🙋', title: 'For Customers', lead: 'Find the right artist with ease.',
    points: ['Discover different artists', 'Explore profiles and performances', 'Send direct booking requests', 'Communicate with artists'],
    cta: { label: 'Discover artists', to: '/discover' },
  },
  {
    icon: '🛡️', title: 'For Admin', lead: 'Keep the platform organized and safe.',
    points: ['Manage platform users', 'Handle approvals', 'Review reported content', 'Monitor platform activity'],
    cta: { label: 'Admin login', to: '/login' },
  },
];

const TILES = [
  ...Object.entries(CATEGORY_META),
  ['Live events', { icon: '🎉', blurb: 'Bringing artists and audiences together' }],
];

export default function Home() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [artists, setArtists] = useState(null);

  useEffect(() => {
    api('/stats').then(setStats).catch(() => {});
    api('/artists').then((d) => setArtists(d.artists.slice(0, 4))).catch(() => setArtists([]));
  }, []);

  return (
    <>
      <section className="hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-bar" />Artist discovery & booking platform</p>
            <h1>Find the artist who makes your event <em>unforgettable.</em></h1>
            <p className="lead">
              MEHFILO connects talented artists with the people who want to celebrate with them.
              Discover talent, explore performances and send booking requests directly to artists.
            </p>
            <div className="hero-actions">
              <Link to="/discover" className="btn btn-primary">Discover artists</Link>
              <Link to={user ? homeForRole(user.role) : '/register?role=artist'} className="btn btn-ghost">
                {user ? 'Go to dashboard' : 'Join as an artist'}
              </Link>
            </div>
            <div className="hero-trust">
              <span>✅ Direct booking requests</span>
              <span>✅ No middleman</span>
              <span>✅ Admin-reviewed platform</span>
            </div>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="float-card card-main">
              <div className="float-head">
                <span className="float-avatar">ZK</span>
                <div>
                  <strong>Zara Khan</strong>
                  <span>🎤 Ghazal & playback singer · Lahore</span>
                </div>
              </div>
              <div className="float-tags">
                <span className="chip chip-small">Wedding</span>
                <span className="chip chip-small">Private gathering</span>
              </div>
              <div className="float-foot">
                <span>Rs 25,000 – 60,000</span>
                <span className="badge badge-accepted">Booking accepted</span>
              </div>
            </div>
            <div className="float-card card-note">
              <span className="note-icon">📩</span>
              <div>
                <strong>New booking request</strong>
                <span>Mehndi night · 200 guests · Lahore</span>
              </div>
            </div>
            <div className="float-card card-note card-note-two">
              <span className="note-icon">🎬</span>
              <div>
                <strong>3 performances</strong>
                <span>Ghazal · Sangeet · Acoustic</span>
              </div>
            </div>
          </div>
        </div>

        <div className="container">
          <div className="stats-strip">
            <div><strong>{stats ? stats.artists : '—'}</strong><span>Artists on MEHFILO</span></div>
            <div><strong>{stats ? stats.categories : '—'}</strong><span>Artist categories</span></div>
            <div><strong>{stats ? stats.performances : '—'}</strong><span>Performances to explore</span></div>
            <div><strong>{stats ? stats.cities : '—'}</strong><span>Cities covered</span></div>
          </div>
        </div>
      </section>

      <section className="section" id="categories">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-bar" />Talent for every event</p>
            <h2>Discover talent across every stage</h2>
            <p className="section-sub">Choose a category to explore artists, or browse all of them on the discover page.</p>
          </div>
          <div className="tile-grid">
            {TILES.map(([title, meta]) => {
              const isEvents = title === 'Live events';
              return (
                <Link
                  key={title}
                  to={isEvents ? '/discover' : `/discover?category=${encodeURIComponent(title)}`}
                  className={`tile ${isEvents ? 'tile-gold' : ''}`}
                >
                  <span className="tile-icon" aria-hidden="true">{meta.icon}</span>
                  <h3>{title}</h3>
                  <p>{meta.blurb}</p>
                  <span className="tile-link">{isEvents ? 'Explore all artists →' : 'Browse artists →'}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-alt" id="how">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-bar" />How MEHFILO works</p>
            <h2>From discovery to booking in four steps</h2>
            <p className="section-sub">
              MEHFILO is the connecting platform. We do not act as a middleman or collect payments.
            </p>
          </div>
          <div className="steps">
            {STEPS.map((s) => (
              <div className="step" key={s.n}>
                <span className="step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="roles">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow"><span className="eyebrow-bar" />One platform, three roles</p>
            <h2>Built for artists, customers and admin</h2>
          </div>
          <div className="role-grid">
            {ROLES.map((r) => (
              <div className="role-card" key={r.title}>
                <span className="role-icon" aria-hidden="true">{r.icon}</span>
                <h3>{r.title}</h3>
                <p className="role-lead">{r.lead}</p>
                <ul>
                  {r.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
                <Link to={r.cta.to} className="link">{r.cta.label} →</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt" id="artists">
        <div className="container">
          <div className="section-head section-head-row">
            <div>
              <p className="eyebrow"><span className="eyebrow-bar" />Featured artists</p>
              <h2>Meet the talent on MEHFILO</h2>
            </div>
            <Link to="/discover" className="btn btn-ghost btn-sm">View all artists →</Link>
          </div>
          {artists === null ? (
            <Spinner label="Loading artists…" />
          ) : artists.length === 0 ? (
            <p className="muted">No approved artists yet. New artists are on the way.</p>
          ) : (
            <div className="artist-grid">
              {artists.map((a) => <ArtistCard key={a.id} artist={a} />)}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Have a talent to share?</h2>
              <p>Create your artist profile, add your performances and start receiving booking requests.</p>
            </div>
            <div className="cta-actions">
              <Link to="/register?role=artist" className="btn btn-primary">Create artist profile</Link>
              <Link to="/register?role=customer" className="btn btn-ghost">Join as a customer</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
