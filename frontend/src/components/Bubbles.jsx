import { useEffect, useRef } from 'react';
import { reducedMotion } from '../motion.jsx';

/*
  Round chips that fall into place with light gravity, collide with each other,
  get nudged by the cursor and can be dragged and thrown.
  items: [{ key, content, size, tone: 'ink' | 'accent' | 'light', href? }]
*/
export default function Bubbles({ items, height = 320, onPick }) {
  const box = useRef(null);
  const els = useRef([]);

  useEffect(() => {
    const el = box.current;
    const still = reducedMotion();
    let W = el.clientWidth;
    const H = height;
    const bodies = items.map((it, i) => {
      const r = (it.size || 72) / 2;
      // lay them out in a loose row so reduced-motion users still get a tidy picture
      const cols = Math.max(1, Math.floor(W / 96));
      const restX = r + ((i % cols) + 0.5) * ((W - 2 * r) / cols);
      return {
        r,
        x: still ? restX : r + ((i * 0.6180339) % 1) * Math.max(1, W - 2 * r),
        y: still ? H - r - Math.floor(i / cols) * (r * 2 + 4) : -r - (i % 5) * 70 - Math.floor(i / 5) * 40,
        vx: still ? 0 : ((i % 3) - 1) * 1.2,
        vy: 0,
      };
    });
    const place = () =>
      bodies.forEach((b, i) => {
        const n = els.current[i];
        if (n) n.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
      });
    place();
    if (still) return;

    const mouse = { x: -999, y: -999, vx: 0, vy: 0, in: false };
    let drag = null;
    let raf = 0;
    let started = false;
    const G = 0.32;

    const step = () => {
      for (const b of bodies) {
        if (b === drag?.body) continue;
        b.vy += G;
        if (mouse.in) {
          const dx = b.x - mouse.x, dy = b.y - mouse.y;
          const d = Math.hypot(dx, dy);
          const reach = b.r + 46;
          if (d < reach && d > 0.1) {
            const f = (1 - d / reach) * 1.6;
            b.vx += (dx / d) * f + mouse.vx * 0.04;
            b.vy += (dy / d) * f + mouse.vy * 0.04;
          }
        }
        b.vx *= 0.992;
        b.vy *= 0.992;
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.6; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.6; }
        if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * 0.45; b.vx *= 0.9; }
        if (b.y < -H) b.vy = Math.abs(b.vy);
      }
      // pairwise collisions, a few passes for stable stacking
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i], c = bodies[j];
            const dx = c.x - a.x, dy = c.y - a.y;
            const d = Math.hypot(dx, dy) || 0.01;
            const min = a.r + c.r + 2;
            if (d < min) {
              const nx = dx / d, ny = dy / d, over = (min - d) / 2;
              const aFixed = a === drag?.body, cFixed = c === drag?.body;
              if (!aFixed) { a.x -= nx * over * (cFixed ? 2 : 1); a.y -= ny * over * (cFixed ? 2 : 1); }
              if (!cFixed) { c.x += nx * over * (aFixed ? 2 : 1); c.y += ny * over * (aFixed ? 2 : 1); }
              const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
              if (rel < 0) {
                const imp = -rel * 0.55;
                if (!aFixed) { a.vx -= nx * imp; a.vy -= ny * imp; }
                if (!cFixed) { c.vx += nx * imp; c.vy += ny * imp; }
              }
            }
          }
        }
      }
      place();
      mouse.vx *= 0.8;
      mouse.vy *= 0.8;
      raf = requestAnimationFrame(step);
    };

    const local = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e) => {
      const p = local(e);
      mouse.vx = p.x - mouse.x;
      mouse.vy = p.y - mouse.y;
      mouse.x = p.x;
      mouse.y = p.y;
      mouse.in = p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40;
      if (drag) {
        drag.body.vx = p.x - drag.ox - drag.body.x;
        drag.body.vy = p.y - drag.oy - drag.body.y;
        drag.body.x = p.x - drag.ox;
        drag.body.y = p.y - drag.oy;
        drag.moved += Math.abs(mouse.vx) + Math.abs(mouse.vy);
      }
    };
    const onDown = (e) => {
      const i = els.current.findIndex((n) => n && n.contains(e.target));
      if (i < 0) return;
      const p = local(e);
      const b = bodies[i];
      drag = { body: b, ox: p.x - b.x, oy: p.y - b.y, moved: 0, index: i };
      el.setPointerCapture?.(e.pointerId);
    };
    const onUp = () => {
      if (drag && drag.moved < 6) onPick?.(items[drag.index]);
      drag = null;
    };
    const onResize = () => (W = el.clientWidth);

    // start falling when the section scrolls into view
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started) {
        started = true;
        raf = requestAnimationFrame(step);
      }
    }, { threshold: 0.25 });
    io.observe(el);
    window.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
    };
  }, [items, height]);

  return (
    <div ref={box} className="bubbles" style={{ height }}>
      {items.map((it, i) => (
        <div
          key={it.key}
          ref={(n) => (els.current[i] = n)}
          className={`bubble ${it.tone || 'light'}`}
          style={{ width: it.size || 72, height: it.size || 72 }}
          title={it.title}
        >
          {it.content}
        </div>
      ))}
    </div>
  );
}
