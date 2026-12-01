import { useEffect, useMemo, useState } from 'react';
import api, { errMsg } from '../../api.js';
import { Alert, Empty, useTitle } from '../../components/ui.jsx';
import { inr, time, dayKey } from '../../format.js';

const T0 = 8, T1 = 26; // the timeline runs from 08:00 to 02:00
const hourOf = (d) => {
  const ist = new Date(new Date(d).getTime() + 5.5 * 3_600_000);
  return ist.getUTCHours() + ist.getUTCMinutes() / 60;
};

export default function AdminShowtimes() {
  useTitle('Showtimes');
  const [date, setDate] = useState(dayKey(Date.now()));
  const [shows, setShows] = useState(null);
  const [movies, setMovies] = useState([]);
  const [screens, setScreens] = useState([]);
  const [form, setForm] = useState({ movieId: '', screenId: '', time: '18:00', format: '2D', standard: 220, premium: 330, recliner: 580 });
  const [msg, setMsg] = useState(['', '']);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/admin/showtimes', { params: { date } }).then((r) => setShows(r.data));
  useEffect(() => {
    api.get('/admin/movies').then((r) => setMovies(r.data.filter((m) => m.active)));
    api.get('/admin/screens').then((r) => setScreens(r.data));
  }, []);
  useEffect(() => {
    setShows(null);
    load();
  }, [date]);

  const byScreen = useMemo(() => screens.map((sc) => ({ sc, list: (shows || []).filter((s) => s.screen._id === sc._id) })), [screens, shows]);
  const totals = (shows || []).filter((s) => !s.cancelled).reduce((a, s) => ({ booked: a.booked + s.booked, cap: a.cap + s.capacity, rev: a.rev + s.revenue }), { booked: 0, cap: 0, rev: 0 });

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(['', '']);
    try {
      await api.post('/admin/showtimes', {
        movieId: form.movieId,
        screenId: form.screenId,
        startsAt: `${date}T${form.time}:00+05:30`,
        format: form.format,
        prices: { standard: Number(form.standard), premium: Number(form.premium), recliner: Number(form.recliner) },
      });
      setMsg(['ok', 'Show scheduled']);
      load();
    } catch (err) {
      setMsg(['bad', errMsg(err)]);
    }
    setBusy(false);
  };
  const cancel = async (s) => {
    try {
      const { data } = await api.delete(`/admin/showtimes/${s._id}`);
      setMsg(['ok', `Show cancelled. ${data.refunded} ${data.refunded === 1 ? 'booking was' : 'bookings were'} cancelled and their seats freed`]);
      load();
    } catch (err) {
      setMsg(['bad', errMsg(err)]);
    }
    setConfirm(null);
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="vstack gap-4">
      <div className="dash-head row-head">
        <div>
          <h1 className="page-title">Showtimes</h1>
          <p className="text-2 m-0">
            {shows ? `${shows.filter((s) => !s.cancelled).length} shows · ${totals.booked}/${totals.cap} seats booked · ${inr(totals.rev)}` : ' '}
          </p>
        </div>
        <input type="date" className="form-control w-auto" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
      </div>

      <div className="surface pad timeline-wrap">
        <div className="timeline">
          <div className="tl-hours" aria-hidden="true">
            {Array.from({ length: (T1 - T0) / 2 + 1 }, (_, i) => (
              <span key={i} style={{ left: `${((i * 2) / (T1 - T0)) * 100}%` }} className="mono">{String((T0 + i * 2) % 24).padStart(2, '0')}</span>
            ))}
          </div>
          {byScreen.map(({ sc, list }) => (
            <div key={sc._id} className="tl-row">
              <div className="tl-label">{sc.name}</div>
              <div className="tl-track">
                {list.map((s) => {
                  const a = hourOf(s.startsAt) < T0 ? hourOf(s.startsAt) + 24 : hourOf(s.startsAt);
                  const len = (new Date(s.endsAt) - new Date(s.startsAt)) / 3_600_000;
                  return (
                    <div
                      key={s._id}
                      className={`tl-block ${s.cancelled ? 'cancelled' : ''}`}
                      style={{ left: `${((a - T0) / (T1 - T0)) * 100}%`, width: `${(len / (T1 - T0)) * 100}%`, '--fill': s.capacity ? s.booked / s.capacity : 0 }}
                      title={`${s.movie?.title} ${time(s.startsAt)}–${time(s.endsAt)}, ${s.booked}/${s.capacity}`}
                    >
                      <span className="text-truncate">{s.movie?.title}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="dash-grid with-form">
        <div className="surface">
          {shows === null ? (
            <div className="skeleton dash-skel" />
          ) : shows.length === 0 ? (
            <Empty title="No shows on this day">Schedule one with the form</Empty>
          ) : (
            <table className="table-quiet">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Film</th>
                  <th className="d-none d-md-table-cell">Screen</th>
                  <th className="text-end">Booked</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shows.map((s) => (
                  <tr key={s._id} className={s.cancelled ? 'dim' : ''}>
                    <td className="mono">{time(s.startsAt)}</td>
                    <td>
                      {s.movie?.title}
                      <div className="small-meta">{s.cancelled ? 'Cancelled' : `${s.format} · ${inr(s.revenue)}`}</div>
                    </td>
                    <td className="d-none d-md-table-cell">{s.screen.name}</td>
                    <td className="text-end mono">{s.booked}/{s.capacity}</td>
                    <td className="text-end">
                      {!s.cancelled && new Date(s.startsAt) > new Date() &&
                        (confirm === s._id ? (
                          <span className="d-inline-flex gap-2">
                            <button className="btn btn-danger-quiet btn-sm" onClick={() => cancel(s)}>Cancel show</button>
                            <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(null)}>Keep</button>
                          </span>
                        ) : (
                          <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(s._id)}>Cancel</button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <form className="surface pad vstack gap-3" onSubmit={add}>
          <h2 className="section-title m-0">Schedule a show</h2>
          <div>
            <label className="form-label" htmlFor="sm">Film</label>
            <select id="sm" className="form-select" required value={form.movieId} onChange={set('movieId')}>
              <option value="">Pick a film</option>
              {movies.map((m) => <option key={m._id} value={m._id}>{m.title} ({m.durationMin} min)</option>)}
            </select>
          </div>
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label" htmlFor="ss">Screen</label>
              <select id="ss" className="form-select" required value={form.screenId} onChange={set('screenId')}>
                <option value="">Pick</option>
                {screens.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div className="col-6">
              <label className="form-label" htmlFor="stime">Starts at</label>
              <input id="stime" type="time" className="form-control" required value={form.time} onChange={set('time')} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor="sf">Format</label>
            <select id="sf" className="form-select" value={form.format} onChange={set('format')}>
              {['2D', '3D', 'IMAX'].map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
          <div className="row g-2">
            {[['standard', 'Standard'], ['premium', 'Premium'], ['recliner', 'Recliner']].map(([k, l]) => (
              <div className="col-4" key={k}>
                <label className="form-label" htmlFor={`p-${k}`}>{l} ₹</label>
                <input id={`p-${k}`} type="number" min={50} max={3000} className="form-control" required value={form[k]} onChange={set(k)} />
              </div>
            ))}
          </div>
          <p className="small-meta m-0">Shows on one screen need 20 minutes between them for cleaning</p>
          <Alert kind={msg[0]}>{msg[1]}</Alert>
          <button className="btn btn-accent" disabled={busy}>{busy ? 'Scheduling…' : `Schedule for ${date}`}</button>
        </form>
      </div>
    </div>
  );
}
