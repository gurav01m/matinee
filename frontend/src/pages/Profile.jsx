import { useState } from 'react';
import api, { errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, useTitle } from '../components/ui.jsx';

export default function Profile() {
  useTitle('Profile');
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [msg, setMsg] = useState(['', '']);
  const [pwMsg, setPwMsg] = useState(['', '']);

  const save = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/auth/me', form);
      setUser(data);
      setMsg(['ok', 'Saved']);
    } catch (err) {
      setMsg(['bad', errMsg(err)]);
    }
  };
  const change = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/auth/password', pw);
      // the change signs out every other device; this one keeps going with a fresh token
      if (data.token) localStorage.setItem('matinee_token', data.token);
      setPw({ current: '', next: '' });
      setPwMsg(['ok', 'Password changed']);
    } catch (err) {
      setPwMsg(['bad', errMsg(err)]);
    }
  };

  return (
    <div className="vstack gap-4 profile">
      <div>
        <h1 className="page-title">Profile</h1>
        <p className="text-2 m-0">{user.email} · {user.role === 'admin' ? 'Admin' : 'Moviegoer'}</p>
      </div>
      <form className="surface pad vstack gap-3" onSubmit={save}>
        <h2 className="section-title m-0">Details</h2>
        <div>
          <label className="form-label" htmlFor="pname">Name</label>
          <input id="pname" className="form-control" required minLength={2} maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="form-label" htmlFor="pphone">Phone</label>
          <input id="pphone" className="form-control" maxLength={15} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <Alert kind={msg[0]}>{msg[1]}</Alert>
        <div><button className="btn btn-accent">Save</button></div>
      </form>
      <form className="surface pad vstack gap-3" onSubmit={change}>
        <h2 className="section-title m-0">Password</h2>
        <div>
          <label className="form-label" htmlFor="cur">Current password</label>
          <input id="cur" type="password" className="form-control" required maxLength={72} autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
        </div>
        <div>
          <label className="form-label" htmlFor="nxt">New password</label>
          <input id="nxt" type="password" className="form-control" required minLength={8} maxLength={72} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
        </div>
        <Alert kind={pwMsg[0]}>{pwMsg[1]}</Alert>
        <div><button className="btn btn-quiet">Change password</button></div>
      </form>
    </div>
  );
}
