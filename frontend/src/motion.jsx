// Small, purposeful motion built on Anime.js. One easing curve everywhere
// (outQuint is close to cubic-bezier(0.22, 1, 0.36, 1)), short durations,
// and nothing moves at all for people who ask for reduced motion.
import { useEffect, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';

const EASE = 'outQuint';
export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Skip entrance and count-up animations when nobody can see them (a background tab),
// so content never waits on a paused animation frame
const skip = () => reducedMotion() || (typeof document !== 'undefined' && document.hidden);

// Tweens a number from its previous value to the new one
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), duration = 700 }) {
  const [shown, setShown] = useState(skip() ? value : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (skip()) {
      from.current = value;
      return setShown(value);
    }
    const state = { n: from.current };
    const anim = animate(state, {
      n: value,
      duration,
      ease: EASE,
      onUpdate: () => setShown(state.n),
      onComplete: () => (from.current = value),
    });
    return () => anim.pause();
  }, [value]);
  return <span className="num">{format(shown)}</span>;
}

// Fades and lifts the direct children of a container once, with a small stagger
export function useEnter(deps = []) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || skip()) return;
    const items = [...ref.current.children].slice(0, 6);
    animate(items, { opacity: [0, 1], y: [10, 0], duration: 420, delay: stagger(50), ease: EASE });
  }, deps);
  return ref;
}

// A quick press acknowledgement, used when a slot is picked
export function pop(el) {
  if (!el || skip()) return;
  animate(el, { scale: [0.92, 1], duration: 260, ease: EASE });
}

// Bars rise from the baseline
export function growBars(nodes) {
  if (!nodes.length || skip()) return;
  animate(nodes, { scaleY: [0, 1], duration: 560, delay: stagger(14), ease: EASE });
}
