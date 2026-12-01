import { freshShow } from '../fixtures.js';
import { User, Movie } from '../../models.js';

const OPS = [{ $ne: null }, { $gt: '' }, { $regex: '.*' }, { $where: 'sleep(100)' }, { $in: ['admin@matinee.in'] }, { $exists: true }, { 'a.b': 1 }];

// Injection: operators, prototype pollution, regex bombs, stored XSS and CSS payloads
export default async function injection({ call, newUser, adminToken }, t) {
  const u = await newUser('inj');
  const { id: showId } = await freshShow();

  t.group('NoSQL operators in request bodies');
  const targets = [
    ['POST', '/auth/login', (v) => ({ email: v, password: v })],
    ['POST', '/auth/login', (v) => ({ email: 'admin@matinee.in', password: v })],
    ['POST', '/auth/register', (v) => ({ name: v, email: v, password: v })],
    ['PUT', '/auth/me', (v) => ({ name: v }), u.token],
    ['POST', '/reservations', (v) => ({ showtimeId: v, seats: ['A1'] }), u.token],
    ['POST', '/reservations', (v) => ({ showtimeId: showId, seats: [v] }), u.token],
    ['POST', '/admin/movies', (v) => ({ title: v, description: 'xxxxxxxxxxxxx', genres: ['Drama'], durationMin: 100 }), adminToken],
    ['PUT', `/admin/users/${u.id}/role`, (v) => ({ role: v }), adminToken],
  ];
  for (const [m, p, make, token] of targets) {
    let ok = 0;
    for (const op of OPS) {
      const r = await call(m, p, { token, body: make(op) });
      if (r.status === 400) ok++;
    }
    t.check(`${m} ${p}: all ${OPS.length} operator payloads refused with 400`, ok === OPS.length, `${ok}/${OPS.length}`);
  }
  // nested deep inside an otherwise valid body
  let r = await call('POST', '/admin/movies', { token: adminToken, body: { title: 'Nest', description: 'xxxxxxxxxxxxx', genres: ['Drama'], durationMin: 100, palette: { bg: { $gt: '' }, ink: '#ffffff', accent: '#000000' } } });
  t.check('operator nested in palette is refused', r.status === 400, r.status);
  r = await call('POST', '/admin/movies', { token: adminToken, body: { title: 'Nest', description: 'xxxxxxxxxxxxx', genres: [{ $ne: 1 }], durationMin: 100 } });
  t.check('operator inside an array is refused', r.status === 400, r.status);
  t.check('admin account is unchanged after all of that', (await User.findOne({ email: 'admin@matinee.in' })).role === 'admin');

  t.group('NoSQL operators in query strings');
  for (const q of ['genre[$ne]=x', 'q[$regex]=.*', 'date[$gt]=2020-01-01', 'status[$ne]=cancelled', 'genre=Drama&genre=Horror', 'q[]=a', '__proto__[role]=admin', 'constructor[prototype][x]=1']) {
    const pub = await call('GET', `/movies?${q}`);
    const adm = await call('GET', `/admin/reservations?${q}`, { token: adminToken });
    t.check(`?${q} is refused on public and admin routes`, pub.status === 400 && adm.status === 400, `${pub.status}/${adm.status}`);
  }

  t.group('Prototype pollution');
  for (const raw of [
    '{"__proto__":{"role":"admin","isAdmin":true}}',
    '{"name":"Proto","constructor":{"prototype":{"role":"admin"}}}',
    '{"name":"Proto","nested":{"__proto__":{"polluted":true}}}',
  ]) {
    r = await call('PUT', '/auth/me', { token: u.token, raw });
    t.check(`body ${raw.slice(0, 40)}… is refused`, r.status === 400, r.status);
  }
  t.check('Object.prototype is not polluted on the server', ({}).role === undefined && ({}).polluted === undefined && ({}).isAdmin === undefined);
  t.check('the user is still a regular user', (await User.findById(u.id)).role === 'user');

  t.group('Regular expressions in search');
  const bombs = ['(a+)+$', '(.*a){20}', '([a-zA-Z]+)*', '(a|aa)+', '.*'.repeat(25), '\\', '[', '(?<x>a)', '\\u0000'];
  let slowest = 0;
  for (const b of bombs) {
    const s = performance.now();
    r = await call('GET', `/movies?q=${encodeURIComponent(b)}`);
    slowest = Math.max(slowest, performance.now() - s);
    t.check(`search "${b.slice(0, 20)}" answers normally`, r.status === 200 || r.status === 400, r.status);
  }
  t.check('no search took more than half a second (no ReDoS)', slowest < 500, `${Math.round(slowest)}ms`);
  r = await call('GET', `/movies?q=${encodeURIComponent('.*')}`);
  t.check('".*" is searched literally, not as "match all"', Array.isArray(r.data) && r.data.length === 0, r.data?.length);

  t.group('Stored XSS payloads stay plain data');
  const xss = '<img src=x onerror=alert(1)><script>alert(document.cookie)</script>';
  r = await call('PUT', '/auth/me', { token: u.token, body: { name: xss.slice(0, 60) } });
  t.check('an HTML-looking name is either refused or stored as text', r.status === 400 || r.data?.name === xss.slice(0, 60).trim(), r.status);
  r = await call('GET', '/auth/me', { token: u.token });
  t.check('it comes back as JSON, never as HTML', (r.headers.get('content-type') || '').startsWith('application/json'));
  r = await call('POST', '/admin/movies', { token: adminToken, body: { title: '<svg onload=alert(1)>', description: `${xss} long enough`, genres: ['Drama'], durationMin: 100 } });
  t.check('a film with HTML in its title is stored as text', r.status === 201 && r.data.title === '<svg onload=alert(1)>');
  if (r.data?._id) await Movie.deleteOne({ _id: r.data._id });

  t.group('Poster links cannot inject CSS or scripts');
  const good = { title: 'Poster Test', description: 'xxxxxxxxxxxxx', genres: ['Drama'], durationMin: 100 };
  for (const url of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'http://example.com/a.jpg',
    '//example.com/a.jpg',
    'https://example.com/a.jpg") ; background:url("https://evil.test/x',
    "https://example.com/a.jpg');x:url('",
    'https://example.com/a.jpg\\") x',
    'https://example.com/a.jpg)x',
    'https://example.com/a.jpg\nx',
    'https://example.com/<script>',
    'https://',
  ]) {
    r = await call('POST', '/admin/movies', { token: adminToken, body: { ...good, posterUrl: url } });
    t.check(`poster link ${JSON.stringify(url).slice(0, 50)} is refused`, r.status === 400, r.status);
    if (r.data?._id) await Movie.deleteOne({ _id: r.data._id });
  }
  r = await call('POST', '/admin/movies', { token: adminToken, body: { ...good, posterUrl: 'https://upload.wikimedia.org/wikipedia/en/3/39/Jawan_film_poster.jpg' } });
  t.check('a normal https poster link is accepted', r.status === 201, r.status);
  if (r.data?._id) await Movie.deleteOne({ _id: r.data._id });
  for (const c of ['red', '#fff', 'url(x)', '#12345g', 'expression(alert(1))', '#1234567']) {
    r = await call('POST', '/admin/movies', { token: adminToken, body: { ...good, palette: { bg: c, ink: '#ffffff', accent: '#000000' } } });
    t.check(`poster colour ${c} is refused`, r.status === 400, r.status);
  }
}
