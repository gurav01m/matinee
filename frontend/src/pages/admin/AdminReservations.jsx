import { useEffect, useState } from 'react';
import api from '../../api.js';
import { Empty, useTitle } from '../../components/ui.jsx';
import { inr, time, dayLabel } from '../../format.js';

export default function AdminReservations() {
  useTitle('Reservations');
  const [movies, setMovies] = useState([]);
  const [f, setF] = useState({ status: '', movie: '', date: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/admin/movies').then((r) => setMovies(r.data));
  }, []);
  useEffect(() => {
    const params = { page: String(page) };
    for (const [k, v] of Object.entries(f)) if (v) params[k] = v;
    api.get('/admin/reservations', { params }).then((r) => setData(r.data));
  }, [f, page]);
  const set = (k) => (e) => {
    setPage(1);
    setF({ ...f, [k]: e.target.value });
  };

  return (
    <div className="vstack gap-4">
      <div className="dash-head">
        <h1 className="page-title">Reservations</h1>
        <p className="text-2 m-0">{data ? `${data.total.toLocaleString('en-IN')} matching` : ' '}</p>
      </div>
      <div className="filters">
        <select className="form-select" value={f.status} onChange={set('status')} aria-label="Status">
          <option value="">Any status</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select className="form-select" value={f.movie} onChange={set('movie')} aria-label="Film">
          <option value="">Any film</option>
          {movies.map((m) => <option key={m._id} value={m._id}>{m.title}</option>)}
        </select>
        <input type="date" className="form-control" value={f.date} onChange={set('date')} aria-label="Show date" />
      </div>
      <div className="surface">
        {data && data.items.length === 0 ? (
          <Empty title="No reservations match" />
        ) : (
          <table className="table-quiet">
            <thead>
              <tr>
                <th>Code</th>
                <th>Guest</th>
                <th className="d-none d-md-table-cell">Show</th>
                <th className="d-none d-sm-table-cell">Seats</th>
                <th className="text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              {(data?.items || []).map((r) => (
                <tr key={r._id} className={r.status === 'cancelled' ? 'dim' : ''}>
                  <td className="mono">
                    {r.code}
                    <div className="small-meta">{r.status === 'cancelled' ? 'Cancelled' : 'Confirmed'}</div>
                  </td>
                  <td>
                    {r.user?.name}
                    <div className="small-meta">{r.user?.email}</div>
                  </td>
                  <td className="d-none d-md-table-cell">
                    {r.showtime?.movie?.title}
                    <div className="small-meta mono">
                      {r.showtime && `${dayLabel(r.showtime.startsAt)} ${time(r.showtime.startsAt)} · ${r.showtime.screen?.name}`}
                    </div>
                  </td>
                  <td className="d-none d-sm-table-cell mono">{r.seats.map((s) => s.code).join(' ')}</td>
                  <td className="text-end mono">{inr(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {data && data.pages > 1 && (
        <div className="pager">
          <button className="btn btn-quiet btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="small-meta mono">{page} / {data.pages}</span>
          <button className="btn btn-quiet btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
