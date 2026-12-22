import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, homeForRole } from '../auth.jsx';
import { Alert, CATEGORY_META } from '../components.jsx';

export default function Auth({ mode = 'login' }) {
  const { login, register, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const [role, setRole] = useState(params.get('role') === 'artist' ? 'artist' : 'customer');
  const [form, setForm] = useState({ name: '', email: '', password: '', category: 'Singers', city: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  useEffect(() => {
    if (user) navigate(homeForRole(user.role), { replace: true });
  }, [user, navigate]);

  function update(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = isLogin
        ? await login(form.email, form.password)
        : await register({ ...form, role });
      const target = next && next.startsWith('/') ? next : homeForRole(u.role);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin(email, password) {
    setBusy(true);
    setError('');
    try {
      const u = await login(email, password);
      navigate(homeForRole(u.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="container auth-grid">
        <section className="auth-side">
          <p className="eyebrow"><span className="eyebrow-bar" />{isLogin ? 'Welcome back' : 'Join the platform'}</p>
          <h1>{isLogin ? 'Log in to MEHFILO' : 'Create your MEHFILO account'}</h1>
          <p className="lead">
            {isLogin
              ? 'Artists, customers and admin use the same login. Your dashboard opens based on your role.'
              : 'Pick the account that fits you. Artist profiles go to the admin for approval before they appear in discovery.'}
          </p>
          <div className="auth-points">
            <div><span aria-hidden="true">🎤</span><div><strong>Artists</strong><p>Build a profile, add performances and answer booking requests.</p></div></div>
            <div><span aria-hidden="true">🙋</span><div><strong>Customers</strong><p>Discover artists, send requests and chat with them.</p></div></div>
            <div><span aria-hidden="true">🛡️</span><div><strong>Admin</strong><p>Approve artists, manage users and review reports.</p></div></div>
          </div>
        </section>

        <section className="card auth-card">
          {isLogin ? (
            <>
              <h2>Log in</h2>
              <form className="form" onSubmit={submit}>
                <Alert kind="error">{error}</Alert>
                <div className="field">
                  <label htmlFor="login-email">Email</label>
                  <input id="login-email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="you@example.com" autoComplete="email" required />
                </div>
                <div className="field">
                  <label htmlFor="login-password">Password</label>
                  <input id="login-password" type="password" value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="Your password" autoComplete="current-password" required />
                </div>
                <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
              </form>
              <div className="demo-box">
                <p className="demo-title">Try a demo account</p>
                <div className="demo-grid">
                  <button type="button" className="demo-btn" disabled={busy} onClick={() => demoLogin('aisha@example.com', 'password123')}>🙋 Customer</button>
                  <button type="button" className="demo-btn" disabled={busy} onClick={() => demoLogin('zara@example.com', 'password123')}>🎤 Artist</button>
                  <button type="button" className="demo-btn" disabled={busy} onClick={() => demoLogin('admin@mehfilo.com', 'admin123')}>🛡️ Admin</button>
                </div>
                <p className="hint">Customer: aisha@example.com · Artist: zara@example.com · Admin: admin@mehfilo.com</p>
              </div>
              <p className="auth-switch">New to MEHFILO? <Link to="/register">Create an account</Link></p>
            </>
          ) : (
            <>
              <h2>Create account</h2>
              <div className="role-toggle" role="group" aria-label="Account type">
                <button type="button" className={role === 'customer' ? 'active' : ''} onClick={() => setRole('customer')}>🙋 I am a customer</button>
                <button type="button" className={role === 'artist' ? 'active' : ''} onClick={() => setRole('artist')}>🎤 I am an artist</button>
              </div>
              <form className="form" onSubmit={submit}>
                <Alert kind="error">{error}</Alert>
                <div className="field">
                  <label htmlFor="reg-name">Full name</label>
                  <input id="reg-name" value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Your name" autoComplete="name" required />
                </div>
                <div className="field">
                  <label htmlFor="reg-email">Email</label>
                  <input id="reg-email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="you@example.com" autoComplete="email" required />
                </div>
                <div className="field">
                  <label htmlFor="reg-password">Password</label>
                  <input id="reg-password" type="password" value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="At least 6 characters" autoComplete="new-password" required />
                </div>
                {role === 'artist' && (
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="reg-category">Category</label>
                      <select id="reg-category" value={form.category} onChange={(e) => update('category', e.target.value)}>
                        {Object.entries(CATEGORY_META).map(([name, meta]) => (
                          <option key={name} value={name}>{meta.icon} {name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="reg-city">City</label>
                      <input id="reg-city" value={form.city} onChange={(e) => update('city', e.target.value)} placeholder="e.g. Lahore" required />
                    </div>
                  </div>
                )}
                {role === 'artist' && (
                  <p className="hint">Your profile is visible to customers after the admin approves it. You can set up your profile and performances right away.</p>
                )}
                <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating account…' : role === 'artist' ? 'Create artist account' : 'Create customer account'}</button>
              </form>
              <p className="auth-switch">Already have an account? <Link to="/login">Log in</Link></p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
