import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import api from '../api.js';
import { ICON, Fill, useTitle } from '../components/ui.jsx';
import DotField from '../components/DotField.jsx';
import Bubbles from '../components/Bubbles.jsx';
import Poster from '../components/Poster.jsx';
import { CountUp } from '../motion.jsx';
import { gsap, ScrollTrigger, Draggable, useGSAP, useRefreshOn } from '../scroll.js';
import { useAuth } from '../auth.jsx';
import { time, dayLabel, runtime, inr } from '../format.js';

const HEADLINE = 'Good seats for tonight’s films';
const STEPS = [
  ['01', 'Pick a show', 'Every film and every screen for the next week, with how full each show already is'],
  ['02', 'Choose your seats', 'The real seat map of the hall. Taken seats are greyed out, so nobody ends up with the same seat'],
  ['03', 'Walk in with your stub', 'Your ticket lives in your account. Plans change? Cancel up to two hours before the show'],
];
// a small hall for the curtain scene, 7 rows of 12 with an aisle
const DEMO_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const DEMO_TAKEN = new Set(['A3', 'A4', 'B7', 'B8', 'B9', 'C2', 'D10', 'D11', 'E5', 'F1', 'F2', 'G6', 'G7', 'G8', 'C11']);
const DEMO_PICK = ['E7', 'E8', 'E9'];

// Coverflow: cards turn away from the viewer as they leave the middle of the screen
function coverflow(cards, frame) {
  const fr = frame.getBoundingClientRect();
  const mid = fr.left + fr.width / 2;
  for (const c of cards) {
    const r = c.getBoundingClientRect();
    const d = gsap.utils.clamp(-1.6, 1.6, (r.left + r.width / 2 - mid) / (fr.width / 2));
    const a = Math.abs(d);
    gsap.set(c.firstElementChild, {
      rotateY: -d * 32,
      scale: 1 - Math.min(a, 1) * 0.16,
      z: -a * 140,
      opacity: 1 - Math.min(a, 1.4) * 0.38,
      transformPerspective: 1100,
    });
  }
}

export default function Home() {
  useTitle();
  const nav = useNavigate();
  const { user } = useAuth();
  const root = useRef(null);
  const [movies, setMovies] = useState([]);
  const [days, setDays] = useState([]);
  const [next, setNext] = useState([]);
  const [genres, setGenres] = useState([]);
  const [seenFigures, setSeenFigures] = useState(false);

  useEffect(() => {
    api.get('/movies').then((r) => setMovies(r.data)).catch(() => {});
    api.get('/genres').then((r) => setGenres(r.data)).catch(() => {});
    api
      .get('/days')
      .then(async (r) => {
        setDays(r.data.days);
        const first = r.data.days[0]?.day;
        if (!first) return;
        const s = await api.get('/schedule', { params: { date: first } });
        const flat = s.data.movies.flatMap((g) => g.shows.map((sh) => ({ ...sh, movie: g.movie })));
        setNext(flat.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)).slice(0, 6));
      })
      .catch(() => {});
  }, []);
  useRefreshOn([movies.length, next.length]);

  const showing = movies.filter((m) => m.shows > 0);
  const fan = showing.slice(0, 4);
  const weekShows = days.reduce((n, d) => n + d.shows, 0);
  const cheapest = Math.min(...showing.map((m) => m.from || Infinity));

  const bubbles = useMemo(() => {
    const counts = new Map(genres.map((g) => [g, movies.filter((m) => m.genres.includes(g)).length]));
    return genres
      .filter((g) => counts.get(g) > 0)
      .map((g, i) => ({ key: g, content: g, size: 84 + counts.get(g) * 12, tone: i === 0 ? 'accent' : i % 3 === 0 ? 'light' : 'ink', genre: g }))
      .concat(['A3', 'F12', 'K7', 'L4', 'C9'].map((s) => ({ key: s, content: <span className="mono">{s}</span>, size: 60, tone: 'seat' })));
  }, [genres, movies]);

  /* ---------- scenes that only depend on the page structure ---------- */
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ ok: '(prefers-reduced-motion: no-preference)', desktop: '(min-width: 992px)' }, (ctx) => {
        const { ok, desktop } = ctx.conditions;
        if (!ok) return setSeenFigures(true);
        const quiet = document.hidden;

        gsap.to('.scroll-progress', {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
        });

        // headline rises in word by word, then the hero comes apart as you scroll
        if (!quiet) {
          gsap.fromTo('.hero-word', { yPercent: 115, y: 0, rotate: 5 }, { yPercent: 0, y: 0, rotate: 0, duration: 1.2, stagger: 0.07, ease: 'expo.out', delay: 0.1 });
          gsap.fromTo('.hero-rest', { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 1, stagger: 0.1, delay: 0.5, ease: 'expo.out' });
        }
        const hero = gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', end: desktop ? '+=65%' : 'bottom top', scrub: 0.6, pin: desktop } });
        hero
          // explicit start values, so this never captures the words halfway through their entrance
          .fromTo('.hero-word', { yPercent: 0, y: 0, rotate: 0, opacity: 1 }, { yPercent: (i) => -120 - (i % 3) * 50, opacity: 0, stagger: 0.025, immediateRender: false, overwrite: false }, 0)
          .fromTo('.hero-rest', { y: 0, opacity: 1 }, { y: -70, opacity: 0, stagger: 0.03, immediateRender: false, overwrite: false }, 0)
          .to('.hero-field', { scale: 1.35, yPercent: 8, opacity: 0.25, ease: 'none' }, 0)
          .fromTo('.fan', { yPercent: 0, rotate: 0, scale: 1, opacity: 1 }, { yPercent: -30, rotate: 8, scale: 0.9, opacity: 0, immediateRender: false }, 0)
          .to('.house-lights', { opacity: 1, ease: 'none' }, 0);

        // figures slide in from both sides and start counting
        gsap.fromTo('.figures > div', { x: (i) => (i % 2 ? 140 : -140), opacity: 0 }, {
          x: 0,
          opacity: 1,
          stagger: 0.08,
          scrollTrigger: { trigger: '.figures', start: 'top 88%', end: 'top 50%', scrub: 0.8, onEnter: () => setSeenFigures(true) },
        });

        // title marquee runs with the scroll and leans with its speed
        const skew = gsap.quickTo('.marquee-row', 'skewX', { duration: 0.4, ease: 'power3' });
        gsap.fromTo('.marquee-a', { xPercent: 0 }, { xPercent: -40, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: 0.4, onUpdate: (s) => skew(gsap.utils.clamp(-12, 12, s.getVelocity() / -250)) } });
        gsap.fromTo('.marquee-b', { xPercent: -40 }, { xPercent: 0, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: 0.4 } });

        gsap.utils.toArray('.reveal-head').forEach((el) =>
          gsap.fromTo(el, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } })
        );

        // curtain scene: the curtains part, three seats get picked, then the stub slides up
        const seats = gsap.utils.toArray('.demo-seat.pick');
        const scene = gsap.timeline({
          scrollTrigger: { trigger: '.curtain-pin', start: 'top top', end: desktop ? '+=220%' : '+=170%', scrub: 0.7, pin: true },
          defaults: { ease: 'none' },
        });
        scene
          .to('.curtain-l', { xPercent: -102, duration: 1, ease: 'power2.inOut' }, 0)
          .to('.curtain-r', { xPercent: 102, duration: 1, ease: 'power2.inOut' }, 0)
          .fromTo('.demo-seat', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, stagger: { each: 0.004, from: 'center' } }, 0.3)
          .to('.step-line.s1', { opacity: 1, y: 0, duration: 0.3 }, 0.6)
          .to('.step-line.s1', { opacity: 0.28, duration: 0.2 }, 1.4)
          .to('.step-line.s2', { opacity: 1, y: 0, duration: 0.3 }, 1.4)
          .to(seats, { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', scale: 1.25, duration: 0.25, stagger: 0.18 }, 1.5)
          .to(seats, { scale: 1, duration: 0.2, stagger: 0.18 }, 1.7)
          .to('.step-line.s2', { opacity: 0.28, duration: 0.2 }, 2.3)
          .to('.step-line.s3', { opacity: 1, y: 0, duration: 0.3 }, 2.3)
          .fromTo('.demo-stub', { yPercent: 120, rotate: -6 }, { yPercent: 0, rotate: -2, duration: 0.7, ease: 'power3.out' }, 2.35)
          .to({}, { duration: 0.4 });

        // the closing ticket tears open from a narrow strip
        gsap
          .timeline({ scrollTrigger: { trigger: '.stub-cta', start: 'top 85%', toggleActions: 'play none none reverse' } })
          .fromTo('.stub-cta', { clipPath: 'inset(16% 24% 16% 24% round 20px)' }, { clipPath: 'inset(0% 0% 0% 0% round 20px)', duration: 1.1, ease: 'expo.inOut' })
          .fromTo('.stub-cta .stub-main > *', { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.8, ease: 'expo.out' }, 0.45)
          .fromTo('.stub-cta .stub-tear', { xPercent: 40, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out' }, 0.55);
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  /* ---------- scenes for content that arrives from the API ---------- */
  useGSAP(
    () => {
      if (!showing.length) return;
      const mm = gsap.matchMedia();
      const frame = root.current.querySelector('.rail-frame');
      const track = root.current.querySelector('.rail-track');
      if (!frame || !track) return;
      const cards = gsap.utils.toArray('.rail-card', root.current);

      mm.add('(prefers-reduced-motion: no-preference) and (min-width: 992px)', () => {
        // pinned rail: vertical scroll drives the films sideways past a coverflow
        const distance = () => track.scrollWidth - frame.clientWidth;
        gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: '.rail-pin',
            start: 'top top',
            end: () => `+=${distance() + 300}`,
            scrub: 0.8,
            pin: true,
            invalidateOnRefresh: true,
            onUpdate: () => coverflow(cards, frame),
            onRefresh: () => coverflow(cards, frame),
          },
        });
        coverflow(cards, frame);
      });

      mm.add('(prefers-reduced-motion: no-preference) and (max-width: 991.98px)', () => {
        // on phones and tablets the rail is a slider you throw with your thumb
        const d = Draggable.create(track, {
          type: 'x',
          inertia: true,
          edgeResistance: 0.85,
          bounds: { minX: Math.min(0, frame.clientWidth - track.scrollWidth), maxX: 0 },
          snap: (x) => {
            const step = cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
            return gsap.utils.clamp(frame.clientWidth - track.scrollWidth, 0, Math.round(x / step) * step);
          },
          onDrag: () => coverflow(cards, frame),
          onThrowUpdate: () => coverflow(cards, frame),
          allowNativeTouchScrolling: true,
        })[0];
        coverflow(cards, frame);
        return () => d.kill();
      });

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (document.hidden) return;
        // poster fan in the hero: the front poster slides off and goes to the back every few seconds
        const fanCards = gsap.utils.toArray('.fan-card', root.current);
        const place = (order, animate) =>
          order.forEach((el, i) => {
            const v = { x: i * 26, y: i * -14, rotate: -4 + i * 6, scale: 1 - i * 0.06, zIndex: 10 - i, autoAlpha: i > 2 ? 0 : 1 };
            animate ? gsap.to(el, { ...v, duration: 0.9, ease: 'expo.out' }) : gsap.set(el, v);
          });
        let order = [...fanCards];
        place(order, false);
        gsap.fromTo(fanCards, { yPercent: 40, autoAlpha: 0 }, { yPercent: 0, autoAlpha: (i) => (i > 2 ? 0 : 1), duration: 1.3, stagger: 0.12, ease: 'expo.out', delay: 0.35 });
        const id = setInterval(() => {
          if (document.hidden) return;
          const front = order[0];
          gsap.to(front, {
            x: -260, rotate: -22, autoAlpha: 0, duration: 0.55, ease: 'power2.in',
            onComplete: () => {
              order = [...order.slice(1), front];
              gsap.set(front, { zIndex: 0 });
              place(order, true);
            },
          });
        }, 3600);

        const rows = gsap.utils.toArray('.next-row', root.current);
        gsap.set(rows, { y: 40, opacity: 0 });
        ScrollTrigger.batch(rows, { start: 'top 92%', onEnter: (b) => gsap.to(b, { y: 0, opacity: 1, stagger: 0.07, duration: 0.8, ease: 'expo.out', overwrite: true }) });
        return () => clearInterval(id);
      });
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      return () => mm.revert();
    },
    { scope: root, revertOnUpdate: true, dependencies: [showing.length, next.length] }
  );

  return (
    <div ref={root} className="home">
      <div className="scroll-progress" aria-hidden="true" />

      {/* ---------- hero ---------- */}
      <div>
      <section className="hero">
        <DotField mode="house" className="hero-field" />
        <div className="house-lights" aria-hidden="true" />
        <div className="container-app hero-inner">
          <div className="hero-copy">
            <h1 className="display" aria-label={HEADLINE}>
              {HEADLINE.split(' ').map((w, i) => (
                <span className="word-mask" key={i} aria-hidden="true">
                  <span className="hero-word">{w}</span>
                </span>
              ))}
            </h1>
            <p className="lede hero-rest">
              {showing.length || 'A dozen'} films on three screens this week. Pick a show, choose your seats on the real seat map and walk in with the
              ticket on your phone
            </p>
            <div className="hero-actions hero-rest">
              <Link to="/showtimes" className="btn btn-accent btn-lg">See showtimes</Link>
              <Link to="/films" className="link-arrow">
                Browse films <ArrowRight {...ICON} />
              </Link>
            </div>
          </div>
          <div className="fan" aria-hidden="true">
            {fan.map((m) => (
              <Link key={m._id} to={`/films/${m._id}`} className="fan-card" tabIndex={-1}>
                <Poster movie={m} size="lg" />
              </Link>
            ))}
          </div>
        </div>
        <div className="scroll-hint hero-rest" aria-hidden="true">Scroll</div>
      </section>
      </div>

      {/* ---------- figures ---------- */}
      <section className="container-app band">
        <div className="figures">
          <div>
            <div className="fig"><CountUp value={seenFigures ? showing.length : 0} /></div>
            <div className="cap">films showing this week</div>
          </div>
          <div>
            <div className="fig"><CountUp value={seenFigures ? weekShows : 0} /></div>
            <div className="cap">shows you can still book</div>
          </div>
          <div>
            <div className="fig"><CountUp value={seenFigures ? 3 : 0} /></div>
            <div className="cap">screens, from a 182 seat hall to a 68 seat studio</div>
          </div>
          <div>
            <div className="fig">₹<CountUp value={seenFigures && Number.isFinite(cheapest) ? cheapest : 0} /></div>
            <div className="cap">cheapest seat right now</div>
          </div>
        </div>
      </section>

      {/* ---------- now showing rail ---------- */}
      <div>
      {showing.length > 0 && (
        <section className="rail-pin">
          <div className="container-app rail-head reveal-head">
            <h2 className="display-sm">Now showing</h2>
            <Link to="/films" className="link-arrow">
              All {showing.length} films <ArrowRight {...ICON} />
            </Link>
          </div>
          <div className="rail-frame">
            <div className="rail-track">
              {showing.map((m) => (
                <div className="rail-card" key={m._id}>
                  <Link to={`/films/${m._id}`} className="rail-link" draggable="false">
                    <Poster movie={m} size="lg" />
                    <div className="rail-meta">
                      <div className="rail-title">{m.title}</div>
                      <div className="small-meta">
                        {m.genres.join(', ')} · {runtime(m.durationMin)}
                      </div>
                      {m.next && <div className="small-meta mono">Next {dayLabel(m.next)}, {time(m.next)}</div>}
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      </div>

      {/* ---------- title marquee ---------- */}
      <section className="marquee" aria-hidden="true">
          <div className="marquee-row marquee-a serif">
            {[...movies, ...movies].map((m, i) => (
              <span key={i}>{m.title}<i className="dot" /></span>
            ))}
          </div>
          <div className="marquee-row marquee-b mono">
            {['10:30', '13:45', '17:00', '20:15', '23:00', 'F12', 'K7', 'L4', '10:30', '13:45', '17:00', '20:15', '23:00', 'F12', 'K7', 'L4'].map((w, i) => (
              <span key={i}>{w}<i className="dot" /></span>
            ))}
          </div>
        </section>

      {/* ---------- curtain scene ---------- */}
      <div>
      <section className="curtain-pin">
        <div className="container-app curtain-frame">
          <div className="curtain-copy">
            <h2 className="display-sm reveal-head">From the poster to your seat</h2>
            <ol className="steps">
              {STEPS.map(([n, t, d], i) => (
                <li key={n} className={`step-line s${i + 1}`}>
                  <span className="mono step-n">{n}</span>
                  <div>
                    <h3>{t}</h3>
                    <p>{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="stage">
            <div className="stage-screen" aria-hidden="true" />
            <div className="demo-hall" aria-hidden="true">
              {DEMO_ROWS.map((r) => (
                <div className="demo-row" key={r}>
                  <span className="mono">{r}</span>
                  {Array.from({ length: 12 }, (_, i) => {
                    const c = `${r}${i + 1}`;
                    return <i key={c} className={`demo-seat ${DEMO_TAKEN.has(c) ? 'taken' : ''} ${DEMO_PICK.includes(c) ? 'pick' : ''} ${i === 5 ? 'aisle' : ''}`} />;
                  })}
                </div>
              ))}
            </div>
            <div className="demo-stub" aria-hidden="true">
              <div>
                <div className="small-meta">Screen 2 · Sat, 20:15</div>
                <div className="serif demo-stub-title">{showing[0]?.title || 'The Last Local'}</div>
              </div>
              <div className="demo-stub-seats mono">E7 E8 E9</div>
            </div>
            <div className="curtain curtain-l" aria-hidden="true" />
            <div className="curtain curtain-r" aria-hidden="true" />
          </div>
        </div>
      </section>
      </div>

      {/* ---------- genres ---------- */}
      {bubbles.length > 0 && (
        <section className="container-app band">
          <div className="band-head reveal-head">
            <h2 className="display-sm">What are you in the mood for</h2>
            <p className="text-2">Push them around. Click a genre to see what is playing</p>
          </div>
          <div className="surface bubbles-wrap">
            <Bubbles items={bubbles} height={360} onPick={(it) => it.genre && nav(`/films?genre=${encodeURIComponent(it.genre)}`)} />
          </div>
        </section>
      )}

      {/* ---------- next shows ---------- */}
      {next.length > 0 && (
        <section className="container-app band">
          <div className="band-head row-head reveal-head">
            <h2 className="display-sm">Next up, {dayLabel(next[0].startsAt)}</h2>
            <Link to="/showtimes" className="link-arrow">
              Full schedule <ArrowRight {...ICON} />
            </Link>
          </div>
          <div className="next-list">
            {next.map((s) => (
              <Link key={s._id} to={`/book/${s._id}`} className="next-row">
                <span className="next-time mono">{time(s.startsAt)}</span>
                <span className="next-title">
                  {s.movie.title}
                  <span className="small-meta d-block">
                    {s.screen.name} · {s.format} · {runtime(s.movie.durationMin)} · from {inr(s.prices.standard)}
                  </span>
                </span>
                <Fill booked={s.booked} capacity={s.capacity} />
                <ArrowRight {...ICON} className="muted next-go" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ---------- closing ticket ---------- */}
      <section className="container-app band">
        <div className="stub-cta">
          <div className="stub-main">
            <div className="small-meta mono">Admit one · or up to eight</div>
            <h2 className="serif">Your seats are waiting</h2>
            <p>Book in under a minute. Cancel free up to two hours before the show</p>
            <Link to={user ? '/showtimes' : '/register'} className="btn btn-dark btn-lg">
              {user ? 'Pick a show' : 'Create an account'}
            </Link>
          </div>
          <div className="stub-tear" aria-hidden="true">
            <span className="mono">Row</span>
            <strong className="mono">F</strong>
            <span className="mono">Seat</span>
            <strong className="mono">12</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
