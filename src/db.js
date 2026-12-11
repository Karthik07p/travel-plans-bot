import { now } from './shared.js';

const ARRAY_COLS = ['tagged', 'confirmed', 'declined'];
const COLS = [
  'company', 'city', 'address', 'starts_at', 'duration_min', 'contact', 'objective',
  'deal_value', 'deal_stage', 'deal_link', 'notes', 'bde_id', 'bde_name',
  'tagged', 'confirmed', 'declined', 'status', 'outcome', 'reschedule_count',
  'channel', 'message_ts', 'permalink', 'gcal_event_id', 'last_nudge_at', 'outcome_prompted', 'trip_id',
];
const TRIP_COLS = ['traveller_id', 'city', 'from_day', 'to_day', 'base_area', 'notes', 'created_by', 'status', 'channel', 'message_ts', 'permalink'];

function parseArr(s) { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }

export function hydrate(r) {
  if (!r) return null;
  const v = { ...r };
  for (const c of ARRAY_COLS) v[c] = parseArr(r[c]);
  return v;
}

function ser(col, val) {
  if (ARRAY_COLS.includes(col)) return JSON.stringify([...new Set(val || [])]);
  return val === undefined ? null : val;
}

export async function getVisit(env, id) {
  return hydrate(await env.DB.prepare('SELECT * FROM visits WHERE id = ?').bind(Number(id)).first());
}

export async function listVisits(env, fromTs = 0) {
  const { results } = await env.DB.prepare('SELECT * FROM visits WHERE starts_at >= ? ORDER BY starts_at')
    .bind(fromTs).all();
  return results.map(hydrate);
}

export async function insertVisit(env, fields) {
  const t = now();
  const cols = COLS.filter(c => fields[c] !== undefined);
  const sql = `INSERT INTO visits (${cols.join(', ')}, created_at, updated_at)
               VALUES (${cols.map(() => '?').join(', ')}, ?, ?)`;
  const res = await env.DB.prepare(sql).bind(...cols.map(c => ser(c, fields[c])), t, t).run();
  return res.meta.last_row_id;
}

export async function updateVisit(env, id, fields) {
  const cols = Object.keys(fields).filter(c => COLS.includes(c));
  if (!cols.length) return;
  const sql = `UPDATE visits SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`;
  await env.DB.prepare(sql).bind(...cols.map(c => ser(c, fields[c])), now(), Number(id)).run();
}

// ---------- trips ----------

export async function insertTrip(env, fields) {
  const t = now();
  const cols = TRIP_COLS.filter(c => fields[c] !== undefined);
  const sql = `INSERT INTO trips (${cols.join(', ')}, created_at, updated_at) VALUES (${cols.map(() => '?').join(', ')}, ?, ?)`;
  const res = await env.DB.prepare(sql).bind(...cols.map(c => fields[c] ?? null), t, t).run();
  return res.meta.last_row_id;
}

export async function getTrip(env, id) {
  if (!id) return null;
  return env.DB.prepare('SELECT * FROM trips WHERE id = ?').bind(Number(id)).first();
}

export async function updateTrip(env, id, fields) {
  const cols = Object.keys(fields).filter(c => TRIP_COLS.includes(c));
  if (!cols.length) return;
  await env.DB.prepare(`UPDATE trips SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...cols.map(c => fields[c] ?? null), now(), Number(id)).run();
}

// Trips that end on or after the given YYYY-MM-DD.
export async function listTrips(env, fromDay, { openOnly = false } = {}) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM trips WHERE to_day >= ? ${openOnly ? "AND status = 'open'" : ''} ORDER BY from_day`).bind(fromDay).all();
  return results;
}

export async function visitsForTrip(env, tripId) {
  const { results } = await env.DB.prepare("SELECT * FROM visits WHERE trip_id = ? AND status != 'cancelled' ORDER BY starts_at")
    .bind(Number(tripId)).all();
  return results.map(hydrate);
}

export async function logAction(env, visitId, actorId, action, detail = '') {
  await env.DB.prepare('INSERT INTO visit_log (visit_id, at, actor_id, action, detail) VALUES (?, ?, ?, ?, ?)')
    .bind(Number(visitId), now(), actorId || null, action, String(detail).slice(0, 1000)).run();
}
