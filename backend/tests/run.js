/*
  Matinee test run, split into tracks.
    npm test                         every track
    npm run test:security            only the attack tracks
    TRACK=auth,fuzz npm test         pick tracks by name
  Each track makes its own users and data, so tracks can run alone or together.
*/
import { setup } from './harness.js';

const TRACKS = [
  ['functional', 'Functional: every feature end to end'],
  ['auth', 'Auth and sessions: JWT attacks, password rules, enumeration'],
  ['access', 'Access control: roles, IDOR, every admin route'],
  ['injection', 'Injection: NoSQL operators, prototype pollution, regex, XSS, CSS'],
  ['fuzz', 'Fuzzing: hostile values into every field of every endpoint'],
  ['logic', 'Business logic and races: overbooking storms, tampering, double cancels'],
  ['limits', 'Rate limits: brute force, sign-up spam, booking spam, IP spoofing'],
  ['headers', 'Headers and transport: CSP, CORS, caching, methods'],
  ['leaks', 'Information leaks: errors, stack traces, files, versions'],
  ['static', 'Static checks: dependency audit, dangerous code, secrets'],
];
const SECURITY = TRACKS.map(([n]) => n).filter((n) => n !== 'functional');
const pick = process.env.TRACK
  ? process.env.TRACK.split(',').map((s) => s.trim())
  : process.argv.includes('--security')
    ? SECURITY
    : TRACKS.map(([n]) => n);

const ctx = await setup();
const results = [];

for (const [name, title] of TRACKS) {
  if (!pick.includes(name)) continue;
  const mod = await import(`./tracks/${name}.js`);
  let pass = 0;
  let group = '';
  const fails = [];
  const t = {
    group(g) {
      group = g;
      console.log(`  ${g}`);
    },
    check(label, ok, detail = '') {
      const d = detail ? ` (${String(detail).slice(0, 200)})` : '';
      if (ok) {
        pass++;
        console.log(`    ✓ ${label}`);
      } else {
        fails.push(`${group ? `${group}: ` : ''}${label}${d}`);
        console.log(`    ✗ ${label}${d}`);
      }
    },
  };
  console.log(`\n■ ${title}`);
  const started = Date.now();
  try {
    await mod.default(ctx, t);
  } catch (err) {
    fails.push(`track crashed: ${err.stack}`);
    console.log(`    ✗ track crashed: ${err.stack}`);
  }
  results.push({ name, pass, fails, ms: Date.now() - started });
}

console.log('\nTrack           Passed  Failed   Time');
for (const r of results) console.log(`${r.name.padEnd(14)} ${String(r.pass).padStart(7)} ${String(r.fails.length).padStart(7)} ${(r.ms / 1000).toFixed(1).padStart(6)}s`);
const total = results.reduce((n, r) => n + r.pass, 0);
const failed = results.flatMap((r) => r.fails.map((f) => `[${r.name}] ${f}`));
console.log(`\n${total} passed, ${failed.length} failed`);
if (failed.length) console.log('Failed:\n - ' + failed.join('\n - '));
await ctx.close();
process.exit(failed.length ? 1 : 0);
