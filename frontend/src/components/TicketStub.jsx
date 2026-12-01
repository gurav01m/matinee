import { Link } from 'react-router-dom';
import Poster from './Poster.jsx';
import { inr, time, dayLabel } from '../format.js';

// A deterministic barcode drawn from the booking code
function Barcode({ code }) {
  const bars = [];
  let x = 0;
  for (let i = 0; i < code.length * 4; i++) {
    const c = code.charCodeAt(i % code.length) * (i + 7);
    const w = 1 + (c % 3);
    if (i % 2 === 0) bars.push(<rect key={i} x={x} y="0" width={w} height="40" />);
    x += w + 1;
  }
  return (
    <svg className="barcode" viewBox={`0 0 ${x} 40`} preserveAspectRatio="none" aria-hidden="true">
      {bars}
    </svg>
  );
}

export default function TicketStub({ r, link = true, children }) {
  const s = r.showtime;
  const m = s.movie;
  const rows = [...new Set(r.seats.map((x) => x.code.replace(/\d+/, '')))];
  const Wrap = link ? Link : 'div';
  return (
    <div className={`ticket ${r.status === 'cancelled' ? 'void' : ''}`} style={{ '--film-accent': m.palette?.accent || 'var(--accent)' }}>
      <Wrap {...(link ? { to: `/tickets/${r._id}` } : {})} className="ticket-main">
        <Poster movie={m} size="xs" />
        <div className="ticket-info">
          <div className="ticket-title">{m.title}</div>
          <div className="small-meta">
            {dayLabel(s.startsAt)} · <span className="mono">{time(s.startsAt)}</span> · {s.screen?.name}
          </div>
          <div className="ticket-seats mono">{r.seats.map((x) => x.code).join(' ')}</div>
        </div>
      </Wrap>
      <div className="ticket-tear">
        <div className="tear-grid">
          <span>Row</span>
          <strong className="mono">{rows.join(' ')}</strong>
          <span>Seats</span>
          <strong className="mono">{r.seats.length}</strong>
        </div>
        <Barcode code={r.code} />
        <div className="mono small-meta">{r.code}</div>
        <div className="mono ticket-total">{inr(r.total)}</div>
        {children}
      </div>
    </div>
  );
}
