import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import reservationRoutes from './routes/reservations.js';
import adminRoutes from './routes/admin.js';
import { ensureAdmin, seedDemo } from './seed.js';
import { connect } from './lib/db.js';

export const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers: CSP, clickjacking, nosniff, referrer policy and friends
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        // posters can be https image links set by an admin
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
const corsOrigin = process.env.CLIENT_URL || (process.env.NODE_ENV === 'production' ? false : 'http://localhost:5180');
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '50kb' }));

// Reject request bodies and queries that try to smuggle MongoDB operators ({"$ne": ...})
const hasOperator = (v) =>
  v && typeof v === 'object' && Object.entries(v).some(([k, x]) => k.startsWith('$') || k.includes('.') || hasOperator(x));
app.use((req, res, next) => (hasOperator(req.body) || hasOperator(req.query) ? res.status(400).json({ message: 'Invalid request' }) : next()));
// Query values must be plain strings, never arrays or objects (?genre[]=a, ?q[$gt]=)
// and keys are plain words, so ?genre[$ne]=x never reaches a route
app.use((req, res, next) =>
  Object.entries(req.query).every(([k, v]) => /^[a-z]{1,20}$/i.test(k) && typeof v === 'string' && v.length <= 100)
    ? next()
    : res.status(400).json({ message: 'Invalid request' })
);

const limiter = (windowMin, max, message, extra = {}) =>
  rateLimit({ windowMs: windowMin * 60_000, limit: max, standardHeaders: 'draft-8', legacyHeaders: false, message: { message }, ...extra });
const testing = process.env.NODE_ENV === 'test';
app.use('/api/auth/login', limiter(15, testing ? 1000 : 10, 'Too many failed logins. Try again in 15 minutes', { skipSuccessfulRequests: true }));
app.use('/api/auth/register', limiter(60, testing ? 1000 : 10, 'Too many sign-ups from this network. Try again later'));
app.use('/api/reservations', limiter(1, 30, 'Too many booking attempts. Wait a minute', { skip: (req) => req.method === 'GET' }));
app.use('/api', limiter(1, testing ? 5000 : 300, 'Too many requests. Slow down a little'));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api', publicRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

// In production the same server hands out the built React app
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../frontend/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('/{*page}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}
app.use((req, res) => res.status(404).json({ message: 'Not found' }));
// Express 5 forwards rejected promises here
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
  if (err.name === 'CastError') return res.status(404).json({ message: 'Not found' });
  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server' });
});

async function start() {
  if (process.env.NODE_ENV === 'production') {
    for (const key of ['MONGO_URI', 'JWT_SECRET', 'ADMIN_PASSWORD']) if (!process.env[key]) throw new Error(`${key} must be set in production`);
    if (process.env.ADMIN_PASSWORD === 'admin12345') throw new Error('Choose a stronger ADMIN_PASSWORD for production');
  }
  await connect();
  await ensureAdmin();
  const port = process.env.PORT || 5080;
  app.listen(port, () => console.log(`API running on http://localhost:${port}`));
  if (process.env.SEED_DEMO === '1') await seedDemo();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  start().catch((err) => {
    console.error('Could not start the server:', err.message);
    process.exit(1);
  });
}
