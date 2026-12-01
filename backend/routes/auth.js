import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { auth, sign, isStr, bad } from '../lib/auth.js';

const r = Router();
export const DEMO_EMAIL = 'riya@example.com';
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,100}\.[a-z]{2,}$/i;
const pub = (u) => ({ _id: u._id, name: u.name, email: u.email, phone: u.phone, role: u.role, createdAt: u.createdAt });

r.post('/register', async (req, res) => {
  const { name, email, password, phone = '' } = req.body || {};
  if (![name, email, password, phone].every(isStr)) return bad(res, 'Name, email and password are required');
  if (name.trim().length < 2 || name.length > 60) return bad(res, 'Name should be 2 to 60 characters');
  if (!EMAIL.test(email) || email.length > 120) return bad(res, 'Enter a valid email');
  if (password.trim().length < 8 || password.length > 72) return bad(res, 'Password should be 8 to 72 characters, not just spaces');
  if (phone && !/^[0-9+\- ]{7,15}$/.test(phone)) return bad(res, 'Enter a valid phone number');
  if (await User.exists({ email: email.toLowerCase().trim() })) return bad(res, 'An account with this email already exists', 409);
  // role is never read from the request: everyone signs up as a regular user
  const user = await User.create({ name, email, phone, password: await bcrypt.hash(password, 10) });
  res.status(201).json({ token: sign(user), user: pub(user) });
});

r.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!isStr(email) || !isStr(password) || email.length > 120 || password.length > 72) return bad(res, 'Wrong email or password', 401);
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password +tokenVersion');
  // compare against a dummy hash when there is no such user, so both cases take as long
  const ok = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  if (!user || !ok) return bad(res, 'Wrong email or password', 401);
  res.json({ token: sign(user), user: pub(user) });
});

r.get('/me', auth, (req, res) => res.json(pub(req.user)));

r.put('/me', auth, async (req, res) => {
  const { name, phone } = req.body || {};
  if (name !== undefined) {
    if (!isStr(name) || name.trim().length < 2 || name.length > 60) return bad(res, 'Name should be 2 to 60 characters');
    req.user.name = name;
  }
  if (phone !== undefined) {
    if (!isStr(phone) || (phone && !/^[0-9+\- ]{7,15}$/.test(phone))) return bad(res, 'Enter a valid phone number');
    req.user.phone = phone;
  }
  await req.user.save();
  res.json(pub(req.user));
});

r.put('/password', auth, async (req, res) => {
  const { current, next } = req.body || {};
  if (!isStr(current) || !isStr(next)) return bad(res, 'Both passwords are required');
  if (next.trim().length < 8 || next.length > 72) return bad(res, 'New password should be 8 to 72 characters, not just spaces');
  if (current.length > 72) return bad(res, 'Current password is wrong');
  // the shared demo account's password is printed on the login page, so nobody may change it
  if (req.user.email === DEMO_EMAIL) return bad(res, 'The demo account password cannot be changed. Sign up to try this', 403);
  const user = await User.findById(req.user._id).select('+password +tokenVersion');
  if (!(await bcrypt.compare(current, user.password))) return bad(res, 'Current password is wrong');
  user.password = await bcrypt.hash(next, 10);
  // every token issued before this moment stops working; this device gets a fresh one
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.json({ ok: true, token: sign(user) });
});

export default r;
