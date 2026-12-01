import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api.js';
import Poster from '../components/Poster.jsx';
import DateStrip from '../components/DateStrip.jsx';
import ShowChip from '../components/ShowChip.jsx';
import DotField from '../components/DotField.jsx';
import { Empty, useTitle } from '../components/ui.jsx';
import { gsap, useGSAP, useRefreshOn } from '../scroll.js';
import { longDay, runtime } from '../format.js';

export default function Showtimes() {
  useTitle('Showtimes');
  const [params, setParams] = useSearchParams();
  const [days, setDays] = useState([]);
  const [today, setToday] = useState('');
  const [data, setData] = useState(null);
  const date = params.get('date') || days[0]?.day || '';
  const root = useRef(null);

  useEffect(() => {
    api.get('/days').then((r) => {
      setDays(r.data.days);
      setToday(r.data.today);
    });
  }, []);
  useEffect(() => {
    if (!date) return;
    setData(null);
    api.get('/schedule', { params: { date } }).then((r) => setData(r.data)).catch(() => setData({ movies: [] }));
  }, [date]);
  useRefreshOn([data?.movies?.length]);

  // a new day's films slide in from the right, one after another
  useGSAP(
    () => {
      if (!data?.movies?.length) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (document.hidden) return;
        gsap.fromTo('.sched-row', { x: 60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: 'expo.out' });
        gsap.fromTo('.sched-row .show-chip', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.02, delay: 0.15, ease: 'expo.out' });
      });
      return () => mm.revert();
    },
    { scope: root, revertOnUpdate: true, dependencies: [data] }
  );

  return (
    <div ref={root} className="page-wrap">
      <DotField mode="ambient" className="page-field" />
      <div className="container-app page">
        <div className="page-head">
          <div>
            <h1 className="page-title serif-title">Showtimes</h1>
            {date && <p className="text-2 m-0 mt-1">{longDay(`${date}T12:00:00+05:30`)}</p>}
          </div>
        </div>
        {days.length > 0 && <DateStrip days={days} today={today} value={date} onChange={(d) => setParams({ date: d }, { replace: true })} />}
        {days.length === 0 && data === null ? null : data === null ? (
          <div className="sched">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton sched-skel" />)}</div>
        ) : data.movies.length === 0 ? (
          <Empty title="Nothing left to book on this day">Pick another date above</Empty>
        ) : (
          <div className="sched">
            {data.movies.map(({ movie, shows }) => (
              <div key={movie._id} className="sched-row">
                <Link to={`/films/${movie._id}`} className="sched-poster" tabIndex={-1} aria-hidden="true">
                  <Poster movie={movie} size="sm" />
                </Link>
                <div className="sched-body">
                  <Link to={`/films/${movie._id}`} className="sched-title">{movie.title}</Link>
                  <div className="small-meta">
                    {movie.certificate} · {movie.language} · {movie.genres.join(', ')} · {runtime(movie.durationMin)}
                  </div>
                  <div className="chip-row">
                    {shows.map((s) => (
                      <ShowChip key={s._id} show={s} />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
