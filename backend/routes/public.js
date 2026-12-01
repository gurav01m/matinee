import { Router } from 'express';
import { Movie, Showtime, GENRES, Screen, SeatHold } from '../models.js';
import { isId, isDay, isStr, dayBounds, todayIST, bad } from '../lib/auth.js';
import { takenSeats, BOOK_GRACE_MS } from '../lib/booking.js';

const r = Router();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bookableFrom = () => new Date(Date.now() - BOOK_GRACE_MS);

r.get('/genres', (req, res) => res.json(GENRES));

// Now showing: active movies, each with its next show and how many shows are coming up
r.get('/movies', async (req, res) => {
  const { q, genre, date } = req.query;
  const filter = { active: true };
  if (q !== undefined) {
    if (!isStr(q) || q.length > 60) return bad(res, 'Search is too long');
    if (q.trim()) filter.title = { $regex: escape(q.trim()), $options: 'i' };
  }
  if (genre !== undefined) {
    if (!GENRES.includes(genre)) return bad(res, 'Unknown genre');
    filter.genres = genre;
  }
  if (date !== undefined && !isDay(date)) return bad(res, 'Date should look like 2026-12-01');

  const movies = await Movie.find(filter).sort({ releaseDate: -1 }).lean();
  const showFilter = { movie: { $in: movies.map((m) => m._id) }, cancelled: false, startsAt: { $gte: bookableFrom() } };
  if (date) {
    const [a, b] = dayBounds(date);
    showFilter.startsAt = { $gte: new Date(Math.max(a, bookableFrom())), $lt: b };
  }
  const stats = await Showtime.aggregate([
    { $match: showFilter },
    { $sort: { startsAt: 1 } },
    { $group: { _id: '$movie', next: { $first: '$startsAt' }, nextId: { $first: '$_id' }, shows: { $sum: 1 }, from: { $min: '$prices.standard' } } },
  ]);
  const byId = new Map(stats.map((s) => [s._id.toString(), s]));
  let out = movies.map((m) => {
    const st = byId.get(m._id.toString());
    return { ...m, next: st?.next || null, nextId: st?.nextId || null, shows: st?.shows || 0, from: st?.from || null };
  });
  if (date) out = out.filter((m) => m.shows > 0);
  res.json(out);
});

r.get('/movies/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const movie = await Movie.findOne({ _id: req.params.id, active: true }).lean();
  if (!movie) return bad(res, 'Not found', 404);
  const shows = await Showtime.find({ movie: movie._id, cancelled: false, startsAt: { $gte: bookableFrom() } })
    .sort({ startsAt: 1 })
    .limit(80)
    .populate('screen', 'name rows')
    .lean({ virtuals: true });
  res.json({ movie, shows: await withFill(shows) });
});

// Days that have shows, for the date strip
r.get('/days', async (req, res) => {
  const days = await Showtime.aggregate([
    { $match: { cancelled: false, startsAt: { $gte: bookableFrom() } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$startsAt', timezone: '+05:30' } }, shows: { $sum: 1 } } },
    { $sort: { _id: 1 } },
    { $limit: 14 },
  ]);
  res.json({ today: todayIST(), days: days.map((d) => ({ day: d._id, shows: d.shows })) });
});

// Everything playing on one date, grouped by movie
r.get('/schedule', async (req, res) => {
  const day = req.query.date ?? todayIST();
  if (!isDay(day)) return bad(res, 'Date should look like 2026-12-01');
  const [a, b] = dayBounds(day);
  const shows = await Showtime.find({ cancelled: false, startsAt: { $gte: new Date(Math.max(a, bookableFrom())), $lt: b } })
    .sort({ startsAt: 1 })
    .populate({ path: 'movie', match: { active: true } })
    .populate('screen', 'name rows')
    .lean();
  const filled = await withFill(shows.filter((s) => s.movie));
  const groups = new Map();
  for (const s of filled) {
    const k = s.movie._id.toString();
    if (!groups.has(k)) groups.set(k, { movie: s.movie, shows: [] });
    const { movie, ...rest } = s;
    groups.get(k).shows.push(rest);
  }
  res.json({ date: day, movies: [...groups.values()] });
});

// One show with its seat map and which seats are taken
r.get('/showtimes/:id', async (req, res) => {
  if (!isId(req.params.id)) return bad(res, 'Not found', 404);
  const show = await Showtime.findOne({ _id: req.params.id, cancelled: false }).populate('movie').populate('screen').lean({ virtuals: true });
  if (!show || !show.movie?.active) return bad(res, 'Not found', 404);
  res.json({ ...show, taken: await takenSeats(show._id), open: show.startsAt.getTime() + BOOK_GRACE_MS > Date.now() });
});

r.get('/screens', async (req, res) => res.json(await Screen.find().lean()));

async function withFill(shows) {
  const counts = await SeatHold.aggregate([{ $match: { showtime: { $in: shows.map((s) => s._id) } } }, { $group: { _id: '$showtime', n: { $sum: 1 } } }]);
  const by = new Map(counts.map((c) => [c._id.toString(), c.n]));
  return shows.map((s) => {
    const capacity = s.screen.rows.reduce((n, row) => n + row.seats, 0);
    const { rows, ...screen } = s.screen;
    return { ...s, screen: { ...screen, capacity }, booked: by.get(s._id.toString()) || 0, capacity };
  });
}

export default r;
