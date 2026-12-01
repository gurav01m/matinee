import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export const ICON = { size: 16, strokeWidth: 1.5 };

export function RequireRole({ role, children }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="page-loading" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (role && user.role !== role && !(role === 'user' && user.role === 'admin')) return <Navigate to="/" replace />;
  return children;
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {children && <div className="text-2">{children}</div>}
    </div>
  );
}

export function Alert({ kind = 'bad', children }) {
  if (!children) return null;
  return <div className={`note note-${kind}`} role={kind === 'bad' ? 'alert' : 'status'}>{children}</div>;
}

export function useTitle(t) {
  useEffect(() => {
    document.title = t ? `${t} · Matinee` : 'Matinee · Book your seats';
  }, [t]);
}

export function Fill({ booked, capacity }) {
  const r = capacity ? booked / capacity : 0;
  const label = r >= 0.95 ? 'Sold out' : r >= 0.75 ? 'Filling fast' : r >= 0.4 ? 'Available' : 'Lots of seats';
  return (
    <span className={`fill ${r >= 0.75 ? 'hot' : ''}`} title={`${booked} of ${capacity} seats booked`}>
      <i><b style={{ transform: `scaleX(${Math.max(0.04, r)})` }} /></i>
      <span>{label}</span>
    </span>
  );
}
