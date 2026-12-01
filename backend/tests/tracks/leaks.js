import { Reservation } from '../../models.js';

const LEAKY = [/at \w+ \(/, /node_modules/, /\/Users\//, /\\\\/, /E11000/, /Mongo(Server)?Error/, /CastError/, /ValidationError/, /stack/i, /mongoose/i, /\.js:\d+/];

// Information leaks: errors, internals, files and other people's details
export default async function leaks({ call, base, newUser, adminToken }, t) {
  const u = await newUser('leak');

  t.group('Error answers reveal nothing internal');
  const probes = [
    ['GET', '/movies/zzz'],
    ['GET', '/showtimes/123'],
    ['GET', '/reservations/abc', u.token],
    ['POST', '/auth/register', null, { name: 'Dup', email: u.email, password: 'secret123' }],
    ['POST', '/auth/login', null, undefined, '{"bad json'],
    ['POST', '/admin/movies', adminToken, { title: 'x'.repeat(500) }],
    ['POST', '/admin/showtimes', adminToken, { movieId: 'nope' }],
    ['PUT', '/admin/movies/zzz', adminToken, {}],
    ['GET', '/schedule?date=2026-99-99'],
    ['POST', '/reservations', u.token, { showtimeId: '64b000000000000000000000', seats: ['A1'] }],
  ];
  for (const [m, p, token, body, raw] of probes) {
    const r = await call(m, p, { token: token || undefined, body, raw });
    const hit = LEAKY.find((re) => re.test(r.text));
    t.check(`${m} ${p}: ${r.status}, no stack trace, paths or database names`, !hit && r.status < 500, hit ? String(hit) : r.status);
  }

  t.group('Files outside the API are not reachable');
  const root = base.replace(/\/api$/, '');
  for (const p of ['/.env', '/backend/.env', '/../backend/.env', '/%2e%2e/%2e%2e/backend/server.js', '/..%2f..%2fbackend%2fseed.js', '/package.json', '/.git/config', '/node_modules/express/package.json', '/api/../server.js']) {
    const r = await fetch(root + p);
    const text = await r.text();
    t.check(`${p} does not serve a server file`, !/JWT_SECRET|bcrypt|"dependencies"|\[core\]|express\.json/.test(text), r.status);
  }

  t.group('Public endpoints do not expose people');
  const pub = [await call('GET', '/movies'), await call('GET', '/schedule'), await call('GET', '/days'), await call('GET', '/screens')];
  const days = (await call('GET', '/days')).data.days;
  const sched = await call('GET', `/schedule?date=${days[0].day}`);
  const showId = sched.data.movies[0].shows[0]._id;
  pub.push(await call('GET', `/showtimes/${showId}`), sched);
  t.check('no emails in any public response', pub.every((r) => !/@[a-z0-9-]+\.[a-z]{2,}/i.test(r.text)));
  t.check('no user ids or reservation ids in the seat map', !/"(user|reservation)"/.test(pub[4].text));
  t.check('the seat map lists only seat codes as taken', Array.isArray(pub[4].data.taken) && pub[4].data.taken.every((s) => /^[A-Z]{1,2}\d{1,2}$/.test(s)));

  t.group('Your bookings show only what you need');
  const mine = await call('GET', '/reservations/mine', { token: u.token });
  t.check('no other users appear in your booking list', !/"email"/.test(mine.text));
  const any = await Reservation.findOne({ status: 'confirmed' }).lean();
  const adminView = await call('GET', `/reservations/${any._id}`, { token: adminToken });
  t.check('even a booking opened by the admin carries no password', !/password|\$2[aby]\$/.test(adminView.text));

  t.group('Versions and fingerprints');
  const r = await call('GET', '/health');
  t.check('health check says only ok', JSON.stringify(r.data) === '{"ok":true}', r.text);
}
