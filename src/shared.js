// Small helpers shared by the Slack, calendar, reminder and dashboard code.

export const IST_OFFSET = 19800; // +05:30 in seconds

export function travellers(env) {
  try { return JSON.parse(env.TRAVELLERS || '[]'); } catch { return []; }
}
export function isTraveller(env, uid) {
  return travellers(env).some(t => t.slack === uid);
}
export function travellerName(env, uid) {
  const t = travellers(env).find(t => t.slack === uid);
  return t ? t.name : uid;
}
export function travellerEmail(env, uid) {
  const t = travellers(env).find(t => t.slack === uid);
  return t && t.email && t.email.includes('@') ? t.email : null;
}

export function now() { return Math.floor(Date.now() / 1000); }

// Day number counted in IST, so "today"/"tomorrow" follow Indian dates.
export function istDay(ts) { return Math.floor((ts + IST_OFFSET) / 86400); }

export function fmtWhen(ts) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short',
    year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ts * 1000));
}

export function mentions(ids) { return ids.map(i => `<@${i}>`).join(', '); }

// Slack mrkdwn escaping for user-typed text.
export function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function mapsLink(v) {
  if (v.address && /^https?:\/\//i.test(v.address.trim())) return v.address.trim();
  const q = [v.address, v.company, v.city].filter(Boolean).join(', ');
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
}

// needs | tagged | confirmed | visited | cancelled
export function stateOf(v) {
  if (v.status === 'cancelled') return 'cancelled';
  if (v.status === 'visited') return 'visited';
  if (v.confirmed.length) return 'confirmed';
  if (v.tagged.length) return 'tagged';
  return 'needs';
}

export function isOpen(v) { return v.status === 'open'; }

// ---------- days, trips and free slots (all in IST) ----------

export const WORK_START = 9;  // 9 am IST
export const WORK_END = 18;   // 6 pm IST
export const BUFFER_HOURS = 1; // travel time kept free after each meeting

export function travellerHome(env, uid) {
  const t = travellers(env).find(t => t.slack === uid);
  return (t && t.home) || '';
}

// "2026-12-15" <-> IST day number (same scale as istDay()).
export function dayFromISO(s) { const [y, m, d] = String(s).split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
export function isoFromDay(n) { return new Date(n * 86400000).toISOString().slice(0, 10); }
export function isoFromTs(ts) { return isoFromDay(istDay(ts)); }
export function dayStartTs(n) { return n * 86400 - IST_OFFSET; } // unix seconds at 00:00 IST
export function fmtDay(n, withWeekday = true) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...(withWeekday ? { weekday: 'short' } : {}), day: 'numeric', month: 'short' })
    .format(new Date(n * 86400000));
}
export function fmtTripRange(trip) {
  const a = dayFromISO(trip.from_day), b = dayFromISO(trip.to_day);
  return a === b ? fmtDay(a) : `${fmtDay(a)} to ${fmtDay(b)}`;
}
export function isWeekend(n) { const wd = new Date(n * 86400000).getUTCDay(); return wd === 0 || wd === 6; }

// Working hours a meeting blocks on its day: its own hours plus the travel buffer.
export function busyHours(visits, dayN) {
  const busy = new Set();
  for (const v of visits) {
    if (v.status === 'cancelled' || istDay(v.starts_at) !== dayN) continue;
    const startH = Math.floor((v.starts_at - dayStartTs(dayN)) / 3600);
    const endH = Math.ceil((v.starts_at + (v.duration_min || 60) * 60 - dayStartTs(dayN)) / 3600) + BUFFER_HOURS;
    for (let h = startH; h < endH; h++) if (h >= WORK_START && h < WORK_END) busy.add(h);
  }
  return busy;
}
export function freeHours(visits, dayN) {
  const busy = busyHours(visits, dayN);
  const free = [];
  for (let h = WORK_START; h < WORK_END; h++) if (!busy.has(h)) free.push(h);
  return free;
}
// Free hour slots over a whole trip (weekends count: travellers on a trip often meet on Saturdays in the Gulf).
export function tripFreeSlots(trip, visits) {
  let n = 0;
  for (let d = dayFromISO(trip.from_day); d <= dayFromISO(trip.to_day); d++) n += freeHours(visits, d).length;
  return n;
}
// "9-11 am, 2-6 pm" from a list of free hours.
export function hourRanges(hours) {
  const out = [];
  const label = h => `${((h + 11) % 12) + 1}${h < 12 ? ' am' : ' pm'}`;
  let s = null, p = null;
  for (const h of [...hours, 99]) {
    if (s === null) { s = p = h; continue; }
    if (h === p + 1) { p = h; continue; }
    if (s !== 99) out.push(`${label(s)} to ${label(p + 1)}`);
    s = p = h;
  }
  return out.join(', ');
}
