import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import api, { errMsg } from '../../api.js';
import Poster from '../../components/Poster.jsx';
import { Alert, Empty, ICON, useTitle } from '../../components/ui.jsx';
import { pop } from '../../motion.jsx';
import { gsap, useGSAP } from '../../scroll.js';
import { inr, time, longDay, runtime, dayKey } from '../../format.js';

const MAX = 8;
const TYPE_LABEL = { standard: 'Standard', premium: 'Premium', recliner: 'Recliner' };

export default function Book() {
  const { showId } = useParams();
  const nav = useNavigate();
  const [show, setShow] = useState(null);
  const [siblings, setSiblings] = useState([]);
  const [missing, setMissing] = useState(false);
  const [qty, setQty] = useState(2);
  const [picked, setPicked] = useState([]);
  const [preview, setPreview] = useState([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const mapRef = useRef(null);
  const hallRef = useRef(null);
  useTitle(show ? `Seats for ${show.movie.title}` : 'Pick seats');

  const load = useCallback(
    () =>
      api
        .get(`/showtimes/${showId}`)
        .then((r) => {
          setShow(r.data);
          // a seat someone else just booked drops out of your selection
          setPicked((p) => {
            const lost = p.filter((c) => r.data.taken.includes(c));
            if (lost.length) setInfo(`${lost.join(', ')} ${lost.length > 1 ? 'were' : 'was'} just booked by someone else`);
            return p.filter((c) => !r.data.taken.includes(c));
          });
        })
        .catch(() => setMissing(true)),
    [showId]
  );
  useEffect(() => {
    setPicked([]);
    setError('');
    setInfo('');
    load();
    const id = setInterval(() => !document.hidden && load(), 15000);
    return () => clearInterval(id);
  }, [load]);

  // other shows of the same film on the same day, to switch without going back
  const showDay = show ? dayKey(show.startsAt) : '';
  useEffect(() => {
    if (!show) return;
    api
      .get(`/movies/${show.movie._id}`)
      .then((r) => setSiblings(r.data.shows.filter((s) => dayKey(s.startsAt) === showDay)))
      .catch(() => setSiblings([]));
  }, [show?.movie._id, showDay]);

  const taken = useMemo(() => new Set(show?.taken || []), [show]);
  const typeOf = useMemo(() => {
    const m = new Map();
    show?.screen.rows.forEach((r) => {
      for (let i = 1; i <= r.seats; i++) m.set(`${r.label}${i}`, r.type);
    });
    return m;
  }, [show]);
  // back rows first, the screen sits at the bottom
  const rows = useMemo(() => (show ? [...show.screen.rows].reverse() : []), [show]);
  const total = show ? picked.reduce((n, c) => n + show.prices[typeOf.get(c)], 0) : 0;

  /*
    Picking works like the box office: you say how many seats, then one tap picks that many
    seats together around the seat you tapped, staying inside the block between two aisles.
  */
  const blockFor = (row, n) => {
    const base = picked.length >= qty ? [] : picked;
    const need = qty - base.length;
    const free = (i) => !taken.has(`${row.label}${i}`) && !base.includes(`${row.label}${i}`);
    if (!free(n)) return { base, codes: [] };
    const block = [n];
    for (let i = n + 1; i <= row.seats && block.length < need; i++) {
      if (row.aisleAfter.includes(i - 1) || !free(i)) break;
      block.push(i);
    }
    for (let i = n - 1; i >= 1 && block.length < need; i--) {
      if (row.aisleAfter.includes(i) || !free(i)) break;
      block.unshift(i);
    }
    return { base, codes: block.map((i) => `${row.label}${i}`), short: block.length < need };
  };

  const pickAt = (row, n, el) => {
    setError('');
    setInfo('');
    const code = `${row.label}${n}`;
    if (taken.has(code)) return;
    if (picked.includes(code)) return setPicked(picked.filter((c) => c !== code));
    const { base, codes, short } = blockFor(row, n);
    if (short) setInfo(`Only ${codes.length} free ${codes.length > 1 ? 'seats' : 'seat'} together here. Tap another seat for the rest`);
    pop(el);
    setPicked([...base, ...codes]);
    setPreview([]);
  };

  const changeQty = (n) => {
    setQty(n);
    setInfo('');
    if (picked.length > n) setPicked(picked.slice(0, n));
  };

  // seats scale to fit the width, down to a size you can still tap
  useLayoutEffect(() => {
    if (!show || !mapRef.current) return;
    const fit = () => {
      const map = mapRef.current;
      const hall = hallRef.current;
      if (!map || !hall) return;
      let size = 30;
      map.style.setProperty('--seat', `${size}px`);
      const room = map.clientWidth - (map.clientWidth < 480 ? 24 : 48);
      while (size > 13 && hall.scrollWidth > room) {
        size -= 1;
        map.style.setProperty('--seat', `${size}px`);
      }
      map.scrollLeft = (map.scrollWidth - map.clientWidth) / 2;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(mapRef.current);
    return () => ro.disconnect();
  }, [show?._id]);

  // the hall fills in from the screen backwards, once per show
  useGSAP(
    () => {
      if (!show) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (document.hidden) return;
        gsap.fromTo('.screen-arc', { scaleX: 0.5, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 1, ease: 'expo.out' });
        gsap.fromTo('.row-group', { y: -12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: { each: 0.035, from: 'end' }, ease: 'expo.out', delay: 0.1 });
      });
      return () => mm.revert();
    },
    { scope: hallRef, revertOnUpdate: true, dependencies: [show?._id] }
  );

  const book = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/reservations', { showtimeId: show._id, seats: picked });
      nav(`/tickets/${data._id}?new=1`);
    } catch (e) {
      setError(errMsg(e));
      if (e.response?.status === 409) load();
      setBusy(false);
    }
  };

  if (missing)
    return (
      <div className="container-app page">
        <Empty title="This show is not available">
          <Link to="/showtimes">See other shows</Link>
        </Empty>
      </div>
    );
  if (!show) return <div className="container-app page"><div className="skeleton book-skel" /></div>;
  const left = show.screen.rows.reduce((n, r) => n + r.seats, 0) - taken.size;
  const label = busy
    ? 'Booking…'
    : !show.open
      ? 'Booking closed'
      : picked.length
        ? `Book ${picked.length} ${picked.length > 1 ? 'seats' : 'seat'} · ${inr(total)}`
        : `Pick ${qty} ${qty > 1 ? 'seats' : 'seat'}`;

  return (
    <div className="container-app page book">
      <div className="book-head">
        <Link to={`/films/${show.movie._id}`} className="back-link">
          <ArrowLeft {...ICON} /> Film details
        </Link>
        <div className="book-title">
          <Poster movie={show.movie} size="xs" />
          <div className="min-w-0">
            <h1 className="page-title serif-title">{show.movie.title}</h1>
            <p className="text-2 m-0">
              {longDay(show.startsAt)} · {show.screen.name} · {show.format} · {show.movie.language} · {runtime(show.movie.durationMin)}
            </p>
          </div>
        </div>
        {siblings.length > 1 && (
          <nav className="time-switch" aria-label="Other shows that day">
            {siblings.map((s) => (
              <Link key={s._id} to={`/book/${s._id}`} className={`time-pill ${s._id === show._id ? 'on' : ''}`} aria-current={s._id === show._id ? 'true' : undefined}>
                <span className="mono">{time(s.startsAt)}</span>
                <span className="tp-meta">{s.screen.name}</span>
              </Link>
            ))}
          </nav>
        )}
      </div>

      <div className="book-grid">
        <div className="surface seat-map" ref={mapRef}>
          <div className="qty">
            <span className="text-2">How many seats?</span>
            <div className="qty-row" role="radiogroup" aria-label="Number of seats">
              {Array.from({ length: MAX }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={qty === n} className={`qty-btn mono ${qty === n ? 'on' : ''}`} onClick={() => changeQty(n)}>
                  {n}
                </button>
              ))}
            </div>
            <span className="small-meta qty-left">{left} left</span>
          </div>

          <div className="hall" ref={hallRef} onMouseLeave={() => setPreview([])}>
            {rows.map((r, ri) => {
              const newCat = ri === 0 || rows[ri - 1].type !== r.type;
              const mid = (r.seats + 1) / 2;
              return (
                <div key={r.label} className="row-group">
                  {newCat && (
                    <div className="cat-head">
                      <span>{TYPE_LABEL[r.type]}</span>
                      <span className="mono">{inr(show.prices[r.type])}</span>
                    </div>
                  )}
                  <div className={`seat-row ${r.type}`}>
                    <span className="row-label mono">{r.label}</span>
                    <div className="row-seats">
                      {Array.from({ length: r.seats }, (_, i) => {
                        const n = i + 1;
                        const code = `${r.label}${n}`;
                        const isTaken = taken.has(code);
                        const on = picked.includes(code);
                        // rows bow towards the screen, and the seats at the ends turn to face it
                        const d = (n - mid) / mid;
                        return (
                          <span key={code} className="seat-slot" style={{ transform: `translateY(${(d * d * 7).toFixed(1)}px) rotate(${(d * 7).toFixed(1)}deg)` }}>
                            <button
                              type="button"
                              className={`seat ${r.type} ${isTaken ? 'taken' : ''} ${on ? 'on' : ''} ${preview.includes(code) && !on ? 'peek' : ''}`}
                              disabled={isTaken || !show.open}
                              aria-pressed={on}
                              data-tip={`${code} · ${inr(show.prices[r.type])}`}
                              aria-label={`Seat ${code}, ${TYPE_LABEL[r.type]}, ${inr(show.prices[r.type])}${isTaken ? ', booked' : ''}`}
                              onMouseEnter={() => !isTaken && setPreview(blockFor(r, n).codes)}
                              onClick={(e) => pickAt(r, n, e.currentTarget)}
                            >
                              <span className="mono">{n}</span>
                            </button>
                            {r.aisleAfter.includes(n) && <span className="aisle" aria-hidden="true" />}
                          </span>
                        );
                      })}
                    </div>
                    <span className="row-label mono">{r.label}</span>
                  </div>
                </div>
              );
            })}
            <div className="screen-arc" aria-hidden="true">
              <span>Screen this way</span>
            </div>
          </div>
          <div className="legend">
            <span><i className="seat sample" /> Available</span>
            <span><i className="seat taken sample" /> Booked</span>
            <span><i className="seat on sample" /> Your seats</span>
          </div>
        </div>

        <aside className="book-side">
          <div className="stub">
            <div>
              <div className="stub-title">{show.movie.title}</div>
              <div className="small-meta">
                {show.screen.name} · <span className="mono">{time(show.startsAt)}</span> · {show.format}
              </div>
            </div>
            <div className="perf" aria-hidden="true" />
            {picked.length === 0 ? (
              <p className="text-2 m-0 stub-hint">{show.open ? `Tap any free seat and ${qty > 1 ? `${qty} seats next to each other` : 'it'} will be picked` : 'Booking for this show has closed'}</p>
            ) : (
              <ul className="stub-lines">
                {picked.map((c) => (
                  <li key={c}>
                    <span className="seat-code mono">{c}</span>
                    <span className="muted">{TYPE_LABEL[typeOf.get(c)]}</span>
                    <span className="mono">{inr(show.prices[typeOf.get(c)])}</span>
                    <button className="icon-btn" aria-label={`Remove ${c}`} onClick={() => setPicked(picked.filter((x) => x !== c))}>
                      <X size={14} strokeWidth={1.5} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="stub-total">
              <span>Total</span>
              <span className="mono">{inr(total)}</span>
            </div>
            <Alert kind="info">{info}</Alert>
            <Alert>{error}</Alert>
            <button className="btn btn-accent btn-lg w-100" disabled={!picked.length || busy || !show.open} onClick={book}>
              {label}
            </button>
            {picked.length > 0 && picked.length < qty && <p className="small-meta m-0 text-center">{qty - picked.length} more to pick, or book these</p>}
            <p className="small-meta m-0 text-center">Pay at the box office. Free cancellation up to 2 hours before</p>
          </div>
        </aside>
      </div>

      {/* phones: the total and the button stay under your thumb */}
      <div className="book-bar">
        <div className="min-w-0">
          <div className="mono text-truncate">{picked.length ? picked.join(' ') : `${qty} ${qty > 1 ? 'seats' : 'seat'}`}</div>
          <div className="small-meta">{picked.length ? inr(total) : 'Tap a seat to start'}</div>
        </div>
        <button className="btn btn-accent" disabled={!picked.length || busy || !show.open} onClick={book}>
          {busy ? 'Booking…' : 'Book'}
        </button>
      </div>
    </div>
  );
}
