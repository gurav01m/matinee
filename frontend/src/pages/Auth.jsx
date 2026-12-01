import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { errMsg } from '../api.js';
import { Alert, useTitle } from '../components/ui.jsx';
import DotField from '../components/DotField.jsx';

// only follow "next" links inside this site
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null);

function Shell({ title, sub, children }) {
  return (
    <div className="auth-wrap">
      <DotField mode="ambient" className="page-field" />
      <div className="auth-card surface">
        <h1 className="page-title serif-title">{title}</h1>
        <p className="text-2 mb-4">{sub}</p>
        {children}
      </div>
    </div>
  );
}

export function Login() {
  useTitle('Log in');
  const { login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(form.email, form.password);
      nav(safeNext(params.get('next')) || (u.role === 'admin' ? '/admin' : '/showtimes'));
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Shell title="Log in" sub="To book seats and see your tickets">
      <form onSubmit={submit} className="vstack gap-3">
        <div>
          <label className="form-label" htmlFor="email">Email</label>
          <input id="email" type="email" className="form-control" required maxLength={120} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="form-label" htmlFor="password">Password</label>
          <input id="password" type="password" className="form-control" required maxLength={72} autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <Alert>{error}</Alert>
        <button className="btn btn-accent btn-lg" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="small-meta mt-4 mb-0">
        New here? <Link to="/register">Create an account</Link>
      </p>
      <div className="demo-creds">
        <div className="small-meta">Demo accounts</div>
        <button type="button" onClick={() => setForm({ email: 'riya@example.com', password: 'demo12345' })}>
          <span>Riya, a moviegoer</span>
          <span className="mono muted">riya@example.com</span>
        </button>
        {/* the admin password is only the default on a local copy; a live site sets its own */}
        {import.meta.env.DEV && (
          <button type="button" onClick={() => setForm({ email: 'admin@matinee.in', password: 'admin12345' })}>
            <span>Box office admin</span>
            <span className="mono muted">admin@matinee.in</span>
          </button>
        )}
      </div>
    </Shell>
  );
}

export function Register() {
  useTitle('Sign up');
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await register(form);
      nav('/showtimes');
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Shell title="Create an account" sub="Book seats in a minute and keep your tickets in one place">
      <form onSubmit={submit} className="vstack gap-3">
        <div>
          <label className="form-label" htmlFor="name">Name</label>
          <input id="name" className="form-control" required minLength={2} maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} />
        </div>
        <div>
          <label className="form-label" htmlFor="remail">Email</label>
          <input id="remail" type="email" className="form-control" required maxLength={120} autoComplete="email" value={form.email} onChange={set('email')} />
        </div>
        <div>
          <label className="form-label" htmlFor="phone">Phone <span className="muted">optional</span></label>
          <input id="phone" className="form-control" maxLength={15} autoComplete="tel" value={form.phone} onChange={set('phone')} />
        </div>
        <div>
          <label className="form-label" htmlFor="rpass">Password</label>
          <input id="rpass" type="password" className="form-control" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={set('password')} />
          <div className="form-text">At least 8 characters</div>
        </div>
        <Alert>{error}</Alert>
        <button className="btn btn-accent btn-lg" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <p className="small-meta mt-4 mb-0">
        Already have one? <Link to="/login">Log in</Link>
      </p>
    </Shell>
  );
}
