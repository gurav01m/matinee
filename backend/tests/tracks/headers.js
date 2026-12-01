import http from 'node:http';

// Headers and transport: what the browser is told to allow
export default async function headers({ call, base, newUser }, t) {
  const u = await newUser('hdr');
  let r = await call('GET', '/health');
  const h = (k) => r.headers.get(k) || '';

  t.group('Content-Security-Policy');
  const csp = h('content-security-policy');
  const dir = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k, v]));
  t.check("default-src is 'self'", dir['default-src']?.join(' ') === "'self'");
  t.check("script-src is only 'self' (no inline, no eval, no CDNs)", dir['script-src']?.join(' ') === "'self'", dir['script-src']);
  t.check("object-src is 'none'", dir['object-src']?.join(' ') === "'none'");
  t.check("frame-ancestors is 'none' (no clickjacking)", dir['frame-ancestors']?.join(' ') === "'none'");
  t.check("base-uri is 'self'", dir['base-uri']?.join(' ') === "'self'");
  t.check("form-action is 'self'", dir['form-action']?.join(' ') === "'self'");
  t.check("connect-src is 'self' (the page can only call our API)", dir['connect-src']?.join(' ') === "'self'");
  t.check('no unsafe-eval anywhere', !csp.includes('unsafe-eval'));

  t.group('Other security headers');
  t.check('Strict-Transport-Security is set', /max-age=\d{7,}/.test(h('strict-transport-security')), h('strict-transport-security'));
  t.check('X-Content-Type-Options: nosniff', h('x-content-type-options') === 'nosniff');
  t.check('X-Frame-Options set', ['DENY', 'SAMEORIGIN'].includes(h('x-frame-options')), h('x-frame-options'));
  t.check('Referrer-Policy is no-referrer', h('referrer-policy') === 'no-referrer', h('referrer-policy'));
  t.check('Cross-Origin-Opener-Policy is same-origin', h('cross-origin-opener-policy') === 'same-origin');
  t.check('Cross-Origin-Resource-Policy is same-origin', h('cross-origin-resource-policy') === 'same-origin');
  t.check('X-Powered-By is gone', !r.headers.has('x-powered-by'));
  t.check('no Server header naming the software', !/express|node/i.test(h('server')));

  t.group('Caching of private data');
  r = await call('GET', '/auth/me', { token: u.token });
  t.check('your profile is never cached (Cache-Control: no-store)', /no-store/.test(r.headers.get('cache-control') || ''), r.headers.get('cache-control'));
  r = await call('GET', '/reservations/mine', { token: u.token });
  t.check('your tickets are never cached', /no-store/.test(r.headers.get('cache-control') || ''), r.headers.get('cache-control'));

  t.group('CORS');
  for (const origin of ['https://evil.example', 'null', 'http://localhost:5180.evil.example', 'http://evil-localhost:5180']) {
    r = await call('GET', '/movies', { headers: { origin } });
    const acao = r.headers.get('access-control-allow-origin');
    t.check(`origin ${origin} is not allowed to read responses`, acao !== origin && acao !== '*', acao);
  }
  r = await fetch(`${base}/reservations`, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } });
  t.check('a preflight from another site is not approved', r.headers.get('access-control-allow-origin') !== 'https://evil.example');
  t.check('credentials are never allowed cross-site', r.headers.get('access-control-allow-credentials') !== 'true');

  t.group('Methods and content types');
  // fetch refuses to send TRACE, so use a raw HTTP request
  const raw = (method, url) =>
    new Promise((resolve) => {
      const req = http.request(url, { method }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', () => resolve(0));
      req.end();
    });
  for (const m of ['TRACE', 'TRACK', 'PATCH', 'PUT', 'DELETE']) {
    const status = await raw(m, `${base}/movies`);
    t.check(`${m} /movies is not accepted`, status === 404 || status === 405 || status === 400, status);
  }
  r = await call('GET', '/nope');
  t.check('unknown API paths give a JSON 404', r.status === 404 && (r.headers.get('content-type') || '').includes('application/json'));
  r = await call('POST', '/auth/login', { raw: '{' });
  t.check('error answers are JSON too', (r.headers.get('content-type') || '').includes('application/json'));
}
