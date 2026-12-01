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

// Real films with posters linked from Wikipedia. Synopses are our own short summaries
const MOVIES = [
  {"title": "Jawan", "tagline": "A man with a debt to settle takes on a broken system", "description": "A jailer leads a team of women on a string of daring hijacks to force the government to answer for the people it failed, and is pulled into a past he does not remember.", "genres": ["Action", "Thriller"], "durationMin": 169, "certificate": "UA", "language": "Hindi", "director": "Atlee", "cast": ["Shah Rukh Khan", "Nayanthara", "Vijay Sethupathi", "Deepika Padukone"], "releaseDate": "2023-09-07", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/3/39/Jawan_film_poster.jpg", "palette": {"bg": "#243e44", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Animal", "tagline": "A son who would do anything for his father", "description": "A volatile heir returns home after an attempt on his father's life and sets out to find who ordered it, at a growing cost to everyone around him.", "genres": ["Action", "Drama"], "durationMin": 201, "certificate": "A", "language": "Hindi", "director": "Sandeep Reddy Vanga", "cast": ["Ranbir Kapoor", "Anil Kapoor", "Bobby Deol", "Rashmika Mandanna"], "releaseDate": "2023-12-01", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/9/90/Animal_%282023_film%29_poster.jpg", "palette": {"bg": "#69665b", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "12th Fail", "tagline": "Restart, one more time", "description": "Based on a true story: a boy from a Chambal village who failed his school exams sets out for Delhi to crack the UPSC civil services exam, with no money and nothing to fall back on.", "genres": ["Drama"], "durationMin": 147, "certificate": "U", "language": "Hindi", "director": "Vidhu Vinod Chopra", "cast": ["Vikrant Massey", "Medha Shankr", "Anshumaan Pushkar"], "releaseDate": "2023-10-27", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/f/f2/12th_Fail_poster.jpeg", "palette": {"bg": "#754521", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Stree 2", "tagline": "Chanderi has a new problem", "description": "The friends from Chanderi are back when a headless terror starts taking the town's women, and they need the help of the ghost they once drove away.", "genres": ["Horror", "Comedy"], "durationMin": 147, "certificate": "UA", "language": "Hindi", "director": "Amar Kaushik", "cast": ["Rajkummar Rao", "Shraddha Kapoor", "Pankaj Tripathi", "Abhishek Banerjee"], "releaseDate": "2024-08-15", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/a/a1/Stree_2.jpg", "palette": {"bg": "#5c4253", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Laapataa Ladies", "tagline": "Two brides, one veil, a lot of confusion", "description": "On a crowded train in 2001, two newly married brides in identical veils get swapped, and a young husband walks home with the wrong one.", "genres": ["Comedy", "Drama"], "durationMin": 124, "certificate": "UA", "language": "Hindi", "director": "Kiran Rao", "cast": ["Nitanshi Goel", "Pratibha Ranta", "Sparsh Shrivastava", "Ravi Kishan"], "releaseDate": "2024-03-01", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/5/52/Laapataa_Ladies_poster.jpg", "palette": {"bg": "#7c654c", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "RRR", "tagline": "Fire and water, side by side", "description": "In 1920s India, two revolutionaries on opposite sides of the law become close friends without knowing the other's true mission.", "genres": ["Action", "Drama"], "durationMin": 187, "certificate": "UA", "language": "Telugu", "director": "S. S. Rajamouli", "cast": ["N. T. Rama Rao Jr.", "Ram Charan", "Alia Bhatt", "Ajay Devgn"], "releaseDate": "2022-03-25", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/d/d7/RRR_Poster.jpg", "palette": {"bg": "#463f3a", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Pushpa 2: The Rule", "tagline": "The red sandalwood king does not bow", "description": "Pushpa Raj now runs the red sandalwood trade, and his rise puts him head to head with a police officer who has sworn to bring him down.", "genres": ["Action", "Thriller"], "durationMin": 200, "certificate": "UA", "language": "Telugu", "director": "Sukumar", "cast": ["Allu Arjun", "Rashmika Mandanna", "Fahadh Faasil"], "releaseDate": "2024-12-05", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/1/11/Pushpa_2-_The_Rule.jpg", "palette": {"bg": "#899c9e", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Kalki 2898 AD", "tagline": "The future of Kashi, six thousand years on", "description": "In a ruined Kashi of the far future, a bounty hunter is drawn into the fight over a pregnant woman whose child could change the world.", "genres": ["Sci-fi", "Action"], "durationMin": 181, "certificate": "UA", "language": "Telugu", "director": "Nag Ashwin", "cast": ["Prabhas", "Amitabh Bachchan", "Deepika Padukone", "Kamal Haasan"], "releaseDate": "2024-06-27", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/4/4c/Kalki_2898_AD.jpg", "palette": {"bg": "#85745c", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Baahubali 2: The Conclusion", "tagline": "The answer to why Kattappa did it", "description": "The second half of the Mahishmati saga, telling how Amarendra Baahubali lost the throne and how his son came back to claim it.", "genres": ["Action", "Drama"], "durationMin": 167, "certificate": "UA", "language": "Telugu", "director": "S. S. Rajamouli", "cast": ["Prabhas", "Rana Daggubati", "Anushka Shetty", "Ramya Krishnan"], "releaseDate": "2017-04-28", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/9/93/Baahubali_2_The_Conclusion_poster.jpg", "palette": {"bg": "#5a4d3c", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Kantara", "tagline": "A legend of the forest", "description": "In a coastal Karnataka village, a defiant Kambala racer clashes with a forest officer while an old promise between a king and the local deity comes due.", "genres": ["Thriller", "Drama"], "durationMin": 148, "certificate": "UA", "language": "Kannada", "director": "Rishab Shetty", "cast": ["Rishab Shetty", "Sapthami Gowda", "Kishore"], "releaseDate": "2022-09-30", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/8/84/Kantara_poster.jpeg", "palette": {"bg": "#6e2c1a", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Manjummel Boys", "tagline": "Based on a true story from Guna Caves", "description": "A group of friends from Kochi on a trip to Kodaikanal face the unthinkable when one of them falls into a deep pit in the Guna Caves.", "genres": ["Thriller", "Drama"], "durationMin": 135, "certificate": "UA", "language": "Malayalam", "director": "Chidambaram", "cast": ["Soubin Shahir", "Sreenath Bhasi", "Balu Varghese"], "releaseDate": "2024-02-22", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/9/99/Manjummel_Boys_poster.jpg", "palette": {"bg": "#81876f", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Jailer", "tagline": "A retired jailer, one last time", "description": "A quiet retired jailer living with his family goes after an idol-smuggling gang when his police officer son goes missing.", "genres": ["Action", "Comedy"], "durationMin": 168, "certificate": "UA", "language": "Tamil", "director": "Nelson Dilipkumar", "cast": ["Rajinikanth", "Ramya Krishnan", "Vinayakan", "Mohanlal"], "releaseDate": "2023-08-10", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/c/cb/Jailer_2023_Tamil_film_poster.jpg", "palette": {"bg": "#5e656b", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Oppenheimer", "tagline": "The man who built the bomb", "description": "The story of J. Robert Oppenheimer, the physicist who led the Manhattan Project, and what came after the first atomic test.", "genres": ["Drama", "Thriller"], "durationMin": 180, "certificate": "UA", "language": "English", "director": "Christopher Nolan", "cast": ["Cillian Murphy", "Emily Blunt", "Robert Downey Jr.", "Matt Damon"], "releaseDate": "2023-07-21", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/4/4a/Oppenheimer_%28film%29.jpg", "palette": {"bg": "#63260e", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Interstellar", "tagline": "A crew goes through a wormhole to save humanity", "description": "With Earth failing, a former pilot leaves his children to lead a crew through a wormhole in search of a new home for humanity.", "genres": ["Sci-fi", "Drama"], "durationMin": 169, "certificate": "UA", "language": "English", "director": "Christopher Nolan", "cast": ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain"], "releaseDate": "2014-11-07", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/b/bc/Interstellar_film_poster.jpg", "palette": {"bg": "#919ca2", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
  {"title": "Dune: Part Two", "tagline": "Paul Atreides joins the Fremen", "description": "Paul Atreides unites with Chani and the Fremen of Arrakis to take revenge on the conspirators who destroyed his family.", "genres": ["Sci-fi", "Action"], "durationMin": 166, "certificate": "UA", "language": "English", "director": "Denis Villeneuve", "cast": ["Timothée Chalamet", "Zendaya", "Rebecca Ferguson", "Austin Butler"], "releaseDate": "2024-03-01", "posterUrl": "https://upload.wikimedia.org/wikipedia/en/5/52/Dune_Part_Two_poster.jpeg", "palette": {"bg": "#ab8d68", "ink": "#efe9de", "accent": "#f0b44c"}, "motif": "beam"},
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

const POP = [0.82, 0.74, 0.7, 0.86, 0.6, 0.78, 0.9, 0.72, 0.55, 0.58, 0.62, 0.76, 0.68, 0.5, 0.66];
const popularity = (movies) => new Map(movies.map((m) => [m._id.toString(), POP[MOVIES.findIndex((x) => x.title === m.title)] ?? 0.6]));

// Schedule for days [from, to] relative to today: each screen runs back to back from late
// morning, with turnover time between shows
function planShows(screens, movies, from, to) {
  const shows = [];
  for (let d = from; d <= to; d++) {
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
  return shows;
}

// Bookings for saved shows: realistic fill, groups sitting together, back and middle rows first
function fillShows(saved, shows, screens, users, pop) {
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
  return { resvs, holds };
}

/*
  Keeps a live demo alive: the seed schedules a week ahead once, so this adds the missing days
  (up to a week from today) with some bookings, every time the server starts and every 6 hours.
  Only the demo screens are touched; shows an admin added by hand are left alone.
*/
export async function topUpSchedule() {
  const screens = await Screen.find({ name: { $in: SCREENS.map((x) => x.name) } }).lean();
  if (screens.length !== SCREENS.length) return;
  screens.sort((a, b) => SCREENS.findIndex((x) => x.name === a.name) - SCREENS.findIndex((x) => x.name === b.name));
  const last = await Showtime.findOne({ screen: { $in: screens.map((x) => x._id) } }).sort({ startsAt: -1 }).lean();
  const today = new Date(`${new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+05:30`);
  const from = last ? Math.max(0, Math.floor((last.startsAt.getTime() + 5.5 * 3_600_000) / 86_400_000) - Math.floor((today.getTime() + 5.5 * 3_600_000) / 86_400_000) + 1) : 0;
  if (from > 7) return;
  const movies = await Movie.find({ active: true, title: { $in: MOVIES.map((m) => m.title) } });
  const users = await User.find({ email: /@example\.com$/ }).sort({ createdAt: 1 }).lean();
  if (!movies.length || users.length < 2) return;
  seed = Date.now() % 4294967296;
  // the demo moviegoer stays first, so random bookings never land on her
  users.sort((a, b) => (a.email === 'riya@example.com' ? -1 : b.email === 'riya@example.com' ? 1 : 0));
  const shows = planShows(screens, movies, from, 7);
  const saved = await Showtime.insertMany(shows.map(({ _hour, _weekend, _day, ...x }) => x));
  const { resvs, holds } = fillShows(saved, shows, screens, users, popularity(movies));
  await Reservation.insertMany(resvs, { timestamps: false });
  await SeatHold.insertMany(holds);
  console.log(`Schedule topped up: ${saved.length} shows for days +${from}..+7`);
}

export async function seedDemo() {
  if (await Movie.exists({})) return;
  console.log('Loading demo data…');
  seed = 20261201;
  const screens = await Screen.insertMany(SCREENS);
  const movies = await Movie.insertMany(MOVIES.map((m) => ({ ...m, releaseDate: new Date(`${m.releaseDate}T00:00:00+05:30`) })));
  // popularity drives how full the shows get
  const pop = popularity(movies);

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

  const shows = planShows(screens, movies, -30, 7);
  const saved = await Showtime.insertMany(shows.map(({ _hour, _weekend, _day, ...s }) => s));
  const now = Date.now();
  const { resvs, holds } = fillShows(saved, shows, screens, users, pop);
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
