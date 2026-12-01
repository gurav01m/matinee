import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Poster from './Poster.jsx';
import { gsap, Draggable, ScrollTrigger, motionOK } from '../scroll.js';
import { dayLabel, time, runtime, inr } from '../format.js';

/*
  "Now showing" as a coverflow you can play with.
  Drag or throw it, click a poster at the side to bring it to the middle, click the middle one
  to open the film, use the arrow buttons, the keyboard arrows or a sideways trackpad swipe.
  Posters turn away from you as they leave the middle.
*/
export default function FilmRail({ movies }) {
  const nav = useNavigate();
  const frame = useRef(null);
  const track = useRef(null);
  const cards = useRef([]);
  const drag = useRef(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const animate = motionOK();

  // x that puts card i in the middle of the frame
  const xFor = (i) => {
    const c = cards.current[i];
    return c ? frame.current.clientWidth / 2 - (c.offsetLeft + c.offsetWidth / 2) : 0;
  };
  const nearest = (x) => {
    let best = 0;
    cards.current.forEach((_, i) => Math.abs(xFor(i) - x) < Math.abs(xFor(best) - x) && (best = i));
    return best;
  };

  const turn = () => {
    const fr = frame.current.getBoundingClientRect();
    const mid = fr.left + fr.width / 2;
    cards.current.forEach((c) => {
      if (!c) return;
      const r = c.getBoundingClientRect();
      const d = gsap.utils.clamp(-1.6, 1.6, (r.left + r.width / 2 - mid) / (fr.width / 2.4));
      const a = Math.abs(d);
      gsap.set(c.firstElementChild, {
        rotateY: -d * 38,
        scale: 1 - Math.min(a, 1) * 0.2,
        z: -a * 160,
        opacity: 1 - Math.min(a, 1.4) * 0.4,
        transformPerspective: 1100,
      });
    });
  };

  const settle = (i) => {
    activeRef.current = i;
    setActive(i);
  };

  const goTo = (i, instant) => {
    const n = gsap.utils.clamp(0, movies.length - 1, i);
    settle(n);
    gsap.to(track.current, { x: xFor(n), duration: instant || !animate ? 0 : 0.8, ease: 'expo.out', onUpdate: turn, onComplete: () => drag.current?.update() });
  };

  useEffect(() => {
    if (!movies.length) return;
    const start = Math.min(1, movies.length - 1);
    gsap.set(track.current, { x: xFor(start) });
    settle(start);
    turn();

    const bounds = () => ({ minX: xFor(movies.length - 1), maxX: xFor(0) });
    drag.current = Draggable.create(track.current, {
      type: 'x',
      inertia: animate,
      bounds: bounds(),
      edgeResistance: 0.8,
      dragResistance: 0.05,
      minimumMovement: 6,
      allowNativeTouchScrolling: true,
      snap: (x) => xFor(nearest(x)),
      onDrag: turn,
      onThrowUpdate: turn,
      onDragEnd() {
        if (!animate) goTo(nearest(this.x));
      },
      // a press without a drag: a poster at the side comes to the middle, the middle one opens
      onClick(e) {
        const card = e.target.closest?.('.rail-card');
        const i = cards.current.indexOf(card);
        if (i < 0) return;
        if (i === activeRef.current) nav(`/films/${movies[i]._id}`);
        else goTo(i);
      },
      onThrowComplete() {
        settle(nearest(this.x));
        turn();
      },
    })[0];

    // the rail slides in from the right the first time you reach it
    let intro;
    if (animate && !document.hidden) {
      intro = ScrollTrigger.create({
        trigger: frame.current,
        start: 'top 85%',
        once: true,
        onEnter: () => gsap.from(track.current, { x: `+=${frame.current.clientWidth * 0.6}`, duration: 1.4, ease: 'expo.out', onUpdate: turn }),
      });
    }

    const onResize = () => {
      drag.current?.applyBounds(bounds());
      gsap.set(track.current, { x: xFor(activeRef.current) });
      turn();
    };
    window.addEventListener('resize', onResize);

    // sideways trackpad swipes move one film at a time; vertical scrolling is left alone
    let wheelLock = 0;
    const onWheel = (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 8) return;
      e.preventDefault();
      if (Date.now() < wheelLock) return;
      wheelLock = Date.now() + 320;
      goTo(activeRef.current + (e.deltaX > 0 ? 1 : -1));
    };
    frame.current.addEventListener('wheel', onWheel, { passive: false });
    const el = frame.current;
    return () => {
      drag.current?.kill();
      intro?.kill();
      window.removeEventListener('resize', onResize);
      el.removeEventListener('wheel', onWheel);
    };
  }, [movies]);

  const onKey = (e) => {
    if (e.key === 'ArrowRight') (e.preventDefault(), goTo(activeRef.current + 1));
    if (e.key === 'ArrowLeft') (e.preventDefault(), goTo(activeRef.current - 1));
    if (e.key === 'Enter') nav(`/films/${movies[activeRef.current]._id}`);
  };

  const m = movies[active];
  return (
    <div className="rail">
      <div
        className="rail-frame"
        ref={frame}
        tabIndex={0}
        role="listbox"
        aria-label="Now showing. Use the arrow keys to move, Enter to open a film"
        aria-activedescendant={m ? `rail-${m._id}` : undefined}
        onKeyDown={onKey}
      >
        <div className="rail-track" ref={track}>
          {movies.map((movie, i) => (
            <div className={`rail-card ${i === active ? 'is-active' : ''}`} key={movie._id} ref={(n) => (cards.current[i] = n)} id={`rail-${movie._id}`} role="option" aria-selected={i === active}>
              <Link
                to={`/films/${movie._id}`}
                className="rail-link"
                draggable="false"
                tabIndex={-1}
                // the drag handler decides what a click does
                onClick={(e) => e.preventDefault()}
              >
                <Poster movie={movie} size="lg" />
              </Link>
            </div>
          ))}
        </div>
      </div>

      {m && (
        <div className="container-app rail-bar">
          <div className="rail-now" key={m._id}>
            <div className="rail-title">{m.title}</div>
            <div className="small-meta">
              {m.language} · {m.certificate} · {m.genres.join(', ')} · {runtime(m.durationMin)}
              {m.from ? ` · from ${inr(m.from)}` : ''}
            </div>
          </div>
          <div className="rail-actions">
            {m.nextId && (
              <Link to={`/book/${m.nextId}`} className="btn btn-accent">
                Book <span className="mono">{dayLabel(m.next)}, {time(m.next)}</span>
              </Link>
            )}
            <Link to={`/films/${m._id}`} className="btn btn-quiet">All shows</Link>
          </div>
          <div className="rail-nav">
            <button type="button" className="icon-round" aria-label="Previous film" onClick={() => goTo(active - 1)} disabled={active === 0}>
              <ArrowLeft size={16} strokeWidth={1.5} />
            </button>
            <div className="rail-progress" aria-hidden="true">
              <i style={{ transform: `scaleX(${(active + 1) / movies.length})` }} />
            </div>
            <span className="mono small-meta">
              {String(active + 1).padStart(2, '0')} / {String(movies.length).padStart(2, '0')}
            </span>
            <button type="button" className="icon-round" aria-label="Next film" onClick={() => goTo(active + 1)} disabled={active === movies.length - 1}>
              <ArrowRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
