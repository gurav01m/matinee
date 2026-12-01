import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../../api.js';
import TicketStub from '../../components/TicketStub.jsx';
import { Empty, ICON, useTitle } from '../../components/ui.jsx';
import { gsap, useGSAP } from '../../scroll.js';
import { longDay, time, inr } from '../../format.js';

export default function TicketView() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const fresh = params.get('new') === '1';
  const [r, setR] = useState(null);
  const [missing, setMissing] = useState(false);
  const root = useRef(null);
  useTitle('Your ticket');

  useEffect(() => {
    api.get(`/reservations/${id}`).then((x) => setR(x.data)).catch(() => setMissing(true));
  }, [id]);

  // a new ticket prints out of the slot, then the stub swings on its perforation
  useGSAP(
    () => {
      if (!r || !fresh) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (document.hidden) return;
        gsap
          .timeline()
          .fromTo('.print-slot .ticket', { yPercent: -105 }, { yPercent: 0, duration: 1.4, ease: 'steps(14)' })
          .fromTo('.ticket-tear', { rotate: 4, transformOrigin: 'left top' }, { rotate: 0, duration: 1.2, ease: 'elastic.out(1, 0.4)' }, '-=0.1')
          .fromTo('.tv-rest', { y: 20, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.7, ease: 'expo.out' }, '-=1');
      });
      return () => mm.revert();
    },
    { scope: root, revertOnUpdate: true, dependencies: [r?._id] }
  );

  if (missing)
    return (
      <div className="container-app page">
        <Empty title="Ticket not found">
          <Link to="/tickets">Back to my tickets</Link>
        </Empty>
      </div>
    );
  if (!r) return <div className="container-app page narrow"><div className="skeleton ticket-skel" /></div>;
  const s = r.showtime;

  return (
    <div className="container-app page narrow" ref={root}>
      <Link to="/tickets" className="back-link tv-rest">
        <ArrowLeft {...ICON} /> My tickets
      </Link>
      <h1 className="page-title serif-title tv-rest">{fresh ? 'You are booked' : r.status === 'cancelled' ? 'Cancelled booking' : 'Your ticket'}</h1>
      <p className="text-2 tv-rest">
        {longDay(s.startsAt)} at <span className="mono">{time(s.startsAt)}</span>, {s.screen.name}. Show this code at the door
      </p>
      <div className={fresh ? 'print-slot' : ''}>
        <TicketStub r={r} link={false} />
      </div>
      <div className="surface tv-lines tv-rest">
        {r.seats.map((x) => (
          <div key={x.code} className="kv">
            <span className="mono">{x.code}</span>
            <span className="muted">{x.type[0].toUpperCase() + x.type.slice(1)}</span>
            <span className="mono">{inr(x.price)}</span>
          </div>
        ))}
        <div className="kv total">
          <span>Pay at the box office</span>
          <span className="mono">{inr(r.total)}</span>
        </div>
      </div>
      <div className="d-flex gap-3 mt-4 tv-rest">
        <Link to="/tickets" className="btn btn-quiet">All my tickets</Link>
        <Link to="/showtimes" className="link-arrow">Book another show</Link>
      </div>
    </div>
  );
}
