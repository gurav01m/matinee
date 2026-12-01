import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { User, Movie, Screen, Showtime, Reservation, SeatHold, TURNOVER_MIN } from './models.js';

export async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@matinee.in').toLowerCase();
  if (await User.exists({ email })) return;
  // an upsert, so two processes starting at once cannot both create the admin
  const res = await User.updateOne(
    { email },
    { $setOnInsert: { name: 'Matinee Admin', email, role: 'admin', password: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin12345', 10) } },
    { upsert: true }
  );
  if (res.upsertedCount) console.log(`Created admin ${email}`);
}

// a small seeded random, so the demo looks the same every time
let seed = 20261201;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const between = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const SCREENS = [
  {
    name: 'Screen 1',
    rows: [
      ...['A', 'B'].map((label) => ({ label, seats: 14, type: 'standard', aisleAfter: [3, 11] })),
      ...['C', 'D', 'E', 'F', 'G', 'H'].map((label) => ({ label, seats: 18, type: 'standard', aisleAfter: [4, 14] })),
      ...['J', 'K'].map((label) => ({ label, seats: 18, type: 'premium', aisleAfter: [4, 14] })),
      { label: 'L', seats: 10, type: 'recliner', aisleAfter: [5] },
    ],
  },
  {
    name: 'Screen 2',
    rows: [
      ...['A', 'B', 'C', 'D', 'E', 'F'].map((label) => ({ label, seats: 14, type: 'standard', aisleAfter: [3, 11] })),
      ...['G', 'H'].map((label) => ({ label, seats: 14, type: 'premium', aisleAfter: [3, 11] })),
      { label: 'J', seats: 8, type: 'recliner', aisleAfter: [4] },
    ],
  },
  {
    name: 'Studio',
    rows: [
      ...['A', 'B', 'C', 'D', 'E'].map((label) => ({ label, seats: 12, type: 'standard', aisleAfter: [6] })),
      { label: 'F', seats: 8, type: 'recliner', aisleAfter: [4] },
    ],
  },
];

// Every film here is made up for the demo
const MOVIES = [
  {
    title: 'Monsoon Letters', tagline: 'Some letters take forty years to arrive',
    description: 'A retired postman in Kochi finds a sack of undelivered letters from the 1984 floods and sets out to hand each one over, house by house, to people who have long since moved on.',
    genres: ['Drama', 'Romance'], durationMin: 138, certificate: 'U', language: 'Malayalam', director: 'Treesa Kuruvilla',
    cast: ['Benny Chacko', 'Ammu Varkey', 'Jomon Pallath'], palette: { bg: '#1f3a3d', ink: '#f2ead8', accent: '#e9a23b' }, motif: 'wave', rel: -24,
  },
  {
    title: 'The Last Local', tagline: '11:52 from Churchgate. Nobody gets off',
    description: 'On the final train of the night, a ticket checker notices the same seven passengers have been riding the loop since 1993. A slow-burn thriller set entirely on Mumbai’s Western line.',
    genres: ['Thriller', 'Mystery'], durationMin: 124, certificate: 'UA', language: 'Hindi', director: 'Vikram Sethi',
    cast: ['Harsh Lamba', 'Noor Fatehpuri', 'Ketan Dholakia'], palette: { bg: '#141820', ink: '#e8ecf2', accent: '#f2c14e' }, motif: 'bars', rel: -10,
  },
  {
    title: 'Kite Season', tagline: 'Fourteen boys. One roof. Makar Sankranti',
    description: 'In the old city of Ahmedabad, a rooftop kite war between two rival pols turns into a summer of first loves, broken manja and a grandmother who refuses to lose.',
    genres: ['Comedy', 'Family'], durationMin: 116, certificate: 'U', language: 'Gujarati', director: 'Nehal Shah',
    cast: ['Jigar Vyas', 'Hetal Trivedi', 'Ba Kokila Parmar'], palette: { bg: '#f1e4c8', ink: '#2a1d14', accent: '#d2462f' }, motif: 'sun', rel: -3,
  },
  {
    title: 'Orbit 9', tagline: 'Signal lost at 400 km',
    description: 'Two engineers at ISRO’s tracking station in Bengaluru have nine minutes to talk a stranded crew through a manual re-entry, using nothing but voice and an ageing radio dish.',
    genres: ['Sci-fi', 'Thriller'], durationMin: 142, certificate: 'UA', language: 'English', director: 'Meenakshi Raghavan',
    cast: ['Tara Iyengar', 'Dev Anand Rao', 'Suresh Chakki'], palette: { bg: '#0b0e1a', ink: '#dfe6ff', accent: '#7fb2ff' }, motif: 'rings', rel: -1,
  },
  {
    title: 'Dabba', tagline: 'Two hundred lunches. One wrong address',
    description: 'After twenty-two years without a single late lunch, a Dadar dabbawala is told to train his replacement: a delivery app’s operations manager who has never carried anything heavier than a phone.',
    genres: ['Drama', 'Comedy'], durationMin: 108, certificate: 'U', language: 'Hindi', director: 'Sameer Kulkarni',
    cast: ['Vasant Mhatre', 'Rhea Dsouza', 'Prabhakar Shinde'], palette: { bg: '#e9dcc6', ink: '#25201a', accent: '#2f6f5e' }, motif: 'grid', rel: -38,
  },
  {
    title: 'Neelakurinji', tagline: 'Blooms once in twelve years',
    description: 'A botanist returns to the Munnar hills for the flower that bloomed the year her father vanished. A quiet mystery about memory, tea estates and the stories families tell.',
    genres: ['Mystery', 'Drama'], durationMin: 131, certificate: 'UA', language: 'Tamil', director: 'Lakshmi Ramaswamy',
    cast: ['Kavitha Selvan', 'Arul Prakasam', 'Janaki Murthy'], palette: { bg: '#2b2340', ink: '#efe7fa', accent: '#b99cf0' }, motif: 'dots', rel: -17,
  },
  {
    title: 'Ghost Lights of Banni', tagline: 'Do not follow the lights',
    description: 'A team of wildlife filmmakers camping in Kutch’s Banni grasslands start seeing the chir batti, the ghost lights locals warn about. Then their guide stops coming back.',
    genres: ['Horror', 'Thriller'], durationMin: 112, certificate: 'A', language: 'Hindi', director: 'Ronak Bhatt',
    cast: ['Ira Sodha', 'Mohit Jadeja', 'Lakhubhai Rabari'], palette: { bg: '#0e1210', ink: '#d6e6d0', accent: '#a8f07a' }, motif: 'moon', rel: -6,
  },
  {
    title: 'Projectionist', tagline: 'The last single screen in Lucknow',
    description: 'A documentary that spends one final year inside a 1950s single-screen cinema, with the projectionist who has threaded every reel since he was fourteen.',
    genres: ['Documentary'], durationMin: 94, certificate: 'U', language: 'Hindi', director: 'Farah Siddiqui',
    cast: ['Abdul Rasheed'], palette: { bg: '#1c1a18', ink: '#efe9de', accent: '#f0b44c' }, motif: 'beam', rel: -45,
  },
  {
    title: 'Gappu and the Comet', tagline: 'The whole village looks up',
    description: 'When a comet lands in the mango orchard, a seven-year-old and his grandfather’s scooter are the only things standing between the village and a very confused alien.',
    genres: ['Animation', 'Family'], durationMin: 96, certificate: 'U', language: 'Hindi', director: 'Ashok Pandit Rao',
    cast: ['Voice: Mini Sabharwal', 'Voice: Gopal Tiwari'], palette: { bg: '#ffd8a8', ink: '#2b1b0e', accent: '#e4572e' }, motif: 'sun', rel: -14,
  },
  {
    title: 'Raag Malhar', tagline: 'Sing it and the rain will come',
    description: 'A Hindustani music student from Gwalior enters a Mumbai reality show to pay off her family’s debt, and has to decide how much of her gharana she is willing to sell.',
    genres: ['Musical', 'Drama'], durationMin: 149, certificate: 'U', language: 'Hindi', director: 'Rudrani Joshi',
    cast: ['Sarika Pandit', 'Om Prakash Gwaliori', 'Leela Deshmukh'], palette: { bg: '#3a1418', ink: '#f7e3d4', accent: '#f0a45b' }, motif: 'wave', rel: 0,
  },
  {
    title: 'Highway 44', tagline: 'Srinagar to Kanyakumari in one truck',
    description: 'A trucker with a tired heart and his estranged daughter drive the length of the country to deliver a single crate, arguing in four languages along the way.',
    genres: ['Action', 'Drama'], durationMin: 155, certificate: 'UA', language: 'Hindi', director: 'Gurpreet Sandhu',
    cast: ['Balwant Grewal', 'Simran Kalra', 'Mani Thevar'], palette: { bg: '#2a1f14', ink: '#f4e7d3', accent: '#e07b39' }, motif: 'bars', rel: -8,
  },
  {
    title: 'Paper Boats', tagline: 'A short summer in Shillong',
    description: 'Three cousins, one inherited bakery and a rainy season that refuses to end. A warm, small film about the summer everyone grew up a little.',
    genres: ['Comedy', 'Romance'], durationMin: 104, certificate: 'U', language: 'English', director: 'Dominic Sangma',
    cast: ['Ibakordor Lyngdoh', 'Sophie Marak', 'Kyrshan Nongrum'], palette: { bg: '#dbe7e4', ink: '#1b2a2a', accent: '#2b7a78' }, motif: 'dots', rel: 4,
  },
];

const FIRST = ['Aarav', 'Riya', 'Kabir', 'Ananya', 'Vihaan', 'Ishita', 'Arjun', 'Meera', 'Rohan', 'Sneha', 'Aditya', 'Pooja', 'Siddharth', 'Neha', 'Karan', 'Tanvi', 'Yash', 'Aditi', 'Nikhil', 'Kavya', 'Rahul', 'Shreya', 'Varun', 'Divya', 'Harsh', 'Nandini', 'Manav', 'Priya', 'Omkar', 'Sana', 'Dev', 'Ira', 'Aman', 'Zoya', 'Pranav', 'Gauri', 'Kunal', 'Anika', 'Tejas', 'Mehak'];
const LAST = ['Sharma', 'Patel', 'Iyer', 'Reddy', 'Nair', 'Gupta', 'Kulkarni', 'Das', 'Mehta', 'Joshi', 'Khan', 'Verma', 'Rao', 'Banerjee', 'Singh', 'Chopra', 'Pillai', 'Desai', 'Bose', 'Malhotra'];

const istDate = (offsetDays, hh, mm) => {
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const base = new Date(`${today}T00:00:00+05:30`);
  return new Date(base.getTime() + offsetDays * 86_400_000 + (hh * 60 + mm) * 60_000);
};
const used = new Set();
const code = () => {
  let c;
  do c = 'MT' + crypto.randomBytes(4).toString('hex').toUpperCase();
  while (used.has(c));
  used.add(c);
  return c;
};

export async function seedDemo() {
  if (await Movie.exists({})) return;
  console.log('Loading demo data…');
  seed = 20261201;
  const screens = await Screen.insertMany(SCREENS);
  const movies = await Movie.insertMany(MOVIES.map(({ rel, ...m }) => ({ ...m, releaseDate: istDate(rel, 0, 0) })));
  // popularity drives how full the shows get
  const pop = new Map(movies.map((m, i) => [m._id.toString(), [0.72, 0.86, 0.62, 0.9, 0.55, 0.6, 0.7, 0.32, 0.58, 0.8, 0.66, 0.5][i]]));

  const hash = await bcrypt.hash('demo12345', 10);
  const users = await User.insertMany(
    FIRST.map((f, i) => ({
      name: `${f} ${LAST[i % LAST.length]}`,
      email: i === 0 ? 'riya@example.com' : `${f.toLowerCase()}.${LAST[i % LAST.length].toLowerCase()}@example.com`,
      phone: `98${String(20000000 + i * 7919).slice(0, 8)}`,
      password: hash,
      createdAt: istDate(-between(20, 120), 10, 0),
    })).map((u, i) => (i === 0 ? { ...u, name: 'Riya Sharma' } : u))
  );

  // Schedule: each screen runs back to back from late morning, with turnover time between shows
  const shows = [];
  for (let d = -30; d <= 7; d++) {
    screens.forEach((sc, si) => {
      let t = istDate(d, 9 + si, si * 15 + 30).getTime();
      const dayEnd = istDate(d, 23, 15).getTime();
      let k = 0;
      while (t < dayEnd) {
        // released movies only, rotated so each screen has a mix
        const live = movies.filter((m) => m.releaseDate.getTime() <= istDate(d, 23, 59).getTime());
        const m = live[(d * 7 + si * 3 + k * 5 + 1000) % live.length];
        const start = new Date(t);
        const end = new Date(t + m.durationMin * 60_000);
        const hour = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(start));
        const weekend = [0, 6].includes(new Date(start.getTime() + 5.5 * 3_600_000).getUTCDay());
        const lift = (hour >= 18 ? 40 : 0) + (weekend ? 30 : 0) + (si === 0 ? 20 : 0);
        shows.push({
          movie: m._id, screen: sc._id, startsAt: start, endsAt: end,
          format: si === 0 && m.genres.includes('Sci-fi') ? 'IMAX' : si === 0 && k % 3 === 1 ? '3D' : '2D',
          prices: { standard: 180 + lift, premium: 290 + lift, recliner: 540 + lift },
          _hour: hour, _weekend: weekend, _day: d,
        });
        const next = end.getTime() + TURNOVER_MIN * 60_000;
        t = Math.ceil(next / (15 * 60_000)) * 15 * 60_000;
        k++;
      }
    });
  }
  const saved = await Showtime.insertMany(shows.map(({ _hour, _weekend, _day, ...s }) => s));

  // Reservations: realistic fill, groups sitting together, back and middle rows first
  const now = Date.now();
  const resvs = [];
  const holds = [];
  saved.forEach((show, i) => {
    const meta = shows[i];
    const sc = screens.find((s) => s._id.equals(show.screen));
    let fill = pop.get(show.movie.toString()) * (meta._hour >= 18 ? 1.05 : meta._hour < 13 ? 0.55 : 0.8) * (meta._weekend ? 1.15 : 0.9);
    if (meta._day > 0) fill *= Math.max(0.08, 0.55 - meta._day * 0.07);
    else if (meta._day === 0) fill *= 0.75;
    fill = Math.min(0.97, fill * (0.75 + rnd() * 0.45));
    const capacity = sc.rows.reduce((n, r) => n + r.seats, 0);
    let target = Math.round(capacity * fill);
    const free = new Map(sc.rows.map((r) => [r.label, Array.from({ length: r.seats }, (_, j) => j + 1)]));
    // preferred rows: recliners, then premium, then the middle of the standard block
    const order = [...sc.rows].sort((a, b) => {
      const w = (r) => ({ recliner: 3, premium: 2.2, standard: 1 })[r.type] + (sc.rows.indexOf(r) / sc.rows.length) * 0.9 + rnd() * 0.8;
      return w(b) - w(a);
    });
    let guard = 0;
    while (target > 0 && guard++ < 200) {
      const size = Math.min(target, pick([1, 2, 2, 2, 2, 3, 3, 4, 4, 5, 6]));
      // a group sits together: find a run of free seats next to each other
      const runs = (label) => {
        const f = free.get(label);
        const out = [];
        for (let i = 0; i + size <= f.length; i++) if (f[i + size - 1] - f[i] === size - 1) out.push(i);
        return out;
      };
      const row = order.find((r) => runs(r.label).length && rnd() < 0.7) || order.find((r) => runs(r.label).length);
      if (!row) {
        guard += 20;
        continue;
      }
      const seatsFree = free.get(row.label);
      const taken = seatsFree.splice(pick(runs(row.label)), size);
      // the demo moviegoer only gets the bookings made for her below
      const user = users[1 + Math.floor(rnd() * (users.length - 1))];
      let createdAt = new Date(show.startsAt.getTime() - between(1, 120) * 3_600_000 - between(0, 59) * 60_000);
      if (createdAt.getTime() > now) createdAt = new Date(now - between(10, 5 * 24 * 60) * 60_000);
      const lines = taken.map((n) => ({ code: `${row.label}${n}`, type: row.type, price: show.prices[row.type] }));
      const cancelled = show.startsAt.getTime() < now && rnd() < 0.06;
      const _id = new mongoose.Types.ObjectId();
      resvs.push({
        _id, code: code(), user: user._id, showtime: show._id, seats: lines, total: lines.reduce((n, l) => n + l.price, 0),
        status: cancelled ? 'cancelled' : 'confirmed', cancelledAt: cancelled ? new Date(createdAt.getTime() + 3_600_000) : undefined,
        createdAt, updatedAt: createdAt,
      });
      if (!cancelled) for (const l of lines) holds.push({ showtime: show._id, seat: l.code, reservation: _id });
      target -= size;
    }
  });
  // Riya gets two upcoming and three past bookings so the demo account has something to show
  const riya = users[0];
  const soon = saved.filter((s, i) => shows[i]._day >= 1 && shows[i]._day <= 3).slice(0, 40);
  const watched = saved.filter((s, i) => shows[i]._day <= -2 && shows[i]._hour >= 18);
  for (const s of [soon[2], soon[17], watched[watched.length - 3], watched[watched.length - 20], watched[watched.length - 41]].filter(Boolean)) {
    const takenSet = new Set(holds.filter((h) => h.showtime.equals(s._id)).map((h) => h.seat));
    const sc = screens.find((x) => x._id.equals(s.screen));
    const row = sc.rows.find((r) => r.type === 'premium') || sc.rows[sc.rows.length - 2];
    const seats = [];
    for (let n = 6; n <= row.seats && seats.length < 2; n++) if (!takenSet.has(`${row.label}${n}`)) seats.push(`${row.label}${n}`);
    const _id = new mongoose.Types.ObjectId();
    const lines = seats.map((c) => ({ code: c, type: row.type, price: s.prices[row.type] }));
    const createdAt = new Date(Math.min(now - 26 * 3_600_000, s.startsAt.getTime() - 30 * 3_600_000));
    resvs.push({ _id, code: code(), user: riya._id, showtime: s._id, seats: lines, total: lines.reduce((n, l) => n + l.price, 0), status: 'confirmed', createdAt, updatedAt: createdAt });
    for (const c of seats) holds.push({ showtime: s._id, seat: c, reservation: _id });
  }
  await Reservation.insertMany(resvs, { timestamps: false });
  await SeatHold.insertMany(holds);
  console.log(`Demo data: ${movies.length} movies, ${saved.length} shows, ${resvs.length} reservations, ${holds.length} seats sold`);
}

// `npm run seed` wipes the database and loads the demo again
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { connect } = await import('./lib/db.js');
  await connect();
  if (process.argv.includes('--keep') === false) await mongoose.connection.db.dropDatabase();
  await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
  await ensureAdmin();
  await seedDemo();
  await mongoose.disconnect();
}
