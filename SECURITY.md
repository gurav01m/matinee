# Security testing

Matinee is tested by an automated attack run, split into tracks. Each track makes its own users and data on a throwaway database (`matinee_test`), so tracks can run alone or together.

```bash
npm test                                  # all 10 tracks, 379 checks
npm --prefix backend run test:security    # only the 9 attack tracks
TRACK=logic,limits npm --prefix backend test
```

| Track | Checks | What it attacks |
| --- | --- | --- |
| functional | 97 | Every feature end to end: sign up, browse by date, book, cancel, films, showtimes, reports, roles |
| auth | 41 | Forged JWTs (`alg:none`, guessed and default secrets, algorithm switch, swapped payload, expired, object ids), token in query or cookie, sessions after a password change, the public demo account, password rules, bcrypt storage, account enumeration by message and by timing |
| access | 38 | All 13 admin routes as a guest and as a moviegoer, member routes without login, reading and cancelling other people's bookings (IDOR), guessing neighbouring ids, self-promotion, role changes and deleted users with old tokens |
| injection | 57 | 7 NoSQL operator payloads into 8 endpoints, operators nested in objects and arrays, operators and arrays in query strings, prototype pollution (`__proto__`, `constructor`), regex bombs (ReDoS), stored XSS, CSS and script injection through poster links and colours |
| fuzz | 30 | About 2,000 requests: 47 hostile values (null, NaN, huge strings, control characters, arrays, template and SQL strings) into every field of every write endpoint and every query parameter, plus broken JSON, 5,000-level nesting, 10,000 keys and oversized bodies. Nothing may answer 5xx |
| logic | 32 | 40 people grabbing 3 random seats each in a 10-seat hall at the same moment, price and total tampering, duplicate and malformed seat codes, prices locked at booking, six simultaneous cancels, cancel-and-rebook race, time rules, cancelled shows and archived films, six simultaneous identical schedulings, mass assignment |
| limits | 12 | Against a server with the real production limits: password brute force and lockout, forged `X-Forwarded-For` to dodge the lockout, sign-up spam, booking spam, a 320-request flood |
| headers | 31 | Every CSP directive, HSTS, nosniff, frame options, referrer, COOP and CORP, no-store caching of private data, CORS from hostile origins and preflights, TRACE and other methods |
| leaks | 25 | Error answers for stack traces, file paths and database names, path traversal to `.env`, source and `.git`, emails or user ids in public answers, fingerprints |
| static | 16 | `npm audit` of both apps, dangerous code (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `$where`), pinned JWT algorithm, committed secrets and `.env` |

## What the first run found, and the fixes

The first run of the attack tracks passed 256 checks and failed 18. All are fixed, and the tracks now pass on repeated runs.

| # | Finding | Severity | Fix |
| --- | --- | --- | --- |
| 1 | A token whose `id` was an object (`{"$ne": null}`) logged in as the first user in the database. It needs the signing secret, but it is the kind of hole that turns a leaked secret into instant admin | High | The token's id must be a 24-character ObjectId string, or the token is refused |
| 2 | Changing your password did not sign out other devices; a stolen token kept working for 7 days | High | Each user has a token version. A password change bumps it, so every older token stops working. The device that changed the password gets a fresh token |
| 3 | Two cancels of the same booking at the same moment both succeeded | Medium | Cancelling is one atomic `confirmed → cancelled` update; only one request can win |
| 4 | Six identical shows scheduled at the same moment were all created on one screen | Medium | Scheduling and moving shows go through a per-screen queue, so the overlap check and the insert never interleave |
| 5 | A forged `X-Forwarded-For` header lifted the login lockout (a fresh allowance per fake IP) | Medium | The app trusts forwarded headers only behind a real proxy: `TRUST_PROXY=1` by default in production (Render), off everywhere else |
| 6 | Logging in with an unknown email answered in 1 ms and a known one in 50 ms, so emails could be checked by timing | Low | Unknown emails are compared against a dummy bcrypt hash, so both take as long |
| 7 | A NUL byte in the search box crashed the query with a 500 | Low | Query values with control characters are refused with 400 |
| 8 | Bodies with `__proto__` or `constructor` keys were accepted (nothing was polluted, but nothing stopped it) | Low | These keys are refused, and bodies nested deeper than 8 levels are refused. The check walks with a stack, so deep nesting cannot overflow it |
| 9 | A poster link containing `)` was accepted. The film page puts the link inside CSS `url("…")` | Low | Poster links must be `https://host/path` with URL-safe characters only, no quotes, brackets, backslashes or spaces |
| 10 | Private API answers (profile, tickets) had no caching rule | Low | Every `/api` answer is `Cache-Control: no-store` |
| 11 | A password of eight spaces was accepted | Low | Passwords need 8 characters that are not just spaces |

## Defences in place

- **Overbooking:** one `SeatHold` document per sold seat with a unique `(showtime, seat)` index. A losing booking is rolled back and told which seats went
- **Tokens:** HS256 pinned, 7-day expiry, user and role loaded from the database on every request, so promotions, demotions and deletions apply at once
- **Input:** every field type and length checked by hand, operators and prototype keys refused, query values plain short strings, 50 kB body limit, search input escaped before it becomes a regex
- **Headers:** helmet with a strict CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), HSTS, nosniff, `Referrer-Policy: no-referrer`, COOP and CORP, no `X-Powered-By`
- **Rate limits:** 10 failed logins per 15 minutes, 10 sign-ups per hour, 30 booking actions a minute, 300 API requests a minute, per client IP
- **Production start-up:** refuses to run without `MONGO_URI`, `JWT_SECRET` and a non-default `ADMIN_PASSWORD`

## Known limits

- The token lives in `localStorage`, so an XSS bug would expose it. The strict CSP and React's escaping are the defence; the static track checks that no raw HTML is ever rendered
- Sign-up answers "an account with this email already exists", which tells someone an email is registered. That is a deliberate trade for a clear sign-up form, and sign-ups are rate limited
- The scheduling queue protects one API process. Running several would need a lock document in MongoDB instead
- Rate limits are kept in memory per process, and reset on restart
