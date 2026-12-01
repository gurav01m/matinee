import jwt from 'jsonwebtoken';
import { Showtime, Movie, Screen, User } from '../../models.js';

// Every feature end to end: sign up, browse, book, cancel, admin films, showtimes, reports, roles
export default async function functional({ call, adminToken: _admin, mongoose }, t) {
  const register = async (name, email) => (await call('POST', '/auth/register', { body: { name, email, password: 'secret123' } })).data.token;
  /* ---------------------------------------------------------------- */
  t.group('Auth');
  let r = await call('GET', '/health');
  t.check('health answers', r.status === 200 && r.data.ok);

  r = await call('POST', '/auth/register', { body: { name: 'Test Viewer', email: 'viewer@test.in', password: 'secret123', role: 'admin' } });
  t.check('sign up works', r.status === 201 && r.data.token);
  t.check('sign up ignores a role in the body', r.data.user?.role === 'user');
  t.check('password is never returned', r.data.user && !('password' in r.data.user));
  const userToken = r.data.token;
  const userId = r.data.user._id;

  r = await call('POST', '/auth/register', { body: { name: 'Again', email: 'VIEWER@test.in', password: 'secret123' } });
  t.check('duplicate email (any case) is refused', r.status === 409);
  r = await call('POST', '/auth/register', { body: { name: 'Shorty', email: 'short@test.in', password: '123' } });
  t.check('short password is refused', r.status === 400);
  r = await call('POST', '/auth/register', { body: { name: 'X', email: 'not-an-email', password: 'secret123' } });
  t.check('bad email is refused', r.status === 400);

  r = await call('POST', '/auth/login', { body: { email: 'viewer@test.in', password: 'wrong-pass' } });
  t.check('wrong password gets 401', r.status === 401);
  r = await call('POST', '/auth/login', { body: { email: 'admin@matinee.in', password: 'admin12345' } });
  t.check('admin can log in', r.status === 200 && r.data.user.role === 'admin');
  const adminToken = r.data.token;
  r = await call('POST', '/auth/login', { body: { email: 'riya@example.com', password: 'demo12345' } });
  t.check('demo moviegoer can log in', r.status === 200);
  const riyaToken = r.data.token;

  r = await call('GET', '/auth/me', { token: userToken });
  t.check('/me returns the signed-in user', r.status === 200 && r.data.email === 'viewer@test.in');
  r = await call('PUT', '/auth/me', { token: userToken, body: { name: 'Test Viewer Two', role: 'admin' } });
  t.check('profile update cannot change role', r.status === 200 && r.data.role === 'user' && r.data.name === 'Test Viewer Two');
  r = await call('PUT', '/auth/password', { token: userToken, body: { current: 'nope-nope', next: 'secret456' } });
  t.check('password change needs the current password', r.status === 400);

  /* ---------------------------------------------------------------- */
  t.group('Browsing films and showtimes');
  r = await call('GET', '/movies');
  t.check('lists active films', r.status === 200 && r.data.length === 15);
  t.check('each film has title, description, poster and genres', r.data.every((m) => m.title && m.description && m.posterUrl.startsWith('https://') && m.genres.length));
  r = await call('GET', '/movies?genre=Horror');
  t.check('genre filter', r.status === 200 && r.data.length >= 1 && r.data.every((m) => m.genres.includes('Horror')));
  r = await call('GET', '/movies?q=dune');
  t.check('title search', r.status === 200 && r.data.length === 1 && r.data[0].title === 'Dune: Part Two');
  r = await call('GET', '/days');
  t.check('days with shows', r.status === 200 && r.data.days.length >= 5);
  const day = r.data.days[1].day;
  r = await call('GET', `/schedule?date=${day}`);
  t.check('schedule for a date groups shows by film', r.status === 200 && r.data.movies.length > 0 && r.data.movies.every((g) => g.shows.length));
  t.check('every show on that date is on that date', r.data.movies.every((g) => g.shows.every((s) => new Date(s.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === day)));
  const someShow = r.data.movies[0].shows[0];
  r = await call('GET', `/movies?date=${day}`);
  t.check('films playing on a date', r.status === 200 && r.data.every((m) => m.shows > 0));
  r = await call('GET', `/movies/${r.data[0]._id}`);
  t.check('film page has its upcoming shows', r.status === 200 && r.data.shows.length > 0);
  r = await call('GET', `/showtimes/${someShow._id}`);
  t.check('seat map with taken seats', r.status === 200 && Array.isArray(r.data.taken) && r.data.screen.rows.length > 0);

  /* ---------------------------------------------------------------- */
  t.group('Reservations and overbooking');
  // a fresh show far in the future on the studio screen, so seats are known to be free
  const studio = await Screen.findOne({ name: 'Studio' });
  const movie = await Movie.findOne({ title: 'Laapataa Ladies' });
  const startsAt = new Date(Date.now() + 40 * 86_400_000);
  startsAt.setUTCHours(4, 30, 0, 0);
  r = await call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: studio._id.toString(), startsAt: startsAt.toISOString(), format: '2D', prices: { standard: 200, premium: 300, recliner: 550 } } });
  t.check('admin schedules a show', r.status === 201, JSON.stringify(r.data));
  const showId = r.data._id;

  r = await call('POST', '/reservations', { token: userToken, body: { showtimeId: showId, seats: ['C5', 'C6', 'F1'] } });
  t.check('user reserves seats', r.status === 201, JSON.stringify(r.data));
  t.check('total adds up from seat types', r.data?.total === 200 + 200 + 550);
  t.check('booking gets a code', /^MT[0-9A-F]{8}$/.test(r.data?.code || ''));
  const resvId = r.data._id;

  const otherToken = await register('Other Viewer', 'other@test.in');
  r = await call('POST', '/reservations', { token: otherToken, body: { showtimeId: showId, seats: ['C6', 'C7'] } });
  t.check('a taken seat cannot be booked again', r.status === 409 && r.data.taken?.includes('C6'));
  r = await call('GET', `/showtimes/${showId}`);
  t.check('C7 was not left half-booked after the clash', !r.data.taken.includes('C7'));

  // ten people race for the same seat at the same moment
  const racers = await Promise.all(Array.from({ length: 10 }, (_, i) => register(`Racer ${i}`, `racer${i}@test.in`)));
  const results = await Promise.all(racers.map((t) => call('POST', '/reservations', { token: t, body: { showtimeId: showId, seats: ['D4'] } })));
  t.check('ten simultaneous bookings for one seat: exactly one wins', results.filter((x) => x.status === 201).length === 1 && results.filter((x) => x.status === 409).length === 9);

  r = await call('POST', '/reservations', { token: userToken, body: { showtimeId: showId, seats: ['Z99'] } });
  t.check('a seat that does not exist is refused', r.status === 400);
  r = await call('POST', '/reservations', { token: userToken, body: { showtimeId: showId, seats: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9'] } });
  t.check('more than 8 seats is refused', r.status === 400);
  r = await call('POST', '/reservations', { token: userToken, body: { showtimeId: showId, seats: [] } });
  t.check('no seats is refused', r.status === 400);
  r = await call('POST', '/reservations', { body: { showtimeId: showId, seats: ['B1'] } });
  t.check('booking needs a login', r.status === 401);

  const past = await Showtime.findOne({ startsAt: { $lt: new Date(Date.now() - 3_600_000) }, cancelled: false });
  r = await call('POST', '/reservations', { token: userToken, body: { showtimeId: past._id.toString(), seats: ['A1'] } });
  t.check('a show that already started cannot be booked', r.status === 400);

  r = await call('GET', '/reservations/mine', { token: userToken });
  t.check('user sees their reservations', r.status === 200 && r.data.some((x) => x._id === resvId));
  r = await call('GET', `/reservations/${resvId}`, { token: otherToken });
  t.check('someone else cannot open my reservation', r.status === 404);
  r = await call('POST', `/reservations/${resvId}/cancel`, { token: otherToken });
  t.check('someone else cannot cancel my reservation', r.status === 404);
  r = await call('POST', `/reservations/${resvId}/cancel`, { token: userToken });
  t.check('user cancels an upcoming reservation', r.status === 200 && r.data.status === 'cancelled');
  r = await call('POST', `/reservations/${resvId}/cancel`, { token: userToken });
  t.check('cancelling twice is refused', r.status === 400);
  r = await call('POST', '/reservations', { token: otherToken, body: { showtimeId: showId, seats: ['C5', 'C6'] } });
  t.check('cancelled seats are free again', r.status === 201);

  // a show starting within 2 hours cannot be cancelled
  const soon = new Date(Date.now() + 60 * 60_000);
  const free = await Screen.create({ name: 'Test Hall', rows: [{ label: 'A', seats: 10, type: 'standard', aisleAfter: [] }] });
  r = await call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: free._id.toString(), startsAt: soon.toISOString(), prices: { standard: 150, premium: 200, recliner: 300 } } });
  const soonShow = r.data._id;
  r = await call('POST', '/reservations', { token: userToken, body: { showtimeId: soonShow, seats: ['A2'] } });
  r = await call('POST', `/reservations/${r.data._id}/cancel`, { token: userToken });
  t.check('cancelling less than 2 hours before the show is refused', r.status === 400);
  r = await call('GET', '/reservations/mine', { token: riyaToken });
  t.check('demo user has upcoming and past bookings', r.data.some((x) => new Date(x.showtime.startsAt) > new Date()) && r.data.some((x) => new Date(x.showtime.startsAt) < new Date()));

  /* ---------------------------------------------------------------- */
  t.group('Admin: films');
  const goodFilm = { title: 'Test Reel', description: 'A film made for the test run, about tests.', genres: ['Drama'], durationMin: 100, palette: { bg: '#101010', ink: '#ffffff', accent: '#ff9900' }, motif: 'rings' };
  r = await call('POST', '/admin/movies', { token: adminToken, body: goodFilm });
  t.check('admin adds a film', r.status === 201 && r.data.title === 'Test Reel');
  const filmId = r.data._id;
  r = await call('POST', '/admin/movies', { token: adminToken, body: { ...goodFilm, genres: ['Drama', 'Nope'] } });
  t.check('unknown genre is refused', r.status === 400);
  r = await call('POST', '/admin/movies', { token: adminToken, body: { ...goodFilm, genres: [] } });
  t.check('a film needs a genre', r.status === 400);
  r = await call('POST', '/admin/movies', { token: adminToken, body: { ...goodFilm, durationMin: 9000 } });
  t.check('silly running time is refused', r.status === 400);
  r = await call('POST', '/admin/movies', { token: adminToken, body: { ...goodFilm, posterUrl: 'javascript:alert(1)' } });
  t.check('poster link must be https', r.status === 400);
  r = await call('POST', '/admin/movies', { token: adminToken, body: { ...goodFilm, palette: { bg: 'red;}', ink: '#fff', accent: '#000' } } });
  t.check('poster colours must be hex', r.status === 400);
  r = await call('PUT', `/admin/movies/${filmId}`, { token: adminToken, body: { tagline: 'Now with a tagline' } });
  t.check('admin edits a film', r.status === 200 && r.data.tagline === 'Now with a tagline');
  r = await call('DELETE', `/admin/movies/${filmId}`, { token: adminToken });
  t.check('a film without bookings is deleted', r.status === 200 && r.data.deleted);
  r = await call('DELETE', `/admin/movies/${movie._id}`, { token: adminToken });
  t.check('a film with upcoming bookings cannot be deleted', r.status === 409);

  /* ---------------------------------------------------------------- */
  t.group('Admin: showtimes and scheduling');
  const clashAt = new Date(startsAt.getTime() + 30 * 60_000);
  r = await call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: studio._id.toString(), startsAt: clashAt.toISOString(), prices: { standard: 200, premium: 300, recliner: 550 } } });
  t.check('an overlapping show on the same screen is refused', r.status === 409);
  const afterTurnover = new Date(startsAt.getTime() + (movie.durationMin + 20) * 60_000);
  r = await call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: studio._id.toString(), startsAt: afterTurnover.toISOString(), prices: { standard: 200, premium: 300, recliner: 550 } } });
  t.check('a show right after the turnover gap is allowed', r.status === 201);
  r = await call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: studio._id.toString(), startsAt: '2020-01-01T10:00:00Z', prices: { standard: 200, premium: 300, recliner: 550 } } });
  t.check('a show in the past is refused', r.status === 400);
  r = await call('POST', '/admin/showtimes', { token: adminToken, body: { movieId: movie._id.toString(), screenId: studio._id.toString(), startsAt: afterTurnover.toISOString(), prices: { standard: 5, premium: 300, recliner: 550 } } });
  t.check('prices are range checked', r.status === 400);
  r = await call('PUT', `/admin/showtimes/${showId}`, { token: adminToken, body: { startsAt: new Date(startsAt.getTime() + 86_400_000).toISOString() } });
  t.check('a show with bookings cannot move', r.status === 409);
  r = await call('DELETE', `/admin/showtimes/${showId}`, { token: adminToken });
  t.check('admin cancels a show and its bookings', r.status === 200 && r.data.refunded >= 2);
  r = await call('GET', '/reservations/mine', { token: otherToken });
  t.check('those bookings show as cancelled', r.data.filter((x) => x.showtime._id === showId).every((x) => x.status === 'cancelled'));
  r = await call('GET', `/showtimes/${showId}`);
  t.check('a cancelled show is gone from the site', r.status === 404);
  r = await call('GET', `/admin/showtimes?date=${day}`, { token: adminToken });
  t.check('admin day view with capacity and revenue', r.status === 200 && r.data.every((s) => s.capacity > 0 && typeof s.revenue === 'number'));

  /* ---------------------------------------------------------------- */
  t.group('Admin: reports and people');
  r = await call('GET', '/admin/stats', { token: adminToken });
  t.check('stats report revenue, tickets and occupancy', r.status === 200 && r.data.revenue > 0 && r.data.tickets > 0 && r.data.occupancy > 0 && r.data.occupancy < 1);
  t.check('revenue by film adds up to the total', Math.abs(r.data.byMovie.reduce((n, m) => n + m.revenue, 0) - r.data.revenue) < 1);
  r = await call('GET', '/admin/reservations?status=cancelled&page=1', { token: adminToken });
  t.check('all reservations, filtered and paginated', r.status === 200 && r.data.items.length > 0 && r.data.items.every((x) => x.status === 'cancelled') && r.data.pages >= 1);
  r = await call('GET', '/admin/users', { token: adminToken });
  t.check('people list never includes passwords', r.status === 200 && r.data.every((u) => !('password' in u)));
  r = await call('PUT', `/admin/users/${userId}/role`, { token: adminToken, body: { role: 'admin' } });
  t.check('admin promotes a user', r.status === 200 && r.data.role === 'admin');
  r = await call('GET', '/admin/stats', { token: userToken });
  t.check('the promoted user can now open admin pages', r.status === 200);
  r = await call('PUT', `/admin/users/${userId}/role`, { token: adminToken, body: { role: 'user' } });
  r = await call('GET', '/admin/stats', { token: userToken });
  t.check('demotion takes effect at once', r.status === 403);
  const me = await User.findOne({ email: 'admin@matinee.in' });
  r = await call('PUT', `/admin/users/${me._id}/role`, { token: adminToken, body: { role: 'user' } });
  t.check('an admin cannot demote themselves', r.status === 400);
  r = await call('PUT', `/admin/users/${userId}/role`, { token: adminToken, body: { role: 'owner' } });
  t.check('only known roles', r.status === 400);

  /* ---------------------------------------------------------------- */
  t.group('Security: access control');
  r = await call('GET', '/admin/stats', { token: otherToken });
  t.check('regular user gets 403 on admin routes', r.status === 403);
  r = await call('POST', '/admin/movies', { token: otherToken, body: goodFilm });
  t.check('regular user cannot add films', r.status === 403);
  r = await call('GET', '/admin/stats');
  t.check('no token gets 401', r.status === 401);
  r = await call('GET', '/admin/stats', { token: 'abc.def.ghi' });
  t.check('garbage token gets 401', r.status === 401);
  const forged = jwt.sign({ id: me._id.toString(), role: 'admin' }, 'some-other-secret');
  r = await call('GET', '/admin/stats', { token: forged });
  t.check('token signed with another secret gets 401', r.status === 401);
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify({ id: me._id.toString(), role: 'admin' })).toString('base64url') + '.';
  r = await call('GET', '/admin/stats', { token: none });
  t.check('unsigned alg:none token gets 401', r.status === 401);
  const deletedUser = jwt.sign({ id: new mongoose.Types.ObjectId().toString(), role: 'admin' }, 'test-secret');
  r = await call('GET', '/admin/stats', { token: deletedUser });
  t.check('valid token for a user that no longer exists gets 401', r.status === 401);

  t.group('Security: input handling');
  r = await call('POST', '/auth/login', { body: { email: { $ne: null }, password: { $ne: null } } });
  t.check('NoSQL operator in login body is refused', r.status === 400);
  r = await call('POST', '/auth/login', { body: { email: 'admin@matinee.in', password: { $gt: '' } } });
  t.check('operator in password is refused', r.status === 400);
  r = await call('GET', '/movies?genre[$ne]=Drama');
  t.check('operator in query string is refused', r.status === 400);
  r = await call('GET', '/movies?genre=Drama&genre=Horror');
  t.check('repeated query parameter (array) is refused', r.status === 400);
  r = await call('POST', '/reservations', { token: otherToken, body: { showtimeId: soonShow, seats: 'A1' } });
  t.check('seats as a string instead of a list is refused', r.status === 400);
  r = await call('POST', '/reservations', { token: otherToken, body: { showtimeId: { $gt: '' }, seats: ['A1'] } });
  t.check('operator as showtime id is refused', r.status === 400);
  r = await call('POST', '/auth/register', { body: { name: ['a', 'b'], email: 'arr@test.in', password: 'secret123' } });
  t.check('name as an array is refused', r.status === 400);
  r = await call('POST', '/auth/register', { body: { name: 'x'.repeat(5000), email: 'long@test.in', password: 'secret123' } });
  t.check('very long name is refused', r.status === 400);
  r = await call('POST', '/auth/register', { raw: JSON.stringify({ name: 'big', email: 'big@test.in', password: 'secret123', pad: 'x'.repeat(60_000) }) });
  t.check('body over 50 kB gets 413', r.status === 413);
  r = await call('POST', '/auth/login', { raw: '{"email": "a@b.c", ' });
  t.check('broken JSON gets 400, not 500', r.status === 400);
  r = await call('GET', '/movies/not-an-id');
  t.check('malformed id gets 404, not 500', r.status === 404);
  r = await call('GET', `/movies?q=${encodeURIComponent('(a+)+$.*[')}`);
  t.check('regex characters in search are escaped', r.status === 200);
  r = await call('GET', '/movies?q=' + 'a'.repeat(200));
  t.check('search length is capped', r.status === 400);
  r = await call('GET', '/schedule?date=2026-13-45');
  t.check('bad dates are refused', r.status === 400);

  t.group('Security: headers');
  r = await call('GET', '/health');
  const csp = r.headers.get('content-security-policy') || '';
  t.check('Content-Security-Policy is set', csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"));
  t.check('no inline scripts allowed by CSP', /script-src 'self'(;|$)/.test(csp));
  t.check('nosniff header', r.headers.get('x-content-type-options') === 'nosniff');
  t.check('clickjacking header', !!r.headers.get('x-frame-options'));
  t.check('X-Powered-By is hidden', !r.headers.get('x-powered-by'));
  t.check('rate-limit headers are sent', !!(r.headers.get('ratelimit') || r.headers.get('ratelimit-policy')));
}
