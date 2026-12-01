import { freshShow } from '../fixtures.js';
import { Movie } from '../../models.js';

const HOSTILE = [
  null, undefined, true, false, 0, -1, 1.5, 1e308, -1e308, NaN, Infinity, '', ' ', '\u0000', '‮', '😀'.repeat(50),
  'x'.repeat(10_000), '0', 'null', 'undefined', 'true', '[]', '{}', [], [null], [[[]]], {}, { a: 1 }, ['A1', ['A2']],
  '2026-02-30', '9999-12-31T99:99', '000000000000000000000000', 'ffffffffffffffffffffffff', '../../etc/passwd', '%00', '\r\nSet-Cookie: x=1',
  'SELECT * FROM users', "' OR '1'='1", '${7*7}', '{{7*7}}', '<%= 7*7 %>', Array(600).fill('A1'),
];

// Fuzzing: hostile values into every field of every endpoint; nothing may crash or answer 5xx
export default async function fuzz({ call, newUser, adminToken }, t) {
  const u = await newUser('fuzz');
  const { id: showId, movie } = await freshShow();
  const screenId = (await call('GET', '/admin/screens', { token: adminToken })).data[0]._id;
  const later = new Date(Date.now() + 50 * 86_400_000).toISOString();

  const ENDPOINTS = [
    ['POST', '/auth/register', null, { name: 'Fuzz Person', email: 'fz@test.in', password: 'secret123', phone: '9876543210' }],
    ['POST', '/auth/login', null, { email: u.email, password: u.password }],
    ['PUT', '/auth/me', 'user', { name: 'Fuzz Again', phone: '9876543210' }],
    ['PUT', '/auth/password', 'user', { current: 'wrong-pass', next: 'secret999' }],
    ['POST', '/reservations', 'user', { showtimeId: showId, seats: ['A1'] }],
    ['POST', '/admin/movies', 'admin', { title: 'Fuzz Film', tagline: 't', description: 'A fuzzing film description', genres: ['Drama'], durationMin: 100, certificate: 'UA', language: 'Hindi', director: 'D', cast: ['C'], releaseDate: '2025-01-01', posterUrl: '', palette: { bg: '#000000', ink: '#ffffff', accent: '#ff9900' }, motif: 'sun', active: true }],
    ['PUT', `/admin/movies/${movie._id}`, 'admin', { tagline: 'Fuzzed', active: true }],
    ['POST', '/admin/showtimes', 'admin', { movieId: movie._id.toString(), screenId, startsAt: later, format: '2D', prices: { standard: 200, premium: 300, recliner: 500 } }],
    ['PUT', `/admin/showtimes/${showId}`, 'admin', { format: '3D', prices: { standard: 200, premium: 300, recliner: 500 } }],
    ['PUT', `/admin/users/${u.id}/role`, 'admin', { role: 'user' }],
  ];

  t.group('Every field of every write endpoint');
  let total = 0;
  for (const [m, p, who, base] of ENDPOINTS) {
    const token = who === 'user' ? u.token : who === 'admin' ? adminToken : undefined;
    let crashes = 0, sent = 0;
    const bad = [];
    for (const field of Object.keys(base)) {
      for (const v of HOSTILE) {
        // keep the test user able to log in and the admin's role intact
        if (p === '/auth/password' && field === 'current') continue;
        const body = { ...base, [field]: v };
        if (p === '/auth/register') body.email = field === 'email' ? v : `fz${total}.${sent}@test.in`;
        const r = await call(m, p, { token, body });
        sent++;
        if (r.status >= 500 || r.data === null) {
          crashes++;
          bad.push(`${field}=${JSON.stringify(v)?.slice(0, 30)} -> ${r.status}`);
        }
      }
    }
    total += sent;
    t.check(`${m} ${p.replace(/[0-9a-f]{24}/, ':id')}: ${sent} hostile requests, no 5xx and always JSON`, crashes === 0, bad.slice(0, 3).join('; '));
  }
  await Movie.deleteMany({ title: 'Fuzz Film' });

  t.group('Every query parameter of every read endpoint');
  const QUERIES = [['/movies', ['q', 'genre', 'date']], ['/schedule', ['date']], ['/admin/showtimes', ['date']], ['/admin/reservations', ['status', 'movie', 'date', 'page']]];
  for (const [p, params] of QUERIES) {
    let crashes = 0;
    for (const k of params) for (const v of HOSTILE) {
      if (typeof v === 'object' && v !== null) continue;
      const r = await call('GET', `${p}?${k}=${encodeURIComponent(String(v))}`, { token: adminToken });
      if (r.status >= 500) crashes++;
    }
    t.check(`GET ${p}: hostile query values never cause a 5xx`, crashes === 0, crashes);
  }

  t.group('Broken and oversized bodies');
  const raws = {
    'truncated JSON': '{"email": "a@b.c", "password":',
    'JSON with a trailing comma': '{"a":1,}',
    'single quotes': "{'a':1}",
    'a bare string': '"hello"',
    'a bare number': '42',
    'null': 'null',
    'an array as the body': '[{"email":"x"}]',
    'deeply nested arrays (5,000 levels)': '['.repeat(5000) + ']'.repeat(5000),
    'deeply nested objects (3,000 levels)': '{"a":'.repeat(3000) + '1' + '}'.repeat(3000),
    'a 40 kB string value': JSON.stringify({ name: 'x'.repeat(40_000) }),
    '10,000 keys': JSON.stringify(Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`k${i}`, i]))).slice(0, 49_000) + '}',
    'over the size limit': JSON.stringify({ pad: 'x'.repeat(80_000) }),
  };
  for (const [label, raw] of Object.entries(raws)) {
    const r = await call('POST', '/auth/login', { raw });
    t.check(`${label}: refused cleanly (4xx)`, r.status >= 400 && r.status < 500, r.status);
  }
  let r = await call('POST', '/auth/login', { raw: 'email=a&password=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  t.check('form-encoded body is not parsed (only JSON is accepted)', r.status === 401 || r.status === 400, r.status);
  r = await call('POST', '/auth/login', { raw: '{"email":"a"}', headers: { 'content-type': 'text/plain' } });
  t.check('JSON sent as text/plain is not parsed', r.status === 401 || r.status === 400, r.status);

  t.group('Server still standing');
  r = await call('GET', '/health');
  t.check(`after ${total}+ hostile requests the API still answers`, r.status === 200);
  r = await call('POST', '/auth/login', { body: { email: u.email, password: u.password } });
  t.check('and the fuzzed user can still log in', r.status === 200, r.status);
}
