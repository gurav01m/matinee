// GSAP + ScrollTrigger setup, with Lenis smooth scrolling on the public site.
// Everything here turns itself off for people who ask for reduced motion.
import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, Draggable, InertiaPlugin, useGSAP);
gsap.defaults({ ease: 'power3.out' });

export { gsap, ScrollTrigger, Draggable, useGSAP };

export const motionOK = () =>
  typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Smooth, weighted scrolling. Used only on public pages, never in the admin screens.
export function useSmoothScroll(enabled = true) {
  useEffect(() => {
    if (!enabled || !motionOK()) return;
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    const raf = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    window.__lenis = lenis;
    return () => {
      gsap.ticker.remove(raf);
      lenis.destroy();
      window.__lenis = null;
    };
  }, [enabled]);
}

// Re-measure triggers after content changes height
export function useRefreshOn(deps) {
  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, deps);
}
