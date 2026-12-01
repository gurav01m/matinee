import { freshShow } from '../fixtures.js';

// Rate limits, against a server with the real production limits
export default async function limits({ call, strictBase: base, newUser }, t) {
  const s = (m, p, o = {}) => call(m, p, { ...o, base });
  const victim = await newUser('victim');

  t.group('Password brute force');
  const guesses = [];
  for (let i = 0; i < 12; i++) guesses.push((await s('POST', '/auth/login', { body: { email: victim.email, password: `guess-${i}` } })).status);
  t.check('the first 10 wrong guesses get 401', guesses.slice(0, 10).every((x) => x === 401), guesses.join(','));
  t.check('guess 11 and later get 429', guesses.slice(10).every((x) => x === 429), guesses.join(','));
  let r = await s('POST', '/auth/login', { body: { email: victim.email, password: victim.password } });
  t.check('even the right password is held back during the lockout', r.status === 429, r.status);
  t.check('the 429 says when to retry', !!(r.headers.get('retry-after') || r.headers.get('ratelimit')), [...r.headers.keys()].join(','));
  for (const ip of ['1.2.3.4', '10.0.0.1', '127.0.0.2']) {
    r = await s('POST', '/auth/login', { body: { email: victim.email, password: 'guess' }, headers: { 'x-forwarded-for': ip } });
    t.check(`a forged X-Forwarded-For ${ip} does not lift the lockout`, r.status === 429, r.status);
  }

  t.group('Sign-up spam');
  const signups = [];
  for (let i = 0; i < 12; i++) signups.push((await s('POST', '/auth/register', { body: { name: 'Spam Bot', email: `spam${i}.${Date.now()}@test.in`, password: 'secret123' } })).status);
  t.check('10 sign-ups an hour from one network, then 429', signups.slice(0, 10).every((x) => x === 201) && signups.slice(10).every((x) => x === 429), signups.join(','));

  t.group('Booking spam');
  const { id } = await freshShow();
  const booker = await newUser('spammer');
  const bookings = [];
  for (let i = 0; i < 33; i++) bookings.push((await s('POST', '/reservations', { token: booker.token, body: { showtimeId: id, seats: [`A${(i % 10) + 1}`] } })).status);
  t.check('more than 30 booking attempts a minute get 429', bookings.slice(30).every((x) => x === 429), bookings.slice(28).join(','));
  r = await s('GET', '/reservations/mine', { token: booker.token });
  t.check('reading your tickets is not blocked by the booking limit', r.status === 200, r.status);

  t.group('Flooding the API');
  const flood = await Promise.all(Array.from({ length: 320 }, () => s('GET', '/genres')));
  const ok = flood.filter((x) => x.status === 200).length;
  t.check('a flood of 320 requests a minute is cut off near 300', ok <= 300 && flood.some((x) => x.status === 429), `${ok} answered`);
  t.check('the cut-off answer is JSON with a message', flood.find((x) => x.status === 429)?.data?.message?.length > 0);
}
