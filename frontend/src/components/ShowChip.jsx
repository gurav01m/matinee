import { Link } from 'react-router-dom';
import { time } from '../format.js';

// One bookable show: the time like a cinema board, the format and how full the hall is
export default function ShowChip({ show }) {
  const r = show.capacity ? show.booked / show.capacity : 0;
  const full = show.booked >= show.capacity;
  const cls = full ? 'full' : r >= 0.75 ? 'hot' : '';
  const label = `${time(show.startsAt)}, ${show.screen?.name}, ${show.format}, ${show.capacity - show.booked} seats left`;
  const body = (
    <>
      <span className="sc-time mono">{time(show.startsAt)}</span>
      <span className="sc-meta">
        {show.screen?.name} · {show.format}
      </span>
      <span className="sc-bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${Math.max(0.04, r)})` }} />
      </span>
    </>
  );
  return full ? (
    <span className={`show-chip ${cls}`} aria-label={`${label}, sold out`}>{body}</span>
  ) : (
    <Link to={`/book/${show._id}`} className={`show-chip ${cls}`} aria-label={label}>{body}</Link>
  );
}
