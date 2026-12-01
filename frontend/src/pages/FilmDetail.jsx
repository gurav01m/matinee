import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../api.js';
import Poster from '../components/Poster.jsx';
import ShowChip from '../components/ShowChip.jsx';
import { Empty, ICON, useTitle } from '../components/ui.jsx';
import { gsap, useGSAP, useRefreshOn } from '../scroll.js';
import { dayKey, chip, runtime, inr, longDay } from '../format.js';

export default function FilmDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const [day, setDay] = useState('');
  const root = useRef(null);
  useTitle(data?.movie?.title);

  useEffect(() => {
    setData(null);
    api.get(`/movies/${id}`).then((r) => setData(r.data)).catch(() => setMissing(true));
  }, [id]);

  const byDay = useMemo(() => {
    const m = new Map();
    for (const s of data?.shows || []) {
      const k = dayKey(s.startsAt);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(s);
    }
    return m;
  }, [data]);
  const activeDay = day && byDay.has(day) ? day : [...byDay.keys()][0];
  const today = dayKey(Date.now());
  useRefreshOn([data]);

  useGSAP(
    () => {
      if (!data) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (!document.hidden) {
          const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
          tl.fromTo('.fd-poster .poster', { y: 120, rotate: -8, opacity: 0 }, { y: 0, rotate: 0, opacity: 1, duration: 1.3 })
            .fromTo('.fd-word', { yPercent: 110 }, { yPercent: 0, duration: 1, stagger: 0.06 }, 0.15)
            .fromTo('.fd-rest', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.07 }, 0.4);
        }
        // the poster drifts and the colour wash dims as you scroll past the header
        gsap.to('.fd-poster', { yPercent: 14, rotate: 3, ease: 'none', scrollTrigger: { trigger: '.fd-hero', start: 'top top', end: 'bottom top', scrub: 0.5 } });
        gsap.to('.fd-hero-bg', { opacity: 0.3, ease: 'none', scrollTrigger: { trigger: '.fd-hero', start: 'top top', end: 'bottom top', scrub: 0.5 } });
      });
      return () => mm.revert();
    },
    { scope: root, revertOnUpdate: true, dependencies: [data] }
  );

  if (missing)
    return (
      <div className="container-app page">
        <Empty title="This film is not showing">
          <Link to="/films">See what is playing</Link>
        </Empty>
      </div>
    );
  if (!data) return <div className="container-app page"><div className="skeleton fd-skel" /></div>;
  const { movie } = data;
  const from = data.shows.length ? Math.min(...data.shows.map((s) => s.prices.standard)) : null;

  return (
    <div ref={root}>
      <section className="fd-hero" style={{ '--film-bg': movie.palette.bg, '--film-accent': movie.palette.accent }}>
        <div className="fd-hero-bg" aria-hidden="true" style={movie.posterUrl ? { backgroundImage: `url("${movie.posterUrl}")` } : undefined} />
        <div className="fd-hero-fade" aria-hidden="true" />
        <div className="container-app fd-inner">
          <div className="fd-copy">
            <Link to="/films" className="back-link fd-rest">
              <ArrowLeft {...ICON} /> Films
            </Link>
            <h1 className="display fd-title" aria-label={movie.title}>
              {movie.title.split(' ').map((w, i) => (
                <span className="word-mask" key={i} aria-hidden="true">
                  <span className="fd-word">{w}</span>
                </span>
              ))}
            </h1>
            {movie.tagline && <p className="lede fd-rest">{movie.tagline}</p>}
            <dl className="fd-facts fd-rest">
              <div><dt>Certificate</dt><dd>{movie.certificate}</dd></div>
              <div><dt>Running time</dt><dd className="mono">{runtime(movie.durationMin)}</dd></div>
              <div><dt>Language</dt><dd>{movie.language}</dd></div>
              <div><dt>Genre</dt><dd>{movie.genres.join(', ')}</dd></div>
              {from && <div><dt>Tickets from</dt><dd className="mono">{inr(from)}</dd></div>}
            </dl>
          </div>
          <div className="fd-poster">
            <Poster movie={movie} size="xl" />
          </div>
        </div>
      </section>

      <section className="container-app fd-body">
        <div className="fd-about">
          <h2 className="section-title">About the film</h2>
          <p className="fd-desc">{movie.description}</p>
          {movie.director && (
            <p className="small-meta m-0">
              Directed by <span className="text-2">{movie.director}</span>
            </p>
          )}
          {movie.cast?.length > 0 && (
            <div className="cast">
              <div className="small-meta">Cast</div>
              <ul>
                {movie.cast.map((c) => (
                  <li key={c}>
                    <span className="cast-dot" aria-hidden="true">{c.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="fd-shows" id="shows">
          <h2 className="section-title">Book a show</h2>
          {byDay.size === 0 ? (
            <Empty title="No shows scheduled yet">Check back soon, the box office adds shows every week</Empty>
          ) : (
            <>
              <div className="datestrip compact">
                {[...byDay.keys()].map((k) => {
                  const c = chip(k, today);
                  return (
                    <button key={k} className={`date-chip ${activeDay === k ? 'on' : ''}`} onClick={() => setDay(k)} aria-pressed={activeDay === k}>
                      <span className="dc-top">{c.top}</span>
                      <span className="dc-num mono">{c.num}</span>
                      <span className="dc-meta">{byDay.get(k).length} shows</span>
                    </button>
                  );
                })}
              </div>
              <p className="small-meta">{longDay(`${activeDay}T12:00:00+05:30`)}</p>
              <div className="chip-row">
                {byDay.get(activeDay).map((s) => (
                  <ShowChip key={s._id} show={s} />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
