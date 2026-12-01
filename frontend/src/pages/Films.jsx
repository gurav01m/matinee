import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import api from '../api.js';
import Poster from '../components/Poster.jsx';
import DotField from '../components/DotField.jsx';
import { Empty, ICON, useTitle } from '../components/ui.jsx';
import { gsap, ScrollTrigger, useGSAP, useRefreshOn } from '../scroll.js';
import { runtime, dayLabel, time, inr } from '../format.js';

export default function Films() {
  useTitle('Films');
  const [params, setParams] = useSearchParams();
  const genre = params.get('genre') || '';
  const [q, setQ] = useState(params.get('q') || '');
  const [genres, setGenres] = useState([]);
  const [movies, setMovies] = useState(null);
  const root = useRef(null);

  useEffect(() => {
    // only genres that have a film right now
    Promise.all([api.get('/genres'), api.get('/movies')]).then(([g, m]) => setGenres(g.data.filter((x) => m.data.some((f) => f.genres.includes(x)))));
  }, []);
  useEffect(() => {
    const id = setTimeout(() => {
      const p = {};
      if (genre) p.genre = genre;
      if (q.trim()) p.q = q.trim();
      api.get('/movies', { params: p }).then((r) => setMovies(r.data)).catch(() => setMovies([]));
    }, 180);
    return () => clearTimeout(id);
  }, [genre, q]);
  useRefreshOn([movies?.length]);

  const setGenre = (g) => {
    const p = new URLSearchParams(params);
    g ? p.set('genre', g) : p.delete('genre');
    setParams(p, { replace: true });
  };

  // posters deal in like cards as they scroll into view, tilting toward the cursor on hover
  useGSAP(
    () => {
      if (!movies?.length) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (document.hidden) return;
        const cards = gsap.utils.toArray('.film-card');
        gsap.set(cards, { y: 80, opacity: 0, rotateX: 14, transformPerspective: 900 });
        ScrollTrigger.batch(cards, {
          start: 'top 94%',
          onEnter: (b) => gsap.to(b, { y: 0, opacity: 1, rotateX: 0, duration: 0.9, stagger: 0.07, ease: 'expo.out', overwrite: true }),
        });
      });
      mm.add('(prefers-reduced-motion: no-preference) and (hover: hover)', () => {
        const cards = gsap.utils.toArray('.film-card .poster');
        const handlers = cards.map((el) => {
          const rx = gsap.quickTo(el, 'rotateX', { duration: 0.5, ease: 'power3' });
          const ry = gsap.quickTo(el, 'rotateY', { duration: 0.5, ease: 'power3' });
          const move = (e) => {
            const r = el.getBoundingClientRect();
            ry(((e.clientX - r.left) / r.width - 0.5) * 12);
            rx(-((e.clientY - r.top) / r.height - 0.5) * 12);
          };
          const leave = () => (rx(0), ry(0));
          el.addEventListener('pointermove', move);
          el.addEventListener('pointerleave', leave);
          gsap.set(el, { transformPerspective: 800 });
          return () => (el.removeEventListener('pointermove', move), el.removeEventListener('pointerleave', leave));
        });
        return () => handlers.forEach((h) => h());
      });
      return () => mm.revert();
    },
    { scope: root, revertOnUpdate: true, dependencies: [movies?.map((m) => m._id).join()] }
  );

  return (
    <div ref={root} className="page-wrap">
      <DotField mode="ambient" className="page-field" />
      <div className="container-app page">
        <div className="page-head">
          <h1 className="page-title serif-title">Films</h1>
          <div className="search-mini">
            <Search {...ICON} className="muted" />
            <input className="form-control" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search films" maxLength={60} />
          </div>
        </div>
        <div className="genre-row" role="tablist" aria-label="Genre">
          <button className={`chip ${!genre ? 'on' : ''}`} onClick={() => setGenre('')}>All</button>
          {genres.map((g) => (
            <button key={g} className={`chip ${genre === g ? 'on' : ''}`} onClick={() => setGenre(g)}>{g}</button>
          ))}
        </div>
        {movies === null ? (
          <div className="film-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton poster-skel" />)}</div>
        ) : movies.length === 0 ? (
          <Empty title="No films match">Try another genre or clear the search</Empty>
        ) : (
          <div className="film-grid">
            {movies.map((m) => (
              <Link key={m._id} to={`/films/${m._id}`} className="film-card">
                <Poster movie={m} />
                <div className="film-meta">
                  <div className="film-title">{m.title}</div>
                  <div className="small-meta">
                    {m.certificate} · {m.language} · {runtime(m.durationMin)}
                  </div>
                  <div className="small-meta mono">
                    {m.next ? `${dayLabel(m.next)}, ${time(m.next)} · from ${inr(m.from)}` : 'No shows scheduled'}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
