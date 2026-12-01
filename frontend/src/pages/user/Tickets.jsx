import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../api.js';
import TicketStub from '../../components/TicketStub.jsx';
import { Alert, Empty, useTitle } from '../../components/ui.jsx';
import { useEnter } from '../../motion.jsx';

const CUTOFF = 2 * 3_600_000;

export default function Tickets() {
  useTitle('My tickets');
  const [list, setList] = useState(null);
  const [tab, setTab] = useState('upcoming');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);
  const now = Date.now();

  const load = () => api.get('/reservations/mine').then((r) => setList(r.data)).catch((e) => setError(errMsg(e)));
  useEffect(() => {
    load();
  }, []);

  const groups = {
    upcoming: (list || []).filter((r) => r.status === 'confirmed' && new Date(r.showtime.startsAt) > now).sort((a, b) => new Date(a.showtime.startsAt) - new Date(b.showtime.startsAt)),
    past: (list || []).filter((r) => r.status === 'confirmed' && new Date(r.showtime.startsAt) <= now),
    cancelled: (list || []).filter((r) => r.status === 'cancelled'),
  };
  const shown = groups[tab];
  const ref = useEnter([tab, list?.length]);

  const cancel = async (r) => {
    setError('');
    try {
      await api.post(`/reservations/${r._id}/cancel`);
      setConfirm(null);
      load();
    } catch (e) {
      setError(errMsg(e));
      setConfirm(null);
    }
  };

  return (
    <div className="container-app page narrow">
      <div className="page-head">
        <h1 className="page-title serif-title">My tickets</h1>
      </div>
      <div className="tabs" role="tablist">
        {[['upcoming', 'Upcoming'], ['past', 'Watched'], ['cancelled', 'Cancelled']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {l} <span className="mono muted">{groups[k].length}</span>
          </button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {list === null ? (
        <div className="skeleton ticket-skel" />
      ) : shown.length === 0 ? (
        <Empty title={tab === 'upcoming' ? 'No upcoming shows' : tab === 'past' ? 'Nothing watched yet' : 'No cancelled bookings'}>
          {tab === 'upcoming' && <Link to="/showtimes">Find a show</Link>}
        </Empty>
      ) : (
        <div className="ticket-list" ref={ref}>
          {shown.map((r) => {
            const canCancel = tab === 'upcoming' && new Date(r.showtime.startsAt).getTime() - CUTOFF > now;
            return (
              <TicketStub key={r._id} r={r}>
                {tab === 'upcoming' &&
                  (confirm === r._id ? (
                    <div className="confirm-row">
                      <button className="btn btn-danger-quiet btn-sm" onClick={() => cancel(r)}>Yes, cancel</button>
                      <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(null)}>Keep</button>
                    </div>
                  ) : canCancel ? (
                    <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(r._id)}>Cancel booking</button>
                  ) : (
                    <span className="small-meta">Too close to the show to cancel</span>
                  ))}
              </TicketStub>
            );
          })}
        </div>
      )}
    </div>
  );
}
