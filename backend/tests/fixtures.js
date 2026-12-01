import { Movie, Screen, Showtime } from '../models.js';

let n = 0;
// A private hall and a show far in the future, so a track can book without touching demo data
export async function freshShow({ rows = [{ label: 'A', seats: 10, type: 'standard', aisleAfter: [] }], startsInMin = 60 * 24 * 30, prices } = {}) {
  n++;
  const movie = await Movie.findOne({ active: true });
  const screen = await Screen.create({ name: `Track hall ${n} ${Date.now()}`, rows });
  const startsAt = new Date(Date.now() + startsInMin * 60_000);
  const show = await Showtime.create({
    movie: movie._id,
    screen: screen._id,
    startsAt,
    endsAt: new Date(startsAt.getTime() + movie.durationMin * 60_000),
    prices: prices || { standard: 200, premium: 300, recliner: 500 },
  });
  return { show, screen, movie, id: show._id.toString() };
}
