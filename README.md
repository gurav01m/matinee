# Matinee

A movie reservation system for a three-screen cinema. Moviegoers browse films by date, pick seats on the real seat map of the hall and keep their tickets in one place. Admins schedule films, run the showtimes and watch revenue and occupancy.

Built with MongoDB, Express, React and Node, with GSAP for motion.

**Live:** https://matinee-70in.onrender.com (free hosting, so the first visit after a quiet spell takes about a minute to wake up). Demo moviegoer: `riya@example.com` / `demo12345`

## Features

**Moviegoers**
- Sign up and log in (JWT)
- 15 real Bollywood, Tollywood, South Indian and Hollywood films with their posters (Jawan, Stree 2, RRR, Pushpa 2, Kalki 2898 AD, Oppenheimer and more)
- Browse films by genre or title, or see everything playing on a chosen date
- Seat picker like a box office: choose how many seats, then one tap picks that many seats together; hover shows the block and the price, switch to another showtime of the same day without going back
- Recliner, premium and standard sections with their prices, rows curved towards the screen, taken seats refreshed every 15 seconds, a sticky Book bar on phones
- Book up to 8 seats, get a ticket with a booking code
- See upcoming, watched and cancelled bookings; cancel up to 2 hours before the show

**Admins**
- Add, edit, archive and delete films with title, description, genres, running time and a poster (an https link, or a typeset poster drawn from colours and a motif)
- Schedule shows on a screen timeline. Overlaps are refused, with 20 minutes of turnover between shows. Cancelling a show cancels its bookings and frees the seats
- Reports: revenue, tickets sold, occupancy, cancellations, revenue per day and per film, capacity of upcoming shows
- All reservations with filters, and promote or demote other users to admin. The first admin comes from the seed

## How overbooking is prevented

Every sold seat is a `SeatHold` document with a unique index on `(showtime, seat)`. A booking writes the reservation, then its seat holds. If anyone took one of those seats a moment earlier, MongoDB rejects the insert, the booking is rolled back and the user is told which seats went. This works on a standalone MongoDB without transactions, and the test run fires ten bookings at one seat at the same moment to prove only one wins.

## Run it

Needs Node 20+ and MongoDB on `localhost:27017`.

```bash
npm run install:all
npm run seed        # demo data: 15 films, ~500 shows over 5 weeks, ~9.5k bookings
npm run api         # API on http://localhost:5080
npm run web         # site on http://localhost:5180
```

No MongoDB? `cd backend && npm run dev:memory` starts the API on an in-memory database with the demo loaded.

Demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@matinee.in | admin12345 |
| Moviegoer | riya@example.com | demo12345 |

Film details are real; synopses are our own short summaries. Posters are linked from Wikipedia (not stored in the repo) and shown for a non-commercial student demo. Users and bookings are made up.

## Tests

```bash
npm test                                  # 10 tracks, 379 checks
npm --prefix backend run test:security    # only the 9 attack tracks
```

Runs against a separate `matinee_test` database, in tracks: functional, auth and JWT attacks, access control and IDOR, injection, fuzzing (about 2,000 hostile requests), business logic and race conditions (a 40-person overbooking storm), rate limits with the real production limits, headers and CORS, information leaks, and a static track with `npm audit`. What the first run found and how it was fixed is in [SECURITY.md](SECURITY.md).

## Security

- Helmet with a strict Content-Security-Policy (no inline scripts, no framing), `nosniff`, referrer policy, no `X-Powered-By`
- Rate limits on login (10 failed tries per 15 minutes), sign-up, bookings (30 a minute) and the whole API. Forwarded IP headers are trusted only behind a real proxy (`TRUST_PROXY`)
- A password change signs out every other device; cancels and scheduling are race-safe
- Request bodies and queries containing `$` or `.` keys are rejected; every field is type and length checked
- Passwords hashed with bcrypt and never returned; the role is loaded from the database on each request, so a demotion applies at once
- In production the server refuses to start without `MONGO_URI`, `JWT_SECRET` and a non-default `ADMIN_PASSWORD`

## Production

```bash
npm run build && NODE_ENV=production npm start
```

Express serves the built site and the API from one origin. Settings are in `backend/.env.example`.

### Deploy on Render

1. Create a free MongoDB Atlas cluster, allow access from anywhere (`0.0.0.0/0`) and copy its connection string
2. On Render, choose New, then Blueprint, and pick this repository. `render.yaml` sets everything up
3. Fill in `MONGO_URI` (the Atlas string, with `/matinee` before the `?`) and a strong `ADMIN_PASSWORD`

The first start loads the demo data, and the server keeps a week of shows scheduled ahead from then on. The demo moviegoer's password cannot be changed, since it is printed on the login page.

## Structure

```
backend/   Express API: models.js, routes/, lib/booking.js (seat holds), seed.js, tests/run.js
frontend/  React + Vite: pages/, components/ (DotField, Bubbles, Poster, TicketStub), scroll.js (GSAP + Lenis), motion.jsx (Anime.js)
```

## Design and motion

The interface direction follows [unslop](https://heydamir.design/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0: a warm dark auditorium palette, one house-light amber accent, Instrument Serif headlines and seat codes in mono on a perforated ticket stub.

The home page has a cursor-reactive dot field shaped like a bank of cinema seats that fill up as people book, a hero stack of posters you can tap, pull forward or swipe away, a pinned hero, a coverflow rail of posters you can drag, throw, click or move with the arrow keys, a scroll-driven title marquee, a curtain that opens on a seat map, draggable genre bubbles with physics and Anime.js count-ups. Smooth scrolling is on public pages only, the admin screens stay calm, and all motion turns off under `prefers-reduced-motion`.
