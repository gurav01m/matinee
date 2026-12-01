import { freshShow } from '../fixtures.js';
import { User, Reservation } from '../../models.js';

const FAKE = '64b000000000000000000000';
// every admin route with a plausible body
const ADMIN_ROUTES = [
  ['GET', '/admin/stats'],
  ['GET', '/admin/movies'],
  ['POST', '/admin/movies', { title: 'X', description: 'xxxxxxxxxxxx', genres: ['Drama'], durationMin: 100 }],
  ['PUT', `/admin/movies/${FAKE}`, { title: 'X' }],
  ['DELETE', `/admin/movies/${FAKE}`],
  ['GET', '/admin/showtimes'],
  ['POST', '/admin/showtimes', { movieId: FAKE, screenId: FAKE, startsAt: new Date(Date.now() + 9e8).toISOString(), prices: { standard: 100, premium: 100, recliner: 100 } }],
  ['PUT', `/admin/showtimes/${FAKE}`, { format: '3D' }],
  ['DELETE', `/admin/showtimes/${FAKE}`],
  ['GET', '/admin/screens'],
  ['GET', '/admin/reservations'],
  ['GET', '/admin/users'],
  ['PUT', `/admin/users/${FAKE}/role`, { role: 'admin' }],
];

// Access control: who can reach what, and whether ids can be used to reach other people's data
export default async function access({ call, newUser, adminToken }, t) {
  const alice = await newUser('alice');
  const bob = await newUser('bob');

  t.group('Every admin route');
  for (const [m, p, body] of ADMIN_ROUTES) {
    const anon = await call(m, p, { body });
    const user = await call(m, p, { body, token: alice.token });
    t.check(`${m} ${p.replace(FAKE, ':id')}: 401 without login, 403 for a moviegoer`, anon.status === 401 && user.status === 403, `${anon.status}/${user.status}`);
  }

  t.group('Member routes need a login');
  for (const [m, p, body] of [
    ['GET', '/reservations/mine'],
    ['POST', '/reservations', { showtimeId: FAKE, seats: ['A1'] }],
    ['GET', `/reservations/${FAKE}`],
    ['POST', `/reservations/${FAKE}/cancel`],
    ['GET', '/auth/me'],
    ['PUT', '/auth/me', { name: 'Hacker' }],
    ['PUT', '/auth/password', { current: 'x', next: 'yyyyyyyy' }],
  ]) {
    const r = await call(m, p, { body });
    t.check(`${m} ${p.replace(FAKE, ':id')} without login gets 401`, r.status === 401, r.status);
  }

  t.group("Other people's bookings (IDOR)");
  const { id: showId } = await freshShow();
  const r1 = await call('POST', '/reservations', { token: alice.token, body: { showtimeId: showId, seats: ['A1', 'A2'] } });
  const aliceResv = r1.data._id;
  let r = await call('GET', `/reservations/${aliceResv}`, { token: bob.token });
  t.check("Bob cannot read Alice's booking", r.status === 404, r.status);
  r = await call('POST', `/reservations/${aliceResv}/cancel`, { token: bob.token });
  t.check("Bob cannot cancel Alice's booking", r.status === 404, r.status);
  r = await call('GET', '/reservations/mine', { token: bob.token });
  t.check("Alice's booking is not in Bob's list", Array.isArray(r.data) && !r.data.some((x) => x._id === aliceResv));
  t.check("Bob's list holds only Bob's bookings", (await Reservation.find({ _id: { $in: (r.data || []).map((x) => x._id) } })).every((x) => x.user.toString() === bob.id));
  const still = await Reservation.findById(aliceResv);
  t.check("Alice's booking is untouched", still.status === 'confirmed');
  r = await call('GET', `/reservations/${aliceResv}`, { token: adminToken });
  t.check('the admin can open any booking', r.status === 200);
  // guessing ids next to a real one
  const hex = aliceResv;
  const near = [hex.slice(0, -1) + ((parseInt(hex.slice(-1), 16) + 1) % 16).toString(16), hex.slice(0, -1) + ((parseInt(hex.slice(-1), 16) + 15) % 16).toString(16)];
  let leaked = 0;
  for (const id of near) if ((await call('GET', `/reservations/${id}`, { token: bob.token })).status === 200) leaked++;
  t.check('guessing ids next to a real booking finds nothing', leaked === 0);

  t.group('Roles cannot be self-assigned');
  r = await call('PUT', '/auth/me', { token: alice.token, body: { role: 'admin', name: 'Alice A' } });
  t.check('profile update ignores role', (await User.findById(alice.id)).role === 'user');
  r = await call('PUT', `/admin/users/${alice.id}/role`, { token: alice.token, body: { role: 'admin' } });
  t.check('a user cannot promote themselves through the admin route', r.status === 403 && (await User.findById(alice.id)).role === 'user');
  r = await call('POST', '/auth/register', { body: { name: 'Sneaky', email: `sneaky${Date.now()}@test.in`, password: 'secret123', role: 'admin', isAdmin: true } });
  t.check('sign-up ignores role and isAdmin', r.data?.user?.role === 'user');

  t.group('Role changes take effect at once');
  const carol = await newUser('carol');
  await call('PUT', `/admin/users/${carol.id}/role`, { token: adminToken, body: { role: 'admin' } });
  t.check('promoted user opens admin pages with their old token', (await call('GET', '/admin/stats', { token: carol.token })).status === 200);
  await call('PUT', `/admin/users/${carol.id}/role`, { token: adminToken, body: { role: 'user' } });
  t.check('demoted user is locked out with the same token', (await call('GET', '/admin/stats', { token: carol.token })).status === 403);
  await User.deleteOne({ _id: carol.id });
  t.check('a deleted user is locked out with the same token', (await call('GET', '/auth/me', { token: carol.token })).status === 401);

  t.group('Unknown ids are not errors');
  for (const [m, p] of [['GET', `/movies/${FAKE}`], ['GET', `/showtimes/${FAKE}`], ['PUT', `/admin/movies/${FAKE}`], ['DELETE', `/admin/showtimes/${FAKE}`], ['PUT', `/admin/users/${FAKE}/role`]]) {
    r = await call(m, p, { token: adminToken, body: m === 'GET' ? undefined : { role: 'user', title: 'x' } });
    t.check(`${m} ${p.replace(FAKE, ':id')} with a well-formed unknown id gets 404`, r.status === 404, r.status);
  }
}
