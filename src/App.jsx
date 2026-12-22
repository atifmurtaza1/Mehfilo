import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth, homeForRole } from './auth.jsx';
import { Spinner } from './components.jsx';
import Home from './pages/Home.jsx';
import Discover from './pages/Discover.jsx';
import ArtistProfile from './pages/ArtistProfile.jsx';
import Auth from './pages/Auth.jsx';
import ArtistDashboard from './pages/ArtistDashboard.jsx';
import CustomerDashboard from './pages/CustomerDashboard.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  const roleLabel = user ? (user.role === 'artist' ? 'Artist' : user.role === 'admin' ? 'Admin' : 'Customer') : '';

  return (
    <header className="nav">
      <div className="container nav-inner">
        <Link to="/" className="logo" aria-label="MEHFILO home">
          MEHFILO<span className="logo-dot">.</span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/discover" className="nav-link">Discover</NavLink>
          <Link to="/#how" className="nav-link">How it works</Link>
          <Link to="/#roles" className="nav-link">For artists</Link>
        </nav>
        <div className="nav-actions">
          {user ? (
            <>
              <Link to={homeForRole(user.role)} className="nav-dash">
                <span className="nav-user-avatar">{user.name.charAt(0).toUpperCase()}</span>
                <span className="nav-user-text">
                  <strong>{user.name.split(' ')[0]}</strong>
                  <em>{roleLabel}</em>
                </span>
              </Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Join MEHFILO</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <Link to="/" className="logo">MEHFILO<span className="logo-dot">.</span></Link>
          <p className="muted small">Discover talent · Explore performances · Send booking requests</p>
        </div>
        <div className="footer-links">
          <Link to="/discover">Discover artists</Link>
          <Link to="/#how">How it works</Link>
          <Link to="/register?role=artist">Join as an artist</Link>
          <Link to="/login">Log in</Link>
        </div>
        <p className="muted small footer-note">MEHFILO connects artists and customers directly. It is not a middleman and does not collect payments.</p>
      </div>
    </footer>
  );
}

function FullPageSpinner() {
  return <div className="page"><div className="container"><Spinner /></div></div>;
}

function RequireRole({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (user.role !== role) return <Navigate to={homeForRole(user.role)} replace />;
  return children;
}

function DashboardRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login?next=%2Fdashboard" replace />;
  return <Navigate to={homeForRole(user.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <Navbar />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/artists/:id" element={<ArtistProfile />} />
            <Route path="/login" element={<Auth mode="login" />} />
            <Route path="/register" element={<Auth mode="register" />} />
            <Route path="/dashboard" element={<DashboardRedirect />} />
            <Route path="/artist" element={<RequireRole role="artist"><ArtistDashboard /></RequireRole>} />
            <Route path="/customer" element={<RequireRole role="customer"><CustomerDashboard /></RequireRole>} />
            <Route path="/admin" element={<RequireRole role="admin"><AdminDashboard /></RequireRole>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Footer />
      </AuthProvider>
    </BrowserRouter>
  );
}
