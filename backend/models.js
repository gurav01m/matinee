import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

export const ROLES = ['user', 'admin'];
export const GENRES = ['Drama', 'Thriller', 'Comedy', 'Romance', 'Sci-fi', 'Action', 'Animation', 'Horror', 'Documentary', 'Mystery', 'Family', 'Musical'];
export const CERTS = ['U', 'UA', 'A'];
export const SEAT_TYPES = ['standard', 'premium', 'recliner'];
// a show is followed by 20 minutes for cleaning and the next audience walking in
export const TURNOVER_MIN = 20;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 15, default: '' },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'user' },
    // bumped on every password change, which signs out every older token
    tokenVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

const movieSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    tagline: { type: String, trim: true, maxlength: 120, default: '' },
    description: { type: String, required: true, trim: true, maxlength: 1200 },
    genres: {
      type: [{ type: String, enum: GENRES }],
      validate: { validator: (v) => v.length >= 1 && v.length <= 3, message: 'Pick one to three genres' },
    },
    durationMin: { type: Number, required: true, min: 40, max: 240 },
    certificate: { type: String, enum: CERTS, default: 'UA' },
    language: { type: String, trim: true, maxlength: 30, default: 'Hindi' },
    director: { type: String, trim: true, maxlength: 60, default: '' },
    cast: { type: [{ type: String, trim: true, maxlength: 60 }], default: [] },
    releaseDate: { type: Date },
    // an https image link, or empty to use the typeset poster drawn from `palette`
    posterUrl: { type: String, trim: true, maxlength: 400, default: '' },
    palette: {
      bg: { type: String, match: /^#[0-9a-f]{6}$/i, default: '#1c1a18' },
      ink: { type: String, match: /^#[0-9a-f]{6}$/i, default: '#efe9de' },
      accent: { type: String, match: /^#[0-9a-f]{6}$/i, default: '#f0b44c' },
    },
    motif: { type: String, enum: ['sun', 'rings', 'bars', 'grid', 'wave', 'moon', 'beam', 'dots'], default: 'sun' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// An auditorium. Each row has a letter, a seat count and a seat type; gaps mark the aisles.
const screenSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40, unique: true },
  rows: [
    {
      _id: false,
      label: { type: String, required: true, maxlength: 2 },
      seats: { type: Number, required: true, min: 1, max: 30 },
      type: { type: String, enum: SEAT_TYPES, default: 'standard' },
      aisleAfter: { type: [Number], default: [] },
    },
  ],
});
screenSchema.virtual('capacity').get(function () {
  return this.rows.reduce((n, r) => n + r.seats, 0);
});
screenSchema.set('toJSON', { virtuals: true });

const showtimeSchema = new Schema(
  {
    movie: { type: ObjectId, ref: 'Movie', required: true, index: true },
    screen: { type: ObjectId, ref: 'Screen', required: true },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true },
    format: { type: String, enum: ['2D', '3D', 'IMAX'], default: '2D' },
    prices: {
      standard: { type: Number, required: true, min: 50, max: 2000 },
      premium: { type: Number, required: true, min: 50, max: 2000 },
      recliner: { type: Number, required: true, min: 50, max: 3000 },
    },
    cancelled: { type: Boolean, default: false },
  },
  { timestamps: true }
);
showtimeSchema.index({ screen: 1, startsAt: 1 });

const reservationSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    showtime: { type: ObjectId, ref: 'Showtime', required: true, index: true },
    seats: [{ _id: false, code: String, type: { type: String, enum: SEAT_TYPES }, price: Number }],
    total: { type: Number, required: true },
    status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed', index: true },
    cancelledAt: Date,
  },
  { timestamps: true }
);

// One document per taken seat. The unique index is what makes double booking impossible:
// two people racing for F12 at the same show, only one insert can succeed.
const seatHoldSchema = new Schema({
  showtime: { type: ObjectId, ref: 'Showtime', required: true },
  seat: { type: String, required: true },
  reservation: { type: ObjectId, ref: 'Reservation', required: true, index: true },
});
seatHoldSchema.index({ showtime: 1, seat: 1 }, { unique: true });

export const User = model('User', userSchema);
export const Movie = model('Movie', movieSchema);
export const Screen = model('Screen', screenSchema);
export const Showtime = model('Showtime', showtimeSchema);
export const Reservation = model('Reservation', reservationSchema);
export const SeatHold = model('SeatHold', seatHoldSchema);

// All seat codes of a screen, like "F12", with their type
export function seatMap(screen) {
  const out = new Map();
  for (const r of screen.rows) for (let i = 1; i <= r.seats; i++) out.set(`${r.label}${i}`, r.type);
  return out;
}
