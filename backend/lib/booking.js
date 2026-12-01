import crypto from 'node:crypto';
import { Reservation, SeatHold, Showtime, seatMap } from '../models.js';

export class BookingError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const MAX_SEATS = 8;
// bookings close 10 minutes after the show starts; cancellations close 2 hours before
export const BOOK_GRACE_MS = 10 * 60_000;
export const CANCEL_CUTOFF_MS = 2 * 3_600_000;

const newCode = () => 'MT' + crypto.randomBytes(4).toString('hex').toUpperCase();

/*
  Reserve seats without overbooking.
  1. validate the seats against the screen layout
  2. write the reservation, then one SeatHold per seat; SeatHold has a unique (showtime, seat) index
  3. if any seat was taken in the meantime the insert fails, so we remove what we wrote and report the seats that clashed
  This holds even on a standalone MongoDB without transactions.
*/
export async function reserve({ userId, showtimeId, seats, now = new Date(), skipTimeCheck = false }) {
  const show = await Showtime.findById(showtimeId).populate('screen').populate('movie', 'title active');
  if (!show || show.cancelled || !show.movie?.active) throw new BookingError('This show is not available', 404);
  if (!skipTimeCheck && show.startsAt.getTime() + BOOK_GRACE_MS < now.getTime()) throw new BookingError('Booking for this show has closed');

  const unique = [...new Set(seats.map((s) => s.toUpperCase()))];
  if (!unique.length) throw new BookingError('Pick at least one seat');
  if (unique.length > MAX_SEATS) throw new BookingError(`You can book up to ${MAX_SEATS} seats at a time`);
  const layout = seatMap(show.screen);
  const unknown = unique.filter((s) => !layout.has(s));
  if (unknown.length) throw new BookingError(`These seats do not exist: ${unknown.join(', ')}`);

  const lines = unique.map((code) => ({ code, type: layout.get(code), price: show.prices[layout.get(code)] }));
  const total = lines.reduce((n, l) => n + l.price, 0);

  const resv = await Reservation.create({ code: newCode(), user: userId, showtime: show._id, seats: lines, total });
  try {
    await SeatHold.insertMany(unique.map((seat) => ({ showtime: show._id, seat, reservation: resv._id })), { ordered: true });
  } catch (err) {
    await SeatHold.deleteMany({ reservation: resv._id });
    await Reservation.deleteOne({ _id: resv._id });
    if (err.code === 11000 || err.writeErrors) {
      const taken = await SeatHold.find({ showtime: show._id, seat: { $in: unique } }).distinct('seat');
      throw new BookingError('Someone just took some of these seats. Pick others', 409, { taken });
    }
    throw err;
  }
  return resv;
}

export async function cancel(resv, { now = new Date(), force = false } = {}) {
  if (resv.status === 'cancelled') throw new BookingError('This reservation is already cancelled');
  const show = await Showtime.findById(resv.showtime);
  if (!force && show && show.startsAt.getTime() - CANCEL_CUTOFF_MS < now.getTime()) {
    throw new BookingError('Only upcoming reservations can be cancelled, up to 2 hours before the show');
  }
  // one atomic switch from confirmed to cancelled: if two cancels race, only one wins
  const done = await Reservation.findOneAndUpdate({ _id: resv._id, status: 'confirmed' }, { status: 'cancelled', cancelledAt: now }, { returnDocument: 'after' });
  if (!done) throw new BookingError('This reservation is already cancelled');
  await SeatHold.deleteMany({ reservation: resv._id });
  return done;
}

export async function takenSeats(showtimeId) {
  return SeatHold.find({ showtime: showtimeId }).distinct('seat');
}
