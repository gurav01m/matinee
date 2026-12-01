import jwt from 'jsonwebtoken';
import { User } from '../../models.js';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// Auth and sessions: forged and tampered tokens, password rules, account enumeration
export default async function auth({ call, newUser, login, adminToken }, t) {
  const u = await newUser('auth');
  const admin = await User.findOne({ email: 'admin@matinee.in' });

  t.group('Forged and tampered tokens');
  const attempts = {
    'alg none, role admin': `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ id: admin._id.toString(), role: 'admin' })}.`,
    'alg none, no trailing dot': `${b64({ alg: 'none' })}.${b64({ id: admin._id.toString() })}`,
    'signed with a guessed secret "secret"': jwt.sign({ id: admin._id.toString(), role: 'admin' }, 'secret'),
    'signed with the dev default secret': jwt.sign({ id: admin._id.toString(), role: 'admin' }, 'matinee-dev-secret-change-me'),
    'HS512 with the right secret (algorithm switch)': jwt.sign({ id: admin._id.toString() }, 'test-secret', { algorithm: 'HS512' }),
    'expired an hour ago': jwt.sign({ id: u.id, exp: Math.floor(Date.now() / 1000) - 3600 }, 'test-secret'),
    'not valid yet': jwt.sign({ id: u.id, nbf: Math.floor(Date.now() / 1000) + 3600 }, 'test-secret'),
    'user id of nobody': jwt.sign({ id: '000000000000000000000000' }, 'test-secret'),
    'id is an object': jwt.sign({ id: { $ne: null } }, 'test-secret'),
    'no id at all': jwt.sign({ role: 'admin' }, 'test-secret'),
    'garbage': 'not.a.token',
    'empty': '',
    '10 kB of junk': 'a'.repeat(10_000),
  };
  // payload swapped to admin while keeping the user's signature
  const [h, , sig] = u.token.split('.');
  attempts['payload swapped to admin, user signature kept'] = `${h}.${b64({ id: admin._id.toString(), role: 'admin', iat: Math.floor(Date.now() / 1000) })}.${sig}`;
  for (const [label, token] of Object.entries(attempts)) {
    const r = await call('GET', '/admin/stats', { headers: { authorization: `Bearer ${token}` } });
    t.check(`${label} is refused`, r.status === 401, r.status);
  }
  const role = jwt.sign({ id: u.id, role: 'admin' }, 'test-secret');
  let r = await call('GET', '/admin/stats', { token: role });
  t.check('a real token claiming role admin does not make a user admin (role comes from the database)', r.status === 403, r.status);

  t.group('Where the token may come from');
  r = await call('GET', `/auth/me?token=${u.token}`);
  t.check('token in the query string is ignored', r.status === 401 || r.status === 400, r.status);
  r = await call('GET', '/auth/me', { headers: { authorization: u.token } });
  t.check('token without "Bearer " is ignored', r.status === 401, r.status);
  r = await call('GET', '/auth/me', { headers: { cookie: `token=${u.token}` } });
  t.check('token in a cookie is ignored', r.status === 401, r.status);
  r = await call('GET', '/auth/me', { token: u.token });
  t.check('a valid bearer token works', r.status === 200);

  t.group('Sessions after a password change');
  const v = await newUser('pwchange');
  r = await call('PUT', '/auth/password', { token: v.token, body: { current: v.password, next: 'brand-new-pass' } });
  t.check('password change succeeds', r.status === 200, r.status);
  r = await call('GET', '/auth/me', { token: v.token });
  t.check('tokens issued before the change stop working', r.status === 401, r.status);
  r = await call('POST', '/auth/login', { body: { email: v.email, password: v.password } });
  t.check('the old password no longer logs in', r.status === 401);
  const fresh = await login(v.email, 'brand-new-pass');
  r = await call('GET', '/auth/me', { token: fresh });
  t.check('a token from the new password works', r.status === 200, r.status);

  t.group('The shared demo account');
  const riya = await login('riya@example.com', 'demo12345');
  r = await call('PUT', '/auth/password', { token: riya, body: { current: 'demo12345', next: 'taken-over-1' } });
  t.check("nobody can change the public demo account's password", r.status === 403, r.status);
  t.check('the demo account still logs in with the published password', !!(await login('riya@example.com', 'demo12345')));

  t.group('Passwords');
  const bad = ['', 'short', '1234567', ' '.repeat(7), 'x'.repeat(73)];
  for (const p of bad) {
    r = await call('POST', '/auth/register', { body: { name: 'Pw Test', email: `pw${Math.random()}@test.in`, password: p } });
    t.check(`password of length ${p.length} is refused`, r.status === 400, r.status);
  }
  r = await call('POST', '/auth/register', { body: { name: 'Pw Test', email: `pw${Math.random()}@test.in`, password: '        ' } });
  t.check('a password of only spaces is refused', r.status === 400, r.status);
  const stored = await User.findById(u.id).select('+password').lean();
  t.check('passwords are stored as bcrypt hashes', /^\$2[aby]\$1\d\$/.test(stored.password));
  t.check('the stored hash is not the password', stored.password !== u.password);

  t.group('Account enumeration');
  const wrongPw = await call('POST', '/auth/login', { body: { email: u.email, password: 'wrong-password' } });
  const noUser = await call('POST', '/auth/login', { body: { email: 'nobody-here@test.in', password: 'wrong-password' } });
  t.check('unknown email and wrong password give the same status', wrongPw.status === noUser.status);
  t.check('unknown email and wrong password give the same message', wrongPw.data?.message === noUser.data?.message);
  // timing: a missing user still pays for a bcrypt compare
  const time = async (email) => {
    const s = performance.now();
    await call('POST', '/auth/login', { body: { email, password: 'wrong-password' } });
    return performance.now() - s;
  };
  let known = 0, unknown = 0;
  for (let i = 0; i < 6; i++) {
    known += await time(u.email);
    unknown += await time(`ghost${i}@test.in`);
  }
  t.check('login takes about as long for unknown emails (no timing leak)', unknown > known * 0.5, `known ${Math.round(known / 6)}ms, unknown ${Math.round(unknown / 6)}ms`);

  t.group('Emails');
  r = await call('POST', '/auth/register', { body: { name: 'Case', email: u.email.toUpperCase(), password: 'secret123' } });
  t.check('the same email in capitals cannot sign up twice', r.status === 409, r.status);
  r = await call('POST', '/auth/register', { body: { name: 'Space', email: `  ${u.email}  `, password: 'secret123' } });
  t.check('the same email with spaces cannot sign up twice', r.status === 409 || r.status === 400, r.status);
  const t2 = await login(u.email.toUpperCase(), u.password);
  t.check('login is case-insensitive on email', !!t2);

  t.group('Responses never carry secrets');
  const bodies = [
    (await call('POST', '/auth/register', { body: { name: 'Leak Check', email: `leak${Date.now()}@test.in`, password: 'secret123' } })).text,
    (await call('POST', '/auth/login', { body: { email: u.email, password: u.password } })).text,
    (await call('GET', '/auth/me', { token: u.token })).text,
    (await call('GET', '/admin/users', { token: adminToken })).text,
    (await call('GET', '/admin/reservations', { token: adminToken })).text,
  ];
  t.check('no password or hash in any response', bodies.every((b) => !/"password"|\$2[aby]\$/.test(b)));
  t.check('no JWT secret in any response', bodies.every((b) => !b.includes('test-secret')));
}
