import { chip } from '../format.js';

// A strip of days that have shows. Picking one updates the page below.
export default function DateStrip({ days, today, value, onChange }) {
  return (
    <div className="datestrip" role="tablist" aria-label="Date">
      {days.map(({ day, shows }) => {
        const c = chip(day, today);
        return (
          <button key={day} role="tab" aria-selected={value === day} className={`date-chip ${value === day ? 'on' : ''}`} onClick={() => onChange(day)}>
            <span className="dc-top">{c.top}</span>
            <span className="dc-num mono">{c.num}</span>
            <span className="dc-meta">{shows} shows</span>
          </button>
        );
      })}
    </div>
  );
}
