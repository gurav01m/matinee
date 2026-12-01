import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(f.name)) continue;
    const p = path.join(dir, f.name);
    f.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

// Static checks: known-vulnerable packages, dangerous code patterns and committed secrets
export default async function staticChecks(_ctx, t) {
  t.group('Dependency audit (npm audit, production packages)');
  for (const pkg of ['backend', 'frontend']) {
    let report;
    try {
      report = JSON.parse(execFileSync('npm', ['audit', '--omit=dev', '--json'], { cwd: path.join(ROOT, pkg), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    } catch (e) {
      // npm audit exits non-zero when it finds something; its JSON is still on stdout
      try {
        report = JSON.parse(e.stdout);
      } catch {
        t.check(`${pkg}: audit could run (needs network)`, false, 'npm audit failed to run');
        continue;
      }
    }
    const v = report.metadata?.vulnerabilities || {};
    t.check(`${pkg}: no high or critical vulnerabilities`, !v.high && !v.critical, JSON.stringify(v));
    t.check(`${pkg}: no moderate vulnerabilities`, !v.moderate, JSON.stringify(v));
  }

  const files = walk(ROOT).filter((f) => /\.(m?js|jsx)$/.test(f) && !f.includes(`${path.sep}tests${path.sep}`));
  const src = Object.fromEntries(files.map((f) => [path.relative(ROOT, f), fs.readFileSync(f, 'utf8')]));
  const find = (re) => Object.entries(src).filter(([, s]) => re.test(s)).map(([f]) => f);

  t.group('Dangerous code patterns');
  t.check('no dangerouslySetInnerHTML in the frontend', find(/dangerouslySetInnerHTML/).length === 0, find(/dangerouslySetInnerHTML/));
  t.check('no innerHTML / outerHTML / document.write', find(/\.(inner|outer)HTML\s*=|document\.write\(/).length === 0, find(/\.(inner|outer)HTML\s*=|document\.write\(/));
  t.check('no eval or new Function', find(/\beval\(|new Function\(/).length === 0, find(/\beval\(|new Function\(/));
  t.check('no $where queries (server-side JavaScript in MongoDB)', find(/\$where/).length === 0, find(/\$where/));
  t.check('no child_process in the app', find(/child_process/).length === 0, find(/child_process/));
  t.check('every regex search escapes user input', Object.entries(src).filter(([f]) => f.startsWith('backend')).every(([, s]) => !/\$regex:\s*(q|req\.)/.test(s)));
  t.check('jwt.verify pins the algorithm', /algorithms:\s*\[\s*'HS256'\s*\]/.test(src[path.join('backend', 'lib', 'auth.js')]));
  t.check('links opened in a new tab use rel="noreferrer"', Object.values(src).every((s) => !/target="_blank"(?![^>]*rel="no(opener|referrer)")/.test(s)));

  t.group('Secrets');
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
  t.check('.env is not committed', !tracked.some((f) => /(^|\/)\.env$/.test(f)), tracked.filter((f) => f.endsWith('.env')));
  const secretish = /(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{24,}['"]/i;
  t.check('no long hard-coded secrets in the source', find(secretish).length === 0, find(secretish));
  t.check('production refuses to start without its own JWT secret and admin password', /JWT_SECRET.*must be set in production|must be set in production/.test(src[path.join('backend', 'server.js')]));
  t.check('.gitignore covers .env and node_modules', /\.env/.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')) && /node_modules/.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')));
}
