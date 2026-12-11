// Google Calendar sync for the shared "AXIS On-site Visits" calendar.
// Uses an OAuth refresh token of the AXIS account that owns the calendar, because a plain
// service account cannot add attendees (invites) without Workspace domain-wide delegation.
import { stateOf, travellerEmail, travellerName } from './shared.js';

let cached = { token: null, exp: 0 };

async function accessToken(env) {
  if (cached.token && Date.now() < cached.exp - 60000) return cached.token;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token',
    }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('Google token refresh failed: ' + (j.error || r.status));
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

// Calendar colour ids: 11 = red, 5 = yellow, 10 = green, 8 = grey.
const COLOUR = { needs: '11', tagged: '5', confirmed: '10', visited: '8' };

function eventBody(env, v) {
  const st = stateOf(v);
  const goers = v.confirmed.map(u => travellerName(env, u));
  const prefix = st === 'needs' ? '[NEEDS TRAVELLER] ' : st === 'tagged' ? '[ASKED] ' : st === 'visited' ? '[VISITED] ' : '';
  const suffix = goers.length ? ` (${goers.join(', ')})` : '';
  const lines = [
    `Meeting with: ${v.contact || '-'}`,
    `Objective: ${v.objective || '-'}`,
    v.deal_value || v.deal_stage ? `Deal: ${[v.deal_value, v.deal_stage].filter(Boolean).join(' - ')}` : '',
    v.deal_link ? `CRM: ${v.deal_link}` : '',
    `Logged by: ${v.bde_name || '-'}`,
    v.tagged.length ? `Asked: ${v.tagged.map(u => travellerName(env, u)).join(', ')}` : '',
    v.notes ? `Notes: ${v.notes}` : '',
    v.outcome ? `Outcome: ${v.outcome}` : '',
    v.permalink ? `Slack card: ${v.permalink}` : '',
  ].filter(Boolean);
  return {
    summary: `${prefix}${v.company} - ${v.city}${suffix}`,
    location: [v.address && !/^https?:/i.test(v.address) ? v.address : '', v.city].filter(Boolean).join(', '),
    description: lines.join('\n'),
    start: { dateTime: new Date(v.starts_at * 1000).toISOString(), timeZone: 'Asia/Kolkata' },
    end: { dateTime: new Date((v.starts_at + (v.duration_min || 60) * 60) * 1000).toISOString(), timeZone: 'Asia/Kolkata' },
    attendees: v.confirmed.map(u => travellerEmail(env, u)).filter(Boolean).map(email => ({ email })),
    colorId: COLOUR[st] || '8',
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 24 * 60 }, { method: 'popup', minutes: 120 }] },
  };
}

// Creates, updates or deletes the event so it matches the visit. Returns the event id (or null).
export async function syncEvent(env, v) {
  if (!env.GCAL_ID) return v.gcal_event_id || null;
  if (env.DRY_RUN === '1') {
    const id = v.gcal_event_id || `dry-${v.id}`;
    if (v.status === 'cancelled') { console.log(`[DRY gcal] delete ${id}`); return null; }
    console.log(`[DRY gcal] ${v.gcal_event_id ? 'patch' : 'insert'} ${id} ${JSON.stringify(eventBody(env, v)).slice(0, 300)}`);
    return id;
  }
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(env.GCAL_ID)}/events`;
  const headers = { authorization: 'Bearer ' + await accessToken(env), 'content-type': 'application/json' };
  if (v.status === 'cancelled') {
    if (v.gcal_event_id) {
      const r = await fetch(`${base}/${v.gcal_event_id}?sendUpdates=all`, { method: 'DELETE', headers });
      if (!r.ok && r.status !== 404 && r.status !== 410) console.error('gcal delete failed', r.status, await r.text());
    }
    return null;
  }
  const body = JSON.stringify(eventBody(env, v));
  let r = v.gcal_event_id
    ? await fetch(`${base}/${v.gcal_event_id}?sendUpdates=all`, { method: 'PATCH', headers, body })
    : await fetch(`${base}?sendUpdates=all`, { method: 'POST', headers, body });
  if (r.status === 404 || r.status === 410) {            // event deleted by hand: recreate it
    r = await fetch(`${base}?sendUpdates=all`, { method: 'POST', headers, body });
  }
  if (!r.ok) { console.error('gcal sync failed', r.status, await r.text()); return v.gcal_event_id || null; }
  return (await r.json()).id;
}

