import { useEffect, useState } from 'react';
import api, { errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Alert, useTitle } from '../../components/ui.jsx';
import { inr } from '../../format.js';

export default function AdminPeople() {
  useTitle('People');
  const { user: me } = useAuth();
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(['', '']);
  const load = () => api.get('/admin/users').then((r) => setList(r.data));
  useEffect(() => {
    load();
  }, []);

  const setRole = async (u, role) => {
    try {
      await api.put(`/admin/users/${u._id}/role`, { role });
      setMsg(['ok', role === 'admin' ? `${u.name} is now an admin` : `${u.name} is a regular user again`]);
      load();
    } catch (e) {
      setMsg(['bad', errMsg(e)]);
    }
  };
  const shown = (list || []).filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="vstack gap-4">
      <div className="dash-head row-head">
        <div>
          <h1 className="page-title">People</h1>
          <p className="text-2 m-0">{list ? `${list.filter((u) => u.role === 'admin').length} admins, ${list.filter((u) => u.role === 'user').length} moviegoers` : ' '}</p>
        </div>
        <input className="form-control w-auto" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" maxLength={60} />
      </div>
      <Alert kind={msg[0]}>{msg[1]}</Alert>
      <div className="surface">
        <table className="table-quiet">
          <thead>
            <tr>
              <th>Name</th>
              <th className="d-none d-sm-table-cell text-end">Bookings</th>
              <th className="d-none d-md-table-cell text-end">Spent</th>
              <th className="text-end">Role</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u._id}>
                <td>
                  {u.name}
                  <div className="small-meta">{u.email}</div>
                </td>
                <td className="d-none d-sm-table-cell text-end mono">{u.bookings}</td>
                <td className="d-none d-md-table-cell text-end mono">{inr(u.spent)}</td>
                <td className="text-end">
                  {u._id === me._id ? (
                    <span className="small-meta">Admin, you</span>
                  ) : u.role === 'admin' ? (
                    <button className="btn btn-quiet btn-sm" onClick={() => setRole(u, 'user')}>Remove admin</button>
                  ) : (
                    <button className="btn btn-quiet btn-sm" onClick={() => setRole(u, 'admin')}>Make admin</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
