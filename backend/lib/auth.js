import jwt from 'jsonwebtoken';
import { User } from '../models.js';

const SECRET = () => process.env.JWT_SECRET || 'matinee-dev-secret-change-me';

export const sign = (user) => jwt.sign({ id: user._id.toString(), v: user.tokenVersion || 0 }, SECRET(), { expiresIn: '7d', algorithm: 'HS256' });

// Reads the bearer token and loads the user fresh, so a promotion or deletion takes effect at once
export async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in' });
  try {
    const payload = jwt.verify(token, SECRET(), { algorithms: ['HS256'] });
    // the id must be a plain ObjectId string, never an object like {"$ne": null}
    if (!isId(payload.id)) throw new Error('bad token');
    const user = await User.findById(payload.id).select('+tokenVersion');
    if (!user || (payload.v || 0) !== (user.tokenVersion || 0)) return res.status(401).json({ message: 'Please log in again' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: 'Please log in again' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ message: 'You do not have access to this' });

// Small input guards shared by the routes
export const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
export const isStr = (v) => typeof v === 'string';
export const isId = (v) => typeof v === 'string' && /^[0-9a-f]{24}$/i.test(v);
export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const bad = (res, message, code = 400) => res.status(code).json({ message });

// India Standard Time day bounds, so "today" means the same thing for everyone
export function dayBounds(day) {
  const start = new Date(`${day}T00:00:00+05:30`);
  return [start, new Date(start.getTime() + 86_400_000)];
}
export function todayIST() {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}
