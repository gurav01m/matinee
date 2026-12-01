import { Router } from 'express';
import mongoose from 'mongoose';
import { Movie, Showtime, Screen, Reservation, User, SeatHold, GENRES, CERTS, TURNOVER_MIN } from '../models.js';
import { auth, requireRole, isId, isDay, isStr, dayBounds, todayIST, bad } from '../lib/auth.js';
import { cancel } from '../lib/booking.js';

const r = Router();
r.use(auth, requireRole('admin'));
const oid = (s) => new mongoose.Types.ObjectId(s);

/* ---------------- reports ---------------- */

r.get('/stats', async (req, res) => {
  const now = new Date();
  const since = new Date(now.getTime() - 29 * 86_400_000);
  const [tot] = await Reservation.aggregate([
    { $match: { status: 'confirmed' } },
    { $group: { _id: null, revenue: { $sum: '$total' }, tickets: { $sum: { $size: '$seats' } }, reservations: { $sum: 1 } } },
  ]);
  const cancelled = await Reservation.countDocuments({ status: 'cancelled' });

  // revenue per day of booking, last 30 days (IST)
  const daily = await Reservation.aggregate([
    { $match: { status: 'confirmed', createdAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+05:30' } }, revenue: { $sum: '$total' }, tickets: { $sum: { $size: '$seats' } } } },
    { $sort: { _id: 1 } },
  ]);

  // revenue and fill by movie
  const byMovie = await Reservation.aggregate([
    { $match: { status: 'confirmed' } },
    { $lookup: { from: 'showtimes', localField: 'showtime', foreignField: '_id', as: 's' } },
    { $unwind: '$s' },
    { $group: { _id: '$s.movie', revenue: { $sum: '$total' }, tickets: { $sum: { $size: '$seats' } } } },
    { $lookup: { from: 'movies', localField: '_id', foreignField: '_id', as: 'm' } },
    { $unwind: '$m' },
    { $project: { title: '$m.title', palette: '$m.palette', revenue: 1, tickets: 1 } },
    { $sort: { revenue: -1 } },
  ]);

  // occupancy of shows that already happened vs. their capacity
  const screens = await Screen.find().lean();
  const cap = new Map(screens.map((s) => [s._id.toString(), s.rows.reduce((n, x) => n + x.seats, 0)]));
  const played = await Showtime.find({ cancelled: false, startsAt: { $lt: now, $gte: since } }).select('screen').lean();
  const sold = await SeatHold.aggregate([{ $match: { showtime: { $in: played.map((p) => p._id) } } }, { $group: { _id: null, n: { $sum: 1 } } }]);
  const seatsOffered = played.reduce((n, p) => n + (cap.get(p.screen.toString()) || 0), 0);

  const upcoming = await Showtime.find({ cancelled: false, startsAt: { $gte: now } }).sort({ startsAt: 1 }).limit(8).populate('movie', 'title').populate('screen', 'name rows').lean();
  const holds = await SeatHold.aggregate([{ $match: { showtime: { $in: upcoming.map((u) => u._id) } } }, { $group: { _id: '$showtime', n: { $sum: 1 } } }]);
  const hm = new Map(holds.map((h) => [h._id.toString(), h.n]));

  res.json({
    revenue: tot?.revenue || 0,
    tickets: tot?.tickets || 0,
    reservations: tot?.reservations || 0,
    cancelled,
    occupancy: seatsOffered ? (sold[0]?.n || 0) / seatsOffered : 0,
    showsPlayed: played.length,
    users: await User.countDocuments({ role: 'user' }),
    movies: await Movie.countDocuments({ active: true }),
    upcomingShows: await Showtime.countDocuments({ cancelled: false, startsAt: { $gte: now } }),
    daily,
    byMovie,
    upcoming: upcoming.map((u) => ({
      _id: u._id,
      title: u.movie?.title,
      screen: u.screen.name,
      startsAt: u.startsAt,
      booked: hm.get(u._id.toString()) || 0,
      capacity: u.screen.rows.reduce((n, x) => n + x.seats, 0),
    })),
  });
});

/* ---------------- movies ---------------- */

const HEX = /^#[0-9a-f]{6}$/i;
const MOTIFS = ['sun', 'rings', 'bars', 'grid', 'wave', 'moon', 'beam', 'dots'];

// Builds a clean movie update from the body. Every field is type-checked; unknown keys are ignored.
function movieInput(b, partial) {
  const out = {};
  const need = (k) => !partial || b[k] !== undefined;
  if (need('title')) {
    if (!isStr(b.title) || b.title.trim().length < 1 || b.title.length > 80) return 'Title should be 1 to 80 characters';
    out.title = b.title;
  }
  if (need('description')) {
    if (!isStr(b.description) || b.description.trim().length < 10 || b.description.length > 1200) return 'Description should be 10 to 1200 characters';
    out.description = b.description;
  }
  if (need('genres')) {
    if (!Array.isArray(b.genres) || b.genres.length < 1 || b.genres.length > 3 || !b.genres.every((g) => GENRES.includes(g))) return 'Pick one to three genres';
    out.genres = [...new Set(b.genres)];
  }
  if (need('durationMin')) {
    const d = Number(b.durationMin);
    if (typeof b.durationMin === 'object' || !Number.isInteger(d) || d < 40 || d > 240) return 'Running time should be 40 to 240 minutes';
    out.durationMin = d;
  }
  if (b.tagline !== undefined) {
    if (!isStr(b.tagline) || b.tagline.length > 120) return 'Tagline is too long';
    out.tagline = b.tagline;
  }
  if (b.certificate !== undefined) {
    if (!CERTS.includes(b.certificate)) return 'Unknown certificate';
    out.certificate = b.certificate;
  }
  for (const k of ['language', 'director']) {
    if (b[k] !== undefined) {
      if (!isStr(b[k]) || b[k].length > 60) return `${k} is too long`;
      out[k] = b[k];
    }
  }
  if (b.cast !== undefined) {
    if (!Array.isArray(b.cast) || b.cast.length > 12 || !b.cast.every((c) => isStr(c) && c.length <= 60)) return 'Cast should be up to 12 names';
    out.cast = b.cast.map((c) => c.trim()).filter(Boolean);
  }
  if (b.releaseDate !== undefined && b.releaseDate !== null && b.releaseDate !== '') {
    if (!isDay(b.releaseDate)) return 'Release date should look like 2026-12-01';
    out.releaseDate = new Date(b.releaseDate);
  }
  if (b.posterUrl !== undefined) {
    // a plain https link: a host, then only URL-safe characters. No quotes, brackets, backslashes or
    // spaces, so it cannot break out of the CSS url("...") the film page puts it in
    if (!isStr(b.posterUrl) || b.posterUrl.length > 400 || (b.posterUrl && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(:\d{2,5})?\/[A-Za-z0-9\-._~%/+&=?#:@,!]*$/i.test(b.posterUrl))) return 'Poster should be an https image link';
    out.posterUrl = b.posterUrl;
  }
  if (b.palette !== undefined) {
    const p = b.palette;
    if (!p || typeof p !== 'object' || Array.isArray(p) || !['bg', 'ink', 'accent'].every((k) => isStr(p[k]) && HEX.test(p[k]))) return 'Poster colours should be hex like #1c1a18';
    out.palette = { bg: p.bg, ink: p.ink, accent: p.accent };
  }
  if (b.motif !== undefined) {
    if (!MOTIFS.includes(b.motif)) return 'Unknown poster motif';
    out.motif = b.motif;
  }
  if (b.active !== undefined) {
    if (typeof b.active !== 'boolean') return 'Active should be true or false';
    out.active = b.active;
  }
  return out;
}

r.get('/movies', async (req, res) => {
  const movies = await Movie.find().sort({ active: -1, releaseDate: -1 }).lean();
  const counts = await Showtime.aggregate([
    { $match: { cancelled: false, startsAt: { $gte: new Date() } } },
    { $group: { _id: '$movie', n: { $sum: 1 } } },
  ]);
  const m = new Map(counts.map((c) => [c._id.toString(), c.n]));
  res.json(movies.map((x) => ({ ...x, upcoming: m.get(x._id.toString()) || 0 })));
});

r.post('/movies', async (req, res) => {
  const input = movieInput(req.body || {}, false);
  if (typeof input === 'string') return bad(res, input);
  res.status(201).json(await Movie.create(input));
});

r.put('/movies/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const input = movieInput(req.body || {}, true);
  if (typeof input === 'string') return bad(res, input);
  const movie = await Movie.findById(req.params.id);
  if (!movie) return bad(res, 'Not found', 404);
  if (input.durationMin && input.durationMin !== movie.durationMin && (await Showtime.exists({ movie: movie._id, cancelled: false, startsAt: { $gte: new Date() } }))) {
    return bad(res, 'Running time cannot change while shows are scheduled. Cancel them first', 409);
  }
  Object.assign(movie, input);
  await movie.save();
  res.json(movie);
});

// A movie with live bookings cannot be removed. One with past bookings is archived so reports stay intact.
r.delete('/movies/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const movie = await Movie.findById(req.params.id);
  if (!movie) return bad(res, 'Not found', 404);
  const shows = await Showtime.find({ movie: movie._id }).select('_id startsAt cancelled').lean();
  const future = shows.filter((s) => !s.cancelled && s.startsAt > new Date()).map((s) => s._id);
  if (await Reservation.exists({ showtime: { $in: future }, status: 'confirmed' })) {
    return bad(res, 'This movie has upcoming bookings. Cancel its shows first', 409);
  }
  if (await Reservation.exists({ showtime: { $in: shows.map((s) => s._id) } })) {
    movie.active = false;
    await movie.save();
    await Showtime.updateMany({ _id: { $in: future } }, { cancelled: true });
    return res.json({ archived: true });
  }
  await Showtime.deleteMany({ movie: movie._id });
  await movie.deleteOne();
  res.json({ deleted: true });
});

/* ---------------- showtimes ---------------- */

r.get('/showtimes', async (req, res) => {
  const day = req.query.date ?? todayIST();
  if (!isDay(day)) return bad(res, 'Date should look like 2026-12-01');
  const [a, b] = dayBounds(day);
  const shows = await Showtime.find({ startsAt: { $gte: a, $lt: b } }).sort({ startsAt: 1 }).populate('movie', 'title durationMin palette').populate('screen', 'name rows').lean();
  const holds = await SeatHold.aggregate([{ $match: { showtime: { $in: shows.map((s) => s._id) } } }, { $group: { _id: '$showtime', n: { $sum: 1 } } }]);
  const hm = new Map(holds.map((h) => [h._id.toString(), h.n]));
  const revenue = await Reservation.aggregate([
    { $match: { showtime: { $in: shows.map((s) => s._id) }, status: 'confirmed' } },
    { $group: { _id: '$showtime', n: { $sum: '$total' } } },
  ]);
  const rm = new Map(revenue.map((h) => [h._id.toString(), h.n]));
  res.json(
    shows.map((s) => ({
      ...s,
      screen: { _id: s.screen._id, name: s.screen.name },
      capacity: s.screen.rows.reduce((n, x) => n + x.seats, 0),
      booked: hm.get(s._id.toString()) || 0,
      revenue: rm.get(s._id.toString()) || 0,
    }))
  );
});

function priceInput(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'Set the seat prices';
  const out = {};
  for (const [k, max] of [['standard', 2000], ['premium', 2000], ['recliner', 3000]]) {
    const v = Number(p[k]);
    if (typeof p[k] === 'object' || !Number.isInteger(v) || v < 50 || v > max) return `${k} price should be ₹50 to ₹${max}`;
    out[k] = v;
  }
  return out;
}

/*
  The overlap check and the insert must not interleave, or two admins clicking at once both pass
  the check. Each screen gets its own queue, so schedule changes to one screen happen one at a time.
  (One API process. With several, swap this for a lock document in MongoDB.)
*/
const queues = new Map();
function onScreen(screenId, work) {
  const key = String(screenId);
  const run = (queues.get(key) || Promise.resolve()).then(work, work);
  queues.set(key, run.catch(() => {}));
  run.finally(() => queues.get(key) === run && queues.delete(key));
  return run;
}

// Two shows overlap on a screen if one starts before the other ends plus turnover time
async function clash(screenId, startsAt, endsAt, ignoreId) {
  const pad = TURNOVER_MIN * 60_000;
  return Showtime.findOne({
    screen: screenId,
    cancelled: false,
    _id: { $ne: ignoreId },
    startsAt: { $lt: new Date(endsAt.getTime() + pad) },
    endsAt: { $gt: new Date(startsAt.getTime() - pad) },
  }).populate('movie', 'title');
}

r.post('/showtimes', async (req, res) => {
  const { movieId, screenId, startsAt, format = '2D', prices } = req.body || {};
  if (!isId(movieId) || !isId(screenId)) return bad(res, 'Pick a movie and a screen');
  if (!isStr(startsAt) || startsAt.length > 40 || Number.isNaN(Date.parse(startsAt))) return bad(res, 'Pick a start time');
  if (!['2D', '3D', 'IMAX'].includes(format)) return bad(res, 'Unknown format');
  const p = priceInput(prices);
  if (typeof p === 'string') return bad(res, p);
  const [movie, screen] = await Promise.all([Movie.findById(movieId), Screen.findById(screenId)]);
  if (!movie || !movie.active) return bad(res, 'Movie not found', 404);
  if (!screen) return bad(res, 'Screen not found', 404);
  const start = new Date(startsAt);
  if (start < new Date()) return bad(res, 'A show cannot start in the past');
  if (start > new Date(Date.now() + 90 * 86_400_000)) return bad(res, 'Shows can be scheduled up to 90 days ahead');
  const end = new Date(start.getTime() + movie.durationMin * 60_000);
  const result = await onScreen(screen._id, async () => {
    const hit = await clash(screen._id, start, end);
    if (hit) return { hit };
    return { show: await Showtime.create({ movie: movie._id, screen: screen._id, startsAt: start, endsAt: end, format, prices: p }) };
  });
  if (result.hit) {
    const t = result.hit.startsAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
    return bad(res, `${screen.name} is busy: ${result.hit.movie?.title || 'another show'} at ${t}. Leave ${TURNOVER_MIN} minutes between shows`, 409);
  }
  res.status(201).json(result.show);
});

r.put('/showtimes/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const show = await Showtime.findById(req.params.id).populate('movie');
  if (!show || show.cancelled) return bad(res, 'Not found', 404);
  const booked = await SeatHold.exists({ showtime: show._id });
  const { startsAt, prices, format } = req.body || {};
  if (startsAt !== undefined) {
    if (booked) return bad(res, 'People have booked this show, so its time cannot move', 409);
    if (!isStr(startsAt) || Number.isNaN(Date.parse(startsAt))) return bad(res, 'Pick a start time');
    const start = new Date(startsAt);
    if (start < new Date()) return bad(res, 'A show cannot start in the past');
    const end = new Date(start.getTime() + show.movie.durationMin * 60_000);
    const moved = await onScreen(show.screen, async () => {
      if (await clash(show.screen, start, end, show._id)) return false;
      await Showtime.updateOne({ _id: show._id }, { startsAt: start, endsAt: end });
      return true;
    });
    if (!moved) return bad(res, 'That time overlaps another show on this screen', 409);
    show.startsAt = start;
    show.endsAt = end;
  }
  if (prices !== undefined) {
    const p = priceInput(prices);
    if (typeof p === 'string') return bad(res, p);
    show.prices = p; // existing reservations keep the price they paid
  }
  if (format !== undefined) {
    if (!['2D', '3D', 'IMAX'].includes(format)) return bad(res, 'Unknown format');
    show.format = format;
  }
  await show.save();
  res.json(show);
});

// Cancelling a show cancels every reservation on it and frees the seats
r.delete('/showtimes/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const show = await Showtime.findById(req.params.id);
  if (!show || show.cancelled) return bad(res, 'Not found', 404);
  if (show.startsAt < new Date()) return bad(res, 'This show has already started');
  const list = await Reservation.find({ showtime: show._id, status: 'confirmed' });
  for (const resv of list) await cancel(resv, { force: true });
  show.cancelled = true;
  await show.save();
  res.json({ cancelled: true, refunded: list.length });
});

r.get('/screens', async (req, res) => res.json(await Screen.find().lean()));

/* ---------------- reservations ---------------- */

r.get('/reservations', async (req, res) => {
  const { status, movie, date, page = '1' } = req.query;
  const filter = {};
  if (status !== undefined) {
    if (!['confirmed', 'cancelled'].includes(status)) return bad(res, 'Unknown status');
    filter.status = status;
  }
  const showFilter = {};
  if (movie !== undefined) {
    if (!isId(movie)) return bad(res, 'Unknown movie');
    showFilter.movie = oid(movie);
  }
  if (date !== undefined) {
    if (!isDay(date)) return bad(res, 'Date should look like 2026-12-01');
    const [a, b] = dayBounds(date);
    showFilter.startsAt = { $gte: a, $lt: b };
  }
  if (Object.keys(showFilter).length) filter.showtime = { $in: await Showtime.find(showFilter).distinct('_id') };
  const pg = Math.max(1, Math.min(500, parseInt(page, 10) || 1));
  const per = 25;
  const [items, total] = await Promise.all([
    Reservation.find(filter)
      .sort({ createdAt: -1 })
      .skip((pg - 1) * per)
      .limit(per)
      .populate('user', 'name email')
      .populate({ path: 'showtime', select: 'startsAt movie screen', populate: [{ path: 'movie', select: 'title' }, { path: 'screen', select: 'name' }] })
      .lean(),
    Reservation.countDocuments(filter),
  ]);
  res.json({ items, total, page: pg, pages: Math.max(1, Math.ceil(total / per)) });
});

/* ---------------- people ---------------- */

r.get('/users', async (req, res) => {
  const users = await User.find().sort({ role: 1, createdAt: -1 }).limit(500).lean();
  const counts = await Reservation.aggregate([{ $match: { status: 'confirmed' } }, { $group: { _id: '$user', n: { $sum: 1 }, spent: { $sum: '$total' } } }]);
  const m = new Map(counts.map((c) => [c._id.toString(), c]));
  res.json(users.map((u) => ({ ...u, bookings: m.get(u._id.toString())?.n || 0, spent: m.get(u._id.toString())?.spent || 0 })));
});

r.put('/users/:id/role', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const { role } = req.body || {};
  if (!['user', 'admin'].includes(role)) return bad(res, 'Role should be user or admin');
  if (req.params.id === req.user._id.toString()) return bad(res, 'You cannot change your own role');
  const user = await User.findByIdAndUpdate(req.params.id, { role }, { returnDocument: 'after' });
  if (!user) return bad(res, 'Not found', 404);
  res.json(user);
});

export default r;
