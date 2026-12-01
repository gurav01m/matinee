import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LayoutGrid, Film, CalendarClock, Ticket, Users, LogOut, ArrowUpRight, UserRound } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useSmoothScroll } from '../scroll.js';
import { ICON } from './ui.jsx';

export function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo" aria-label="Matinee home">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M4 18 L12 5 L20 18" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="12" cy="18" r="1.8" fill="var(--accent)" />
      </svg>
      <span>Matinee</span>
    </Link>
  );
}

function UserLinks({ onPick }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  if (!user)
    return (
      <>
        <Link to="/login" className="nav-quiet" onClick={onPick}>Log in</Link>
        <Link to="/register" className="btn btn-accent btn-sm" onClick={onPick}>Sign up</Link>
      </>
    );
  return (
    <>
      {user.role === 'admin' && (
        <Link to="/admin" className="nav-quiet" onClick={onPick}>Admin</Link>
      )}
      <Link to="/profile" className="nav-quiet" onClick={onPick}>{user.name.split(' ')[0]}</Link>
      <button
        className="btn btn-quiet btn-sm"
        onClick={() => {
          // leave the page first, so a members-only page does not bounce to log in
          nav('/');
          logout();
          onPick?.();
        }}
      >
        Log out
      </button>
    </>
  );
}

export function SiteLayout() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  // smooth scrolling on public pages only, never while picking seats
  useSmoothScroll(!loc.pathname.startsWith('/book'));
  useEffect(() => {
    setOpen(false);
    window.__lenis ? window.__lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
  }, [open]);

  return (
    <div className="site">
      <header className={`topbar ${loc.pathname === '/' ? 'on-hero' : ''} ${scrolled ? 'scrolled' : ''}`}>
        <div className="container-app topbar-inner">
          <Logo />
          <nav className="nav-links d-none d-md-flex">
            <NavLink to="/showtimes">Showtimes</NavLink>
            <NavLink to="/films">Films</NavLink>
            <NavLink to="/tickets">My tickets</NavLink>
          </nav>
          <div className="nav-right d-none d-md-flex">
            <UserLinks />
          </div>
          <button className="menu-btn d-md-none" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X size={20} strokeWidth={1.5} /> : <Menu size={20} strokeWidth={1.5} />}
          </button>
        </div>
      </header>
      {open && (
        <div className="mobile-menu d-md-none">
          <NavLink to="/showtimes">Showtimes</NavLink>
          <NavLink to="/films">Films</NavLink>
          <NavLink to="/tickets">My tickets</NavLink>
          <div className="mobile-menu-foot">
            <UserLinks onPick={() => setOpen(false)} />
          </div>
        </div>
      )}
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container-app footer-inner">
          <div>
            <Logo />
            <p className="muted small mt-2 mb-0">Three screens, one box office. Every time shown in IST</p>
          </div>
          <div className="footer-links">
            <Link to="/showtimes">Showtimes</Link>
            <Link to="/films">Films</Link>
            <Link to="/tickets">My tickets</Link>
          </div>
          <p className="muted small m-0 footer-credit">
            Interface direction follows unslop by Damir Sokolovsky (
            <a href="https://x.com/heydamir" target="_blank" rel="noreferrer">@heydamir</a>), CC BY 4.0. Film posters link to Wikipedia and are shown for a non-commercial student demo. Users and bookings are made up
          </p>
        </div>
      </footer>
    </div>
  );
}

const ADMIN_NAV = [
  ['/admin', 'Overview', LayoutGrid, true],
  ['/admin/films', 'Films', Film],
  ['/admin/showtimes', 'Showtimes', CalendarClock],
  ['/admin/reservations', 'Reservations', Ticket],
  ['/admin/people', 'People', Users],
];

export function DashLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="dash">
      <aside className="dash-side">
        <Logo to="/admin" />
        <div className="side-label">Box office</div>
        <nav className="side-nav">
          {ADMIN_NAV.map(([to, label, Icon, end]) => (
            <NavLink key={to} to={to} end={end}>
              <Icon {...ICON} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <Link to="/" className="side-link">
            <ArrowUpRight {...ICON} />
            <span>Open the site</span>
          </Link>
          <Link to="/admin/profile" className="side-link">
            <UserRound {...ICON} />
            <span className="text-truncate">{user?.name}</span>
          </Link>
          <button
            className="side-link"
            onClick={() => {
              nav('/');
              logout();
            }}
          >
            <LogOut {...ICON} />
            <span>Log out</span>
          </button>
        </div>
      </aside>
      <div className="dash-main">
        <div className="dash-mobilebar">
          <Logo to="/admin" />
          <nav>
            {ADMIN_NAV.map(([to, label, , end]) => (
              <NavLink key={to} to={to} end={end}>{label}</NavLink>
            ))}
            <NavLink to="/admin/profile">Profile</NavLink>
            <Link to="/">Site</Link>
            <button
              onClick={() => {
                nav('/');
                logout();
              }}
            >
              Log out
            </button>
          </nav>
        </div>
        <div className="dash-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
