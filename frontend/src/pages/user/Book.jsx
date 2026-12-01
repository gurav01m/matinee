import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import api, { errMsg } from '../../api.js';
import Poster from '../../components/Poster.jsx';
import { Alert, Empty, ICON, useTitle } from '../../components/ui.jsx';
import { pop } from '../../motion.jsx';
import { gsap, useGSAP } from '../../scroll.js';
import { inr, time, longDay, runtime } from '../../format.js';

const MAX = 8;
const TYPE_LABEL = { standard: 'Standard', premium: 'Premium', recliner: 'Recliner' };

export default function Book() {
  const { showId } = useParams();
  const nav = useNavigate();
  const [show, setShow] = useState(null);
  const [missing, setMissing] = useState(false);
  const [picked, setPicked] = useState([]);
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
    load();
    const id = setInterval(() => !document.hidden && load(), 15000);
    return () => clearInterval(id);
  }, [load]);

  const taken = useMemo(() => new Set(show?.taken || []), [show]);
  const typeOf = useMemo(() => {
    const m = new Map();
    show?.screen.rows.forEach((r) => {
      for (let i = 1; i <= r.seats; i++) m.set(`${r.label}${i}`, r.type);
    });
    return m;
  }, [show]);
  const total = picked.reduce((n, c) => n + show.prices[typeOf.get(c)], 0);
  const types = useMemo(() => [...new Set(show?.screen.rows.map((r) => r.type) || [])], [show]);

  // seats scale to fit the width, down to a size you can still tap
  useLayoutEffect(() => {
    if (!show || !mapRef.current) return;
    // start big and step down until the widest row fits without a scrollbar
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
      // if it still does not fit, start from the middle of the hall
      map.scrollLeft = (map.scrollWidth - map.clientWidth) / 2;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(mapRef.current);
    return () => ro.disconnect();
  }, [show?._id]);

  // the hall fills in from the screen backwards, once
  useGSAP(
    () => {
      if (!show) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (document.hidden) return;
        gsap.fromTo('.screen-arc', { scaleX: 0.6, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 1, ease: 'expo.out' });
        gsap.fromTo('.seat-row', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.04, ease: 'expo.out', delay: 0.1 });
      });
      return () => mm.revert();
    },
    { scope: hallRef, revertOnUpdate: true, dependencies: [show?._id] }
  );

  const toggle = (code, el) => {
    setError('');
    setInfo('');
    if (taken.has(code)) return;
    if (picked.includes(code)) return setPicked(picked.filter((c) => c !== code));
    if (picked.length >= MAX) return setInfo(`You can book up to ${MAX} seats at a time`);
    pop(el);
    setPicked([...picked, code]);
  };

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

  return (
    <div className="container-app page book">
      <div className="book-head">
        <Link to={`/films/${show.movie._id}`} className="back-link">
          <ArrowLeft {...ICON} /> {show.movie.title}
        </Link>
        <h1 className="page-title">
          {longDay(show.startsAt)}, <span className="mono">{time(show.startsAt)}</span>
        </h1>
        <p className="text-2 m-0">
          {show.screen.name} · {show.format} · {runtime(show.movie.durationMin)} · {left} seats left
        </p>
      </div>

      <div className="book-grid">
        <div className="surface seat-map" ref={mapRef}>
          <div className="hall" ref={hallRef}>
            <div className="screen-arc" aria-hidden="true">
              <span>Screen this way</span>
            </div>
            {show.screen.rows.map((r, ri) => (
              <div key={r.label} className={`seat-row ${r.type} ${ri > 0 && show.screen.rows[ri - 1].type !== r.type ? 'gap-above' : ''}`}>
                <span className="row-label mono">{r.label}</span>
                <div className="row-seats">
                  {Array.from({ length: r.seats }, (_, i) => {
                    const code = `${r.label}${i + 1}`;
                    const isTaken = taken.has(code);
                    const on = picked.includes(code);
                    return (
                      <span key={code} className="seat-slot">
                        <button
                          type="button"
                          className={`seat ${r.type} ${isTaken ? 'taken' : ''} ${on ? 'on' : ''}`}
                          disabled={isTaken || !show.open}
                          aria-pressed={on}
                          aria-label={`Seat ${code}, ${TYPE_LABEL[r.type]}, ${inr(show.prices[r.type])}${isTaken ? ', booked' : ''}`}
                          onClick={(e) => toggle(code, e.currentTarget)}
                        >
                          {on && <span className="mono">{i + 1}</span>}
                        </button>
                        {r.aisleAfter.includes(i + 1) && <span className="aisle" aria-hidden="true" />}
                      </span>
                    );
                  })}
                </div>
                <span className="row-label mono">{r.label}</span>
              </div>
            ))}
          </div>
          <div className="legend">
            {types.map((t) => (
              <span key={t}>
                <i className={`seat ${t} sample`} /> {TYPE_LABEL[t]} <span className="mono muted">{inr(show.prices[t])}</span>
              </span>
            ))}
            <span>
              <i className="seat taken sample" /> Booked
            </span>
            <span>
              <i className="seat on sample" /> Your pick
            </span>
          </div>
        </div>

        <aside className="book-side">
          <div className="stub">
            <div className="stub-top">
              <Poster movie={show.movie} size="xs" />
              <div>
                <div className="stub-title">{show.movie.title}</div>
                <div className="small-meta">
                  {show.screen.name} · <span className="mono">{time(show.startsAt)}</span>
                </div>
              </div>
            </div>
            <div className="perf" aria-hidden="true" />
            {picked.length === 0 ? (
              <p className="text-2 m-0 stub-hint">{show.open ? 'Tap seats on the map. Up to 8 at a time' : 'Booking for this show has closed'}</p>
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
              <span className="mono">{inr(picked.length ? total : 0)}</span>
            </div>
            <Alert kind="info">{info}</Alert>
            <Alert>{error}</Alert>
            <button className="btn btn-accent btn-lg w-100" disabled={!picked.length || busy || !show.open} onClick={book}>
              {busy ? 'Booking…' : picked.length ? `Book ${picked.length} ${picked.length > 1 ? 'seats' : 'seat'}` : 'Pick your seats'}
            </button>
            <p className="small-meta m-0 text-center">Free cancellation up to 2 hours before the show</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
