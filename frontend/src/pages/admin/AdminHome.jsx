import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../api.js';
import { Alert, useTitle } from '../../components/ui.jsx';
import { CountUp, useEnter } from '../../motion.jsx';
import { inr, time, dayLabel, pct } from '../../format.js';

// Revenue per day as a smooth line on a muted grid. The latest day carries the accent.
function RevenueChart({ daily }) {
  const W = 720, H = 260, P = { l: 52, r: 16, t: 16, b: 28 };
  const days = useMemo(() => {
    const out = [];
    const end = new Date(Date.now() + 5.5 * 3_600_000);
    const by = new Map(daily.map((d) => [d._id, d.revenue]));
    for (let i = 29; i >= 0; i--) {
      const k = new Date(end.getTime() - i * 86_400_000).toISOString().slice(0, 10);
      out.push({ k, v: by.get(k) || 0 });
    }
    return out;
  }, [daily]);
  const max = Math.max(...days.map((d) => d.v), 1);
  const top = Math.ceil(max / 50000) * 50000;
  const x = (i) => P.l + (i * (W - P.l - P.r)) / (days.length - 1);
  const y = (v) => H - P.b - (v / top) * (H - P.t - P.b);
  const pts = days.map((d, i) => [x(i), y(d.v)]);
  // Catmull-Rom to Bezier for a smooth line
  let path = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    path += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  const [hover, setHover] = useState(null);
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Revenue per day, last 30 days" onMouseLeave={() => setHover(null)}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={P.l} x2={W - P.r} y1={y(top * f)} y2={y(top * f)} className="grid" />
          <text x={P.l - 8} y={y(top * f) + 4} textAnchor="end" className="axis">{top * f >= 1000 ? `${Math.round((top * f) / 1000)}k` : 0}</text>
        </g>
      ))}
      {days.map((d, i) =>
        i % 5 === 4 ? (
          <text key={d.k} x={x(i)} y={H - 8} textAnchor="middle" className="axis">
            {new Date(`${d.k}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
          </text>
        ) : null
      )}
      <path d={`${path} L${x(days.length - 1)},${H - P.b} L${P.l},${H - P.b} Z`} className="area" />
      <path d={path} className="line" />
      <circle cx={last[0]} cy={last[1]} r="4" className="dot-accent" />
      {days.map((d, i) => (
        <rect key={d.k} x={x(i) - (W - P.l - P.r) / 60} y={P.t} width={(W - P.l - P.r) / 30} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(i)} />
      ))}
      {hover !== null && (
        <g pointerEvents="none">
          <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} className="grid strong" />
          <circle cx={pts[hover][0]} cy={pts[hover][1]} r="3.5" className="dot-ink" />
          <text x={Math.min(x(hover) + 8, W - 130)} y={P.t + 14} className="tip">
            {new Date(`${days[hover].k}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {inr(days[hover].v)}
          </text>
        </g>
      )}
    </svg>
  );
}

export default function AdminHome() {
  useTitle('Box office');
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/admin/stats').then((r) => setS(r.data)).catch((e) => setError(errMsg(e)));
  }, []);
  const ref = useEnter([!!s]);
  const month = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

  if (error) return <Alert>{error}</Alert>;
  if (!s) return <div className="skeleton dash-skel" />;
  const topRev = s.byMovie[0]?.revenue || 1;
  const last7 = s.daily.slice(-7).reduce((n, d) => n + d.revenue, 0);
  const prev7 = s.daily.slice(-14, -7).reduce((n, d) => n + d.revenue, 0);
  const change = prev7 ? (last7 - prev7) / prev7 : 0;

  return (
    <div className="vstack gap-4" ref={ref}>
      <div className="dash-head">
        <h1 className="page-title">Box office</h1>
        <p className="text-2 m-0">{month} · all times in IST</p>
      </div>
      <div className="stats">
        <div className="stat">
          <div className="stat-label">Revenue, all bookings</div>
          <div className="stat-fig"><CountUp value={s.revenue} format={inr} /></div>
          <div className="stat-sub">
            <span className={change >= 0 ? 'good' : 'bad'}>{change >= 0 ? '+' : ''}{Math.round(change * 100)}%</span> last 7 days vs the 7 before
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Tickets sold</div>
          <div className="stat-fig"><CountUp value={s.tickets} /></div>
          <div className="stat-sub">in {s.reservations.toLocaleString('en-IN')} bookings</div>
        </div>
        <div className="stat">
          <div className="stat-label">Occupancy</div>
          <div className="stat-fig"><CountUp value={s.occupancy * 100} format={(n) => `${Math.round(n)}%`} /></div>
          <div className="stat-sub">across {s.showsPlayed} shows in the last 30 days</div>
        </div>
        <div className="stat">
          <div className="stat-label">Cancelled bookings</div>
          <div className="stat-fig"><CountUp value={s.cancelled} /></div>
          <div className="stat-sub">{pct(s.cancelled / Math.max(1, s.cancelled + s.reservations))} of all bookings</div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="surface pad">
          <div className="d-flex justify-content-between align-items-baseline mb-2">
            <h2 className="section-title m-0">Revenue per day</h2>
            <span className="small-meta">last 30 days, by booking date</span>
          </div>
          <RevenueChart daily={s.daily} />
        </div>
        <div className="surface pad">
          <h2 className="section-title">Revenue by film</h2>
          <ul className="ranked">
            {s.byMovie.map((m, i) => (
              <li key={m._id}>
                <div className="ranked-top">
                  <span className="text-truncate">{m.title}</span>
                  <span className="mono">{inr(m.revenue)}</span>
                </div>
                <div className="ranked-bar">
                  <i className={i === 0 ? 'lead' : ''} style={{ transform: `scaleX(${m.revenue / topRev})` }} />
                </div>
                <div className="small-meta">{m.tickets.toLocaleString('en-IN')} tickets</div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="surface pad">
        <div className="d-flex justify-content-between align-items-baseline">
          <h2 className="section-title">Coming up</h2>
          <Link to="/admin/showtimes" className="small">All showtimes</Link>
        </div>
        <table className="table-quiet">
          <thead>
            <tr>
              <th>Show</th>
              <th>Screen</th>
              <th className="text-end">Booked</th>
              <th className="d-none d-sm-table-cell" style={{ width: '30%' }}>Capacity</th>
            </tr>
          </thead>
          <tbody>
            {s.upcoming.map((u) => (
              <tr key={u._id}>
                <td>
                  {u.title}
                  <div className="small-meta mono">{dayLabel(u.startsAt)} {time(u.startsAt)}</div>
                </td>
                <td>{u.screen}</td>
                <td className="text-end mono">{u.booked}/{u.capacity}</td>
                <td className="d-none d-sm-table-cell">
                  <div className="ranked-bar"><i style={{ transform: `scaleX(${u.booked / u.capacity})` }} /></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
