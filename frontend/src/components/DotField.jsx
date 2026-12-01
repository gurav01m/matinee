import { useEffect, useRef } from 'react';
import { reducedMotion } from '../motion.jsx';

/*
  A field of dots that drifts a little and moves out of the cursor's way, then springs back.
  mode="house":   the auditorium seen from the screen. Curved seat rows, a projector beam of dust
                  from the booth, and seats that light up amber one by one as people book them
  mode="ambient": a sparse grid behind a whole page
*/

const AMBER = '240, 180, 76';
const INK = '239, 233, 222';

function housePoints(w, h) {
  const pts = [];
  const narrow = w < 720;
  const cx = w * (narrow ? 0.5 : 0.56);
  const cy = h * (narrow ? 1.9 : 1.75);
  const rows = narrow ? 9 : 12;
  const r0 = h * (narrow ? 1.12 : 1.02);
  const gapR = narrow ? 15 : 19;
  const seatGap = narrow ? 11 : 14;
  for (let i = 0; i < rows; i++) {
    const r = r0 + i * gapR;
    const span = Math.min(1.05, (w * 0.62) / r) + i * 0.01;
    const n = Math.round((span * 2 * r) / seatGap);
    for (let k = 0; k <= n; k++) {
      const a = -Math.PI / 2 - span + (2 * span * k) / n;
      // two aisles
      const rel = k / n;
      if (Math.abs(rel - 0.27) < 0.018 || Math.abs(rel - 0.73) < 0.018) continue;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (x < -10 || x > w + 10 || y < -10 || y > h + 10) continue;
      pts.push({ x, y, kind: 'seat', tilt: a + Math.PI / 2, row: i });
    }
  }
  // the beam: dust inside a cone from the projection booth, behind the back rows
  const ax = cx, ay = cy - r0 - rows * gapR - 10;
  const len = Math.hypot(w, h);
  for (let i = 0; i < (narrow ? 150 : 280); i++) {
    const j = Math.sin(i * 12.9898) * 43758.5453;
    const u = j - Math.floor(j);
    const j2 = Math.sin(i * 78.233) * 12345.678;
    const v = j2 - Math.floor(j2);
    const d = 30 + u * len * 0.9;
    const spread = 0.2 + d / len * 0.12;
    const ang = -Math.PI / 2 - 0.5 + (v - 0.5) * spread * 2 - 0.35;
    const x = ax + Math.cos(ang) * d * 0.9;
    const y = ay + Math.sin(ang) * d * 0.55;
    if (x < 0 || x > w || y < 0 || y > h) continue;
    pts.push({ x, y, kind: 'dust', depth: u });
  }
  return pts;
}

function gridPoints(w, h) {
  const pts = [];
  const step = 32;
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) pts.push({ x, y, kind: 'grid' });
  return pts;
}

export default function DotField({ mode = 'ambient', className = '' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const still = reducedMotion();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let dots = [];
    let w = 0, h = 0, raf = 0, t = 0, lastLit = 0;
    const mouse = { x: -9999, y: -9999, active: false };
    const radius = mode === 'house' ? 120 : 150;
    const push = mode === 'house' ? 30 : 20;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const src = mode === 'house' ? housePoints(w, h) : gridPoints(w, h);
      dots = src.map((p, i) => ({ ...p, hx: p.x, hy: p.y, vx: 0, vy: 0, ph: (i * 0.618) % (Math.PI * 2), lit: 0, on: false }));
      // a share of seats is already sold when the page opens
      const seats = dots.filter((d) => d.kind === 'seat');
      seats.forEach((d, i) => {
        const j = Math.sin(i * 3.17) * 9999;
        if (j - Math.floor(j) < 0.18) (d.on = true), (d.lit = 1);
      });
      draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        const dist = mouse.active ? Math.hypot(d.x - mouse.x, d.y - mouse.y) : 9999;
        const near = Math.max(0, 1 - dist / (radius * 1.5));
        if (d.kind === 'seat') {
          const lit = Math.max(d.lit, near * 0.9);
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(d.tilt);
          ctx.fillStyle = lit > 0.02 ? `rgba(${AMBER}, ${0.25 + lit * 0.7})` : `rgba(${INK}, ${0.13 + (d.row / 14) * 0.08})`;
          ctx.fillRect(-2.5, -2, 5, 4);
          ctx.restore();
        } else if (d.kind === 'dust') {
          const tw = 0.5 + 0.5 * Math.sin(t * 1.3 + d.ph * 3);
          ctx.fillStyle = `rgba(${INK}, ${(0.05 + tw * 0.16) * (1 - d.depth * 0.5) + near * 0.4})`;
          ctx.fillRect(d.x - 0.9, d.y - 0.9, 1.8, 1.8);
        } else {
          ctx.fillStyle = near > 0.05 ? `rgba(${AMBER}, ${0.08 + near * 0.45})` : `rgba(${INK}, 0.06)`;
          ctx.fillRect(d.x - 1, d.y - 1, 2, 2);
        }
      }
    };

    const tick = (now) => {
      t += 0.016;
      let moving = false;
      // every ~700ms someone books a seat; once the house is a third full, a row empties again
      if (mode === 'house' && now - lastLit > 700) {
        lastLit = now;
        const seats = dots.filter((d) => d.kind === 'seat');
        const free = seats.filter((d) => !d.on);
        if (seats.length - free.length > seats.length * 0.34) seats.filter((d) => d.on && Math.random() < 0.25).forEach((d) => (d.on = false));
        else if (free.length) {
          const s = free[Math.floor(Math.random() * free.length)];
          s.on = true;
          // friends sit together
          const pal = seats.find((d) => !d.on && d.row === s.row && Math.hypot(d.hx - s.hx, d.hy - s.hy) < 16);
          if (pal) pal.on = true;
        }
      }
      for (const d of dots) {
        if (d.kind === 'seat') d.lit += ((d.on ? 1 : 0) - d.lit) * 0.08;
        const amp = d.kind === 'dust' ? 2.2 : 0.5;
        const fx = d.hx + Math.sin(t * 0.6 + d.ph) * amp;
        const fy = d.hy + Math.cos(t * 0.5 + d.ph) * amp;
        if (mouse.active) {
          const dx = d.x - mouse.x, dy = d.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < radius && dist > 0.01) {
            const f = (1 - dist / radius) ** 2 * push;
            d.vx += (dx / dist) * f * 0.12;
            d.vy += (dy / dist) * f * 0.12;
          }
        }
        d.vx += (fx - d.x) * 0.06;
        d.vy += (fy - d.y) * 0.06;
        d.vx *= 0.82;
        d.vy *= 0.82;
        d.x += d.vx;
        d.y += d.vy;
        if (Math.abs(d.vx) + Math.abs(d.vy) > 0.02) moving = true;
      }
      draw();
      raf = moving || mouse.active || mode === 'house' ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (!raf && !still && !document.hidden) raf = requestAnimationFrame(tick);
    };
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.active = mouse.x > -radius && mouse.y > -radius && mouse.x < w + radius && mouse.y < h + radius;
      wake();
    };
    const onLeave = () => {
      mouse.active = false;
      wake();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    // stop drawing while the canvas is scrolled out of view
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? wake() : (cancelAnimationFrame(raf), (raf = 0))));
    io.observe(canvas);
    if (!still) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerleave', onLeave);
      wake();
    }
    const onVis = () => (document.hidden ? (cancelAnimationFrame(raf), (raf = 0)) : wake());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [mode]);

  return <canvas ref={canvasRef} className={`dotfield dotfield-${mode} ${className}`} aria-hidden="true" />;
}
