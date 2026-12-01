import { Router } from 'express';
import { Reservation } from '../models.js';
import { auth, requireRole, isId, bad } from '../lib/auth.js';
import { reserve, cancel, BookingError } from '../lib/booking.js';

const r = Router();
r.use(auth, requireRole('user', 'admin'));

r.post('/', async (req, res) => {
  const { showtimeId, seats } = req.body || {};
  if (!isId(showtimeId)) return bad(res, 'Pick a show');
  if (!Array.isArray(seats) || seats.length > 20 || !seats.every((s) => typeof s === 'string' && /^[A-Za-z]{1,2}\d{1,2}$/.test(s))) {
    return bad(res, 'Pick your seats from the map');
  }
  try {
    const resv = await reserve({ userId: req.user._id, showtimeId, seats });
    res.status(201).json(await full(resv._id));
  } catch (err) {
    if (err instanceof BookingError) return res.status(err.status).json({ message: err.message, ...err.extra });
    throw err;
  }
});

r.get('/mine', async (req, res) => {
  const list = await Reservation.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate({ path: 'showtime', populate: [{ path: 'movie', select: 'title palette motif posterUrl durationMin certificate language genres' }, { path: 'screen', select: 'name' }] })
    .lean();
  res.json(list.filter((x) => x.showtime));
});

r.get('/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const resv = await full(req.params.id);
  if (!resv || (resv.user.toString() !== req.user._id.toString() && req.user.role !== 'admin')) return bad(res, 'Not found', 404);
  res.json(resv);
});

r.post('/:id/cancel', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const resv = await Reservation.findOne({ _id: req.params.id, user: req.user._id });
  if (!resv) return bad(res, 'Not found', 404);
  try {
    await cancel(resv);
    res.json(await full(resv._id));
  } catch (err) {
    if (err instanceof BookingError) return res.status(err.status).json({ message: err.message });
    throw err;
  }
});

const full = (id) =>
  Reservation.findById(id)
    .populate({ path: 'showtime', populate: [{ path: 'movie', select: 'title palette motif posterUrl durationMin certificate language genres' }, { path: 'screen', select: 'name' }] })
    .lean();

export default r;
