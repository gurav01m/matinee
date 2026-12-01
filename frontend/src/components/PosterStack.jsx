import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Poster from './Poster.jsx';
import { gsap, Draggable, motionOK } from '../scroll.js';
import { runtime, time, dayLabel } from '../format.js';

/*
  The hero's stack of posters.
  Tap the front poster to send it to the back, tap a poster peeking out behind to pull it
  forward, or throw the front one away with a swipe. It also turns over on its own every
  few seconds until you touch it.
*/
const SLOTS = [
  { x: 0, y: 0, rotate: -3, scale: 1 },
  { x: 46, y: -14, rotate: 5, scale: 0.92 },
  { x: 86, y: -26, rotate: 11, scale: 0.84 },
];

export default function PosterStack({ movies }) {
  const box = useRef(null);
  const cards = useRef([]);
  const order = useRef(movies.map((_, i) => i));
  const busy = useRef(false);
  const drags = useRef([]);
  const dragged = useRef(0);
  // only the poster on top can be dragged
  const syncDrag = () => drags.current.forEach((d, idx) => (idx === order.current[0] ? d.enable() : d.disable()));
  const idleUntil = useRef(0);
  const [front, setFront] = useState(0);
  const animate = motionOK();

  const place = (instant) => {
    order.current.forEach((idx, pos) => {
      const el = cards.current[idx];
      if (!el) return;
      const slot = SLOTS[Math.min(pos, SLOTS.length - 1)];
      const v = { ...slot, x: slot.x, y: slot.y, zIndex: 20 - pos, autoAlpha: pos < SLOTS.length ? 1 : 0, filter: `brightness(${1 - pos * 0.18})` };
      instant || !animate ? gsap.set(el, v) : gsap.to(el, { ...v, duration: 0.7, ease: 'expo.out', overwrite: 'auto' });
      el.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
    });
    setFront(order.current[0]);
    syncDrag();
  };

  // send the front poster away in a direction, then tuck it in at the back
  const sendBack = (dir = -1, fromDrag = false) => {
    if (busy.current || movies.length < 2) return;
    busy.current = true;
    const idx = order.current[0];
    const el = cards.current[idx];
    const done = () => {
      order.current = [...order.current.slice(1), idx];
      gsap.set(el, { zIndex: 0, x: SLOTS[2].x, y: SLOTS[2].y, rotate: SLOTS[2].rotate, scale: 0.8, autoAlpha: 0 });
      place(false);
      busy.current = false;
    };
    if (!animate) return done();
    gsap.to(el, { x: dir * 340, y: fromDrag ? '+=40' : 60, rotate: dir * 24, autoAlpha: 0, duration: 0.45, ease: 'power2.in', onComplete: done });
  };

  const bringForward = (idx) => {
    if (busy.current) return;
    order.current = [idx, ...order.current.filter((i) => i !== idx)];
    place(false);
  };
  const prev = () => bringForward(order.current[order.current.length - 1]);
  const touch = () => (idleUntil.current = Date.now() + 9000);

  useEffect(() => {
    order.current = movies.map((_, i) => i);
    place(true);
    if (animate && !document.hidden) {
      gsap.fromTo(cards.current.filter(Boolean), { yPercent: 30, autoAlpha: 0 }, {
        yPercent: 0, autoAlpha: (i) => (i < SLOTS.length ? 1 : 0), duration: 1.2, stagger: 0.1, ease: 'expo.out', delay: 0.3,
      });
    }
    // the front poster can be thrown with a finger or the mouse; taps are plain clicks
    drags.current = cards.current.filter(Boolean).map((el, idx) =>
      Draggable.create(el, {
        type: 'x,y',
        zIndexBoost: false,
        minimumMovement: 8,
        onPress: touch,
        onDragEnd() {
          touch();
          dragged.current = Date.now();
          if (Math.abs(this.x) > 90 || Math.abs(this.y) > 140) sendBack(this.x >= 0 ? 1 : -1, true);
          else place(false);
        },
      })[0]
    );
    syncDrag();
    const timer = setInterval(() => {
      if (document.hidden || Date.now() < idleUntil.current || !box.current) return;
      const r = box.current.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) sendBack(-1);
    }, 4200);
    return () => {
      clearInterval(timer);
      drags.current.forEach((d) => d.kill());
      drags.current = [];
    };
  }, [movies]);

  const m = movies[front];
  return (
    <div className="stack-wrap">
      <div className="stack" ref={box} onMouseEnter={touch}>
        {movies.map((movie, i) => (
          <div
            key={movie._id}
            ref={(n) => (cards.current[i] = n)}
            className="stack-card"
            aria-label={`${movie.title} poster`}
            onClick={() => {
              // a click right after a throw is part of the throw
              if (Date.now() - dragged.current < 250) return;
              touch();
              order.current[0] === i ? sendBack(-1) : bringForward(i);
            }}
          >
            <Poster movie={movie} size="lg" />
          </div>
        ))}
      </div>
      {m && (
        <div className="stack-caption">
          <div className="stack-nav">
            <button type="button" className="icon-round" aria-label="Previous film" onClick={() => (touch(), prev())}>
              <ArrowLeft size={16} strokeWidth={1.5} />
            </button>
            <span className="mono small-meta">
              {String(front + 1).padStart(2, '0')} / {String(movies.length).padStart(2, '0')}
            </span>
            <button type="button" className="icon-round" aria-label="Next film" onClick={() => (touch(), sendBack(-1))}>
              <ArrowRight size={16} strokeWidth={1.5} />
            </button>
          </div>
          <div className="stack-info" key={m._id}>
            <div className="stack-title">{m.title}</div>
            <div className="small-meta">
              {m.language} · {m.certificate} · {runtime(m.durationMin)}
              {m.next && (
                <>
                  {' · '}next <span className="mono">{dayLabel(m.next)}, {time(m.next)}</span>
                </>
              )}
            </div>
          </div>
          <Link to={`/films/${m._id}`} className="btn btn-quiet btn-sm">Book</Link>
        </div>
      )}
    </div>
  );
}
