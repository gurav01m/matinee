// Every time is shown in India Standard Time, the cinema's clock
const TZ = 'Asia/Kolkata';
export const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const time = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
export const dayLabel = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });
export const longDay = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
export const dayKey = (d) => new Date(new Date(d).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const runtime = (m) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
export const pct = (x) => `${Math.round(x * 100)}%`;
// "Tue 2" style chip for the date strip, from a YYYY-MM-DD key
export const chip = (key, today) => {
  const d = new Date(`${key}T12:00:00+05:30`);
  const tomorrow = dayKey(new Date(`${today}T12:00:00+05:30`).getTime() + 86_400_000);
  return {
    top: key === today ? 'Today' : key === tomorrow ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: TZ }),
    num: d.toLocaleDateString('en-IN', { day: 'numeric', timeZone: TZ }),
    month: d.toLocaleDateString('en-IN', { month: 'short', timeZone: TZ }),
  };
};
