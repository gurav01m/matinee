import { freshShow } from '../fixtures.js';
import { Reservation, SeatHold, Showtime, Screen, Movie } from '../../models.js';

// Business logic and races: the things a clever or lucky user could exploit
export default async function logic({ call, newUser, adminToken }, t) {
  const u = await newUser('logic');

  t.group('Overbooking storm');
  // 40 people, 10 seats, everyone grabs 3 random seats at the same moment
  const hall = await freshShow({ rows: [{ label: 'A', seats: 10, type: 'standard', aisleAfter: [] }] });
  const crowd = await Promise.all(Array.from({ length: 40 }, (_, i) => newUser(`storm${i}`)));
  const tries = await Promise.all(
    crowd.map((c) => {
      const seats = new Set();
      while (seats.size < 3) seats.add(`A${1 + Math.floor(Math.random() * 10)}`);
      return call('POST', '/reservations', { token: c.token, body: { showtimeId: hall.id, seats: [...seats] } });
    })
  );
  const holds = await SeatHold.find({ showtime: hall.id }).lean();
  const confirmed = await Reservation.find({ showtime: hall.id, status: 'confirmed' }).lean();
  const sold = confirmed.flatMap((r) => r.seats.map((s) => s.code));
  t.check('no seat is held twice', new Set(holds.map((h) => h.seat)).size === holds.length);
  t.check('never more seats sold than the hall has', holds.length <= 10, holds.length);
  t.check('every confirmed booking owns exactly its seat holds', sold.length === holds.length && sold.every((s) => holds.some((h) => h.seat === s)));
  t.check('no orphan reservations left from the losers', (await Reservation.countDocuments({ showtime: hall.id })) === tries.filter((x) => x.status === 201).length);
  t.check('every request got a clean answer (201 or 409)', tries.every((x) => x.status === 201 || x.status === 409), [...new Set(tries.map((x) => x.status))].join(','));

  t.group('Price and quantity tampering');
  const s2 = await freshShow({ rows: [{ label: 'A', seats: 10, type: 'standard', aisleAfter: [] }, { label: 'B', seats: 6, type: 'recliner', aisleAfter: [] }] });
  let r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: ['B1'], total: 1, price: 1, prices: { recliner: 1 }, status: 'confirmed', user: crowd[0].id } });
  t.check('client-sent total, price and user are ignored', r.status === 201 && r.data.total === 500 && r.data.user === u.id, JSON.stringify({ total: r.data?.total }));
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: ['A1', 'a1', 'A1', ' A1'] } });
  t.check('the same seat written four ways is one seat, charged once (or refused)', r.status === 400 || (r.status === 201 && r.data.seats.length === 1 && r.data.total === 200), `${r.status} ${r.data?.total}`);
  for (const seat of ['A0', 'A11', 'A01', 'A-1', 'Z1', 'AA1', 'A1.5', '1A', 'A1A1']) {
    r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: [seat] } });
    t.check(`seat code "${seat}" is refused`, r.status === 400, r.status);
  }
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: Array.from({ length: 9 }, (_, i) => `A${i + 2}`) } });
  t.check('nine seats in one booking is refused', r.status === 400);

  t.group('Prices are locked when you book');
  const before = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: ['A5'] } });
  await call('PUT', `/admin/showtimes/${s2.id}`, { token: adminToken, body: { prices: { standard: 999, premium: 999, recliner: 999 } } });
  const after = await call('GET', `/reservations/${before.data._id}`, { token: u.token });
  t.check('a later price change does not change an existing booking', after.data.total === 200, after.data?.total);

  t.group('Double cancel race');
  const c = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: ['A7'] } });
  const cancels = await Promise.all(Array.from({ length: 6 }, () => call('POST', `/reservations/${c.data._id}/cancel`, { token: u.token })));
  t.check('six cancels at once: exactly one succeeds', cancels.filter((x) => x.status === 200).length === 1, cancels.map((x) => x.status).join(','));
  t.check('the seat is free afterwards', !(await SeatHold.exists({ showtime: s2.id, seat: 'A7' })));

  t.group('Cancel and rebook race');
  const d = await call('POST', '/reservations', { token: u.token, body: { showtimeId: s2.id, seats: ['A8'] } });
  const other = await newUser('rebook');
  const [cx, bx] = await Promise.all([
    call('POST', `/reservations/${d.data._id}/cancel`, { token: u.token }),
    call('POST', '/reservations', { token: other.token, body: { showtimeId: s2.id, seats: ['A8'] } }),
  ]);
  const holdsA8 = await SeatHold.countDocuments({ showtime: s2.id, seat: 'A8' });
  t.check('A8 ends up held at most once', holdsA8 <= 1, holdsA8);
  t.check('if the newcomer got A8, the old booking really is cancelled', bx.status !== 201 || cx.status === 200);

  t.group('Time rules');
  const soon = await freshShow({ startsInMin: 60 });
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: soon.id, seats: ['A1'] } });
  r = await call('POST', `/reservations/${r.data._id}/cancel`, { token: u.token });
  t.check('cannot cancel within 2 hours of the show', r.status === 400);
  const started = await freshShow({ startsInMin: -15 });
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: started.id, seats: ['A1'] } });
  t.check('cannot book 15 minutes after the show started', r.status === 400, r.status);
  const justStarted = await freshShow({ startsInMin: -5 });
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: justStarted.id, seats: ['A1'] } });
  t.check('latecomers can still book in the first 10 minutes', r.status === 201, r.status);

  t.group('Cancelled and archived things');
  const gone = await freshShow();
  await Showtime.updateOne({ _id: gone.id }, { cancelled: true });
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: gone.id, seats: ['A1'] } });
  t.check('a cancelled show cannot be booked', r.status === 404, r.status);
  const film = await Movie.create({ title: 'Archived One', description: 'An archived test film', genres: ['Drama'], durationMin: 100, active: false });
  const arch = await freshShow();
  await Showtime.updateOne({ _id: arch.id }, { movie: film._id });
  r = await call('POST', '/reservations', { token: u.token, body: { showtimeId: arch.id, seats: ['A1'] } });
  t.check('a show of an archived film cannot be booked', r.status === 404, r.status);
  r = await call('GET', `/showtimes/${arch.id}`);
  t.check('and it is hidden from the site', r.status === 404, r.status);

  t.group('Scheduling races');
  const screen = await Screen.create({ name: `Race hall ${Date.now()}`, rows: [{ label: 'A', seats: 5, type: 'standard', aisleAfter: [] }] });
  const movie = await Movie.findOne({ active: true });
  const at = new Date(Date.now() + 60 * 86_400_000).toISOString();
  const creates = await Promise.all(
    Array.from({ length: 6 }, () => call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: screen._id.toString(), startsAt: at, prices: { standard: 200, premium: 300, recliner: 500 } } }))
  );
  t.check('six identical shows scheduled at once: exactly one is created', creates.filter((x) => x.status === 201).length === 1, creates.map((x) => x.status).join(','));
  t.check('the screen has one show at that time', (await Showtime.countDocuments({ screen: screen._id, cancelled: false })) === 1);

  t.group('Mass assignment');
  r = await call('POST', '/admin/showtimes', {
    token: adminToken,
    body: { movieId: movie._id.toString(), screenId: screen._id.toString(), startsAt: new Date(Date.now() + 70 * 86_400_000).toISOString(), prices: { standard: 200, premium: 300, recliner: 500 }, cancelled: true, endsAt: '2000-01-01T00:00:00Z', _id: '64b000000000000000000001' },
  });
  t.check('a new show ignores cancelled, endsAt and _id from the body', r.status === 201 && r.data.cancelled === false && new Date(r.data.endsAt) > new Date() && r.data._id !== '64b000000000000000000001');
  r = await call('POST', '/admin/movies', { token: adminToken, body: { title: 'Mass', description: 'mass assignment test', genres: ['Drama'], durationMin: 100, _id: '64b000000000000000000002', createdAt: '2000-01-01' } });
  t.check('a new film ignores _id and createdAt from the body', r.status === 201 && r.data._id !== '64b000000000000000000002' && !r.data.createdAt.startsWith('2000'));
  await Movie.deleteMany({ title: { $in: ['Mass', 'Archived One'] } });
}
