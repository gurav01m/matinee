import { Route, Routes } from 'react-router-dom';
import { SiteLayout, DashLayout } from './components/layout.jsx';
import { RequireRole } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Films from './pages/Films.jsx';
import Showtimes from './pages/Showtimes.jsx';
import FilmDetail from './pages/FilmDetail.jsx';
import { Login, Register } from './pages/Auth.jsx';
import Profile from './pages/Profile.jsx';
import NotFound from './pages/NotFound.jsx';
import Book from './pages/user/Book.jsx';
import Tickets from './pages/user/Tickets.jsx';
import TicketView from './pages/user/TicketView.jsx';
import AdminHome from './pages/admin/AdminHome.jsx';
import AdminFilms from './pages/admin/AdminFilms.jsx';
import AdminShowtimes from './pages/admin/AdminShowtimes.jsx';
import AdminReservations from './pages/admin/AdminReservations.jsx';
import AdminPeople from './pages/admin/AdminPeople.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/films" element={<Films />} />
        <Route path="/films/:id" element={<FilmDetail />} />
        <Route path="/showtimes" element={<Showtimes />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/book/:showId" element={<RequireRole role="user"><Book /></RequireRole>} />
        <Route path="/tickets" element={<RequireRole role="user"><Tickets /></RequireRole>} />
        <Route path="/tickets/:id" element={<RequireRole role="user"><TicketView /></RequireRole>} />
        <Route path="/profile" element={<RequireRole role="user"><div className="container-app page narrow"><Profile /></div></RequireRole>} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/admin" element={<RequireRole role="admin"><DashLayout /></RequireRole>}>
        <Route index element={<AdminHome />} />
        <Route path="films" element={<AdminFilms />} />
        <Route path="showtimes" element={<AdminShowtimes />} />
        <Route path="reservations" element={<AdminReservations />} />
        <Route path="people" element={<AdminPeople />} />
        <Route path="profile" element={<Profile />} />
      </Route>
    </Routes>
  );
}
