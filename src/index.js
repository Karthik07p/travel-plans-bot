// AXIS Travel Plans - Cloudflare Worker.
// Routes: POST /slack/commands, POST /slack/interactions, GET / (dashboard), GET /api/visits, GET /health
import { getVisit, insertVisit, updateVisit, logAction, listVisits, insertTrip, getTrip, updateTrip, listTrips } from './db.js';
import {
  verifySlack, slackApi, dm, respond, cardBlocks, cardText, actionButtons, openFormMessage,
  newVisitModal, editVisitModal, reassignModal, rescheduleModal, visitedModal, readValues, splitMeetings, MAX_MEETINGS,
  newTripModal, tripBlocks, channelPeople, DURATION_CHOICES, STAGE_CHOICES,
} from './slack.js';
import { syncEvent } from './gcal.js';
import { runDaily } from './reminders.js';
import { dashboardHtml } from './dashboard.js';
import {
  isTraveller, travellers, travellerName, mentions, esc, fmtWhen, now, isOpen,
  isoFromTs, dayFromISO, dayStartTs, istDay, fmtTripRange, tripFreeSlots, IST_OFFSET,
} from './shared.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
const ok = () => new Response('', { status: 200 });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (request.method === 'POST' && url.pathname.startsWith('/slack/')) {
        const raw = await request.text();
        if (!(await verifySlack(request, raw, env.SLACK_SIGNING_SECRET))) return new Response('bad signature', { status: 401 });
        const form = new URLSearchParams(raw);
        if (url.pathname === '/slack/commands') return handleCommand(env, ctx, form);
        if (url.pathname === '/slack/interactions') return handleInteraction(env, ctx, JSON.parse(form.get('payload')));
      }
      if (url.pathname === '/login') {
        const next = safeNext(url.searchParams.get('next'));
        if (request.method === 'GET') {
          if (await authorised(request, env)) return new Response('', { status: 302, headers: { location: next } });
          return loginPage(next, false);
        }
        if (request.method === 'POST') {
          const form = new URLSearchParams(await request.text());
          const nx = safeNext(form.get('next'));
          const pw = form.get('password') || '';
          if (env.DASHBOARD_PASSWORD && pw.length === env.DASHBOARD_PASSWORD.length && pw === env.DASHBOARD_PASSWORD) {
            const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
            const tok = exp + '.' + (await sign(String(exp), env));
            return new Response('', { status: 302, headers: { location: nx, 'cache-control': 'no-store',
              'set-cookie': `${COOKIE}=${tok}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax` } });
          }
          return loginPage(nx, true);
        }
      }
      if (url.pathname === '/logout') {
        return new Response('', { status: 302, headers: { location: '/login', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
      }
      if (request.method === 'GET' && url.pathname === '/health') return new Response('ok');
      // One-time (safe to repeat): redraw every open meeting card so old cards get new buttons.
      // Edits the cards in place only: no new messages, no thread notes, no DMs, no calendar changes.
      // Deletes the bot's own "Cancelled by ..." thread note(s) under one meeting card (after an accidental cancel was undone).
      if (request.method === 'GET' && url.pathname === '/admin/delete-cancel-note') {
        if (!(await authorised(request, env))) {
          return new Response('Password required', { status: 401, headers: { 'www-authenticate': 'Basic realm="AXIS Travel Plans", charset="UTF-8"' } });
        }
        const v = await getVisit(env, url.searchParams.get('visit'));
        if (!v || !v.message_ts) return new Response('No such meeting card.\n', { status: 404 });
        if (!isOpen(v)) return new Response(`Meeting #${v.id} is ${v.status}; nothing deleted.\n`);
        const rep = await slackApi(env, 'conversations.replies', { channel: v.channel, ts: v.message_ts, limit: 200 });
        if (!rep.ok) return new Response(`Could not read the thread: ${rep.error}\n`, { status: 500 });
        const notes = (rep.messages || []).filter(m => m.ts !== v.message_ts && m.bot_id && /^:heavy_multiplication_x: Cancelled by /.test(m.text || ''));
        const lines = [];
        for (const m of notes) {
          const r = await slackApi(env, 'chat.delete', { channel: v.channel, ts: m.ts });
          lines.push(`${r.ok ? 'Deleted' : 'FAILED (' + r.error + ')'}: "${m.text}"`);
        }
        return new Response(`#${v.id} ${v.company}: ${notes.length} cancel note(s) found.\n${lines.join('\n')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (request.method === 'GET' && url.pathname === '/admin/refresh-cards') {
        if (!(await authorised(request, env))) {
          return new Response('Password required', { status: 401, headers: { 'www-authenticate': 'Basic realm="AXIS Travel Plans", charset="UTF-8"' } });
        }
        const open = (await listVisits(env, 0)).filter(v => isOpen(v) && v.channel && v.message_ts);
        const lines = [];
        for (const v of open) {
          // Old model: a tagged traveller was only asked. Now an asked traveller is simply assigned.
          if (v.tagged.length) {
            v.confirmed = [...new Set([...v.confirmed, ...v.tagged])]; v.tagged = [];
            await updateVisit(env, v.id, { confirmed: v.confirmed, tagged: [] });
            await logAction(env, v.id, null, 'assigned', 'asked travellers became assigned');
          }
          let cal = '';
          try {
            const eventId = await syncEvent(env, v);
            if (eventId !== v.gcal_event_id) await updateVisit(env, v.id, { gcal_event_id: eventId });
            if (!eventId) cal = ' | calendar: no event made';
          } catch (e) { cal = ' | calendar FAILED: ' + (e && e.message || e); }
          const r = await slackApi(env, 'chat.update', { channel: v.channel, ts: v.message_ts, text: cardText(v), blocks: cardBlocks(v, await getTrip(env, v.trip_id), env) });
          lines.push(`${r.ok ? 'Updated' : 'FAILED (' + r.error + ')'}: #${v.id} ${v.company}, ${v.city}${cal}`);
        }
        return new Response(`Refreshed ${open.length} open meeting card(s).\n\n${lines.join('\n')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (request.method === 'POST' && url.pathname === '/api/book') {
        if (!(await authorised(request, env))) return json({ error: 'login' }, 401);
        return bookFromDashboard(env, ctx, request);
      }
      if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/api/visits' || url.pathname === '/api/trips')) {
        if (!(await authorised(request, env))) {
          if (url.pathname.startsWith('/api/')) return json({ error: 'login' }, 401);
          return new Response('', { status: 302, headers: { location: '/login?next=' + encodeURIComponent(url.pathname), 'cache-control': 'no-store' } });
        }
        const visits = await listVisits(env, now() - 120 * 86400);
        if (url.pathname === '/api/visits') return json(visits);
        const trips = await listTrips(env, isoFromTs(now() - 60 * 86400));
        if (url.pathname === '/api/trips') return json(trips);
        const page = dashboardHtml;
        const people = await channelPeople(env).catch(() => []);
        return new Response(page(env, visits, trips, { people, durations: DURATION_CHOICES, stages: STAGE_CHOICES }), {
          headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
        });
      }
      return new Response('Not found', { status: 404 });
    } catch (err) {
      console.error('request failed', err && err.stack || err);
      return new Response('error', { status: 500 });
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDaily(env).catch(err => console.error('daily run failed', err && err.stack || err)));
  },
};

const COOKIE = 'travel_session';
const SESSION_DAYS = 30;

async function sign(msg, env) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('travel-session:' + env.DASHBOARD_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Accepts the login cookie (browser) or Basic auth (admin links, scripts). Changing the password invalidates all cookies.
async function authorised(request, env) {
  if (!env.DASHBOARD_PASSWORD) return false;
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)'));
  if (m) {
    const [exp, mac] = m[1].split('.');
    if (exp && mac && Number(exp) > Date.now() / 1000 && mac === await sign(exp, env)) return true;
  }
  const h = request.headers.get('authorization') || '';
  if (!h.startsWith('Basic ')) return false;
  let decoded = '';
  try { decoded = atob(h.slice(6)); } catch { return false; }
  const pass = decoded.slice(decoded.indexOf(':') + 1);
  return pass.length === env.DASHBOARD_PASSWORD.length && pass === env.DASHBOARD_PASSWORD;
}

function safeNext(n) { return n === '/preview' ? '/preview' : '/'; }

function loginPage(next, failed) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AXIS Travel Plans - Sign in</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://api.fontshare.com"><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=general-sans@500,600&display=swap">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:oklch(94.3% 0.008 64);color:oklch(21% 0.012 38);font-family:"General Sans",ui-sans-serif,system-ui,sans-serif;font-size:1.25rem;padding:20px}
.card{width:100%;max-width:440px;background:oklch(99% 0.004 80);border:1px solid oklch(87% 0.009 55);border-radius:12px;padding:36px 32px;box-shadow:6px 5px 10px -6px oklch(32% 0.03 50 / .3)}
.mark{display:inline-block;background:oklch(74% 0.125 30);color:oklch(21% 0.012 38);font-weight:600;border-radius:8px;padding:6px 12px;font-size:1rem;letter-spacing:.04em}
h1{font-size:1.9rem;letter-spacing:-.03em;margin:18px 0 6px;font-weight:600}
p{margin:0 0 22px;color:oklch(47% 0.013 45);font-size:1.1rem}
label{display:block;font-weight:600;margin-bottom:8px}
input[type=password],input[type=text]{width:100%;font:inherit;font-size:1.25rem;padding:14px 14px;border:2px solid oklch(81% 0.011 55);border-radius:8px;background:#fff;color:inherit}
input:focus{outline:3px solid oklch(54% 0.17 30 / .35);border-color:oklch(54% 0.17 30)}
.show{display:flex;align-items:center;gap:10px;margin:14px 0 22px;font-weight:500;font-size:1.05rem}
.show input{width:22px;height:22px}
button{width:100%;font:inherit;font-weight:600;font-size:1.25rem;padding:15px;border:0;border-radius:8px;background:oklch(54% 0.165 29);color:#fff;cursor:pointer}
button:hover{background:oklch(48% 0.165 29)}
.err{background:oklch(95% 0.04 27);color:oklch(40% 0.16 27);border:1px solid oklch(80% 0.1 27);border-radius:8px;padding:12px 14px;margin-bottom:18px;font-weight:600}
</style></head><body><main class="card">
<span class="mark">AXIS</span><h1>Travel Plans</h1><p>Enter the team password to see the dashboard.</p>
${failed ? '<div class="err" role="alert">That password is not right. Please try again.</div>' : ''}
<form method="post" action="/login"><input type="hidden" name="next" value="${next}">
<label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<label class="show"><input type="checkbox" onclick="document.getElementById('pw').type=this.checked?'text':'password'"> Show password</label>
<button type="submit">Sign in</button></form></main></body></html>`;
  return new Response(html, { status: failed ? 401 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

// ---------- /visit ----------

async function handleCommand(env, ctx, form) {
  const text = (form.get('text') || '').trim().toLowerCase();
  if (form.get('command') === '/trip') {
    const r = await slackApi(env, 'views.open', { trigger_id: form.get('trigger_id'), view: newTripModal(env, form.get('user_id')) });
    if (!r.ok) return json({ response_type: 'ephemeral', text: `Could not open the trip form (${r.error}). Try again.` });
    return ok();
  }
  if (text === 'pin') {
    const channel = form.get('channel_id');
    ctx.waitUntil((async () => {
      const r = await slackApi(env, 'chat.postMessage', { channel, ...openFormMessage(env.DASHBOARD_URL) });
      if (r.ok) {
        const pin = await slackApi(env, 'pins.add', { channel, timestamp: r.ts });
        if (!pin.ok) console.error('pins.add failed', pin.error);
      }
    })());
    return json({ response_type: 'ephemeral', text: 'Posting the how-to guide and pinning it to this channel. If it does not show as pinned, hover it, click ⋮ (More actions), then "Pin to channel".' });
  }
  const r = await slackApi(env, 'views.open', { trigger_id: form.get('trigger_id'), view: newVisitModal(env, [{}], await openTrips(env)) });
  if (!r.ok) return json({ response_type: 'ephemeral', text: `Could not open the form (${r.error}). Try again.` });
  return ok();
}

// ---------- Buttons, shortcuts, modal submits ----------

async function handleInteraction(env, ctx, p) {
  if (p.type === 'shortcut' || p.type === 'message_action') {
    await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: newVisitModal(env, [{}], await openTrips(env)) });
    return ok();
  }
  if (p.type === 'block_actions') return handleAction(env, ctx, p);
  if (p.type === 'view_submission') return handleSubmit(env, ctx, p);
  return ok();
}

async function handleAction(env, ctx, p) {
  const a = p.actions && p.actions[0];
  if (!a) return ok();
  const uid = p.user.id;
  if (a.action_id === 'open_form') {
    await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: newVisitModal(env, [{}], await openTrips(env)) });
    return ok();
  }
  if (a.action_id === 'open_schedule') return ok(); // link button; Slack opens the URL itself
  if (a.action_id === 'book_trip') {
    const trip = await getTrip(env, a.value);
    if (!trip || trip.status !== 'open') { ctx.waitUntil(respond(env, p.response_url, { response_type: 'ephemeral', replace_original: false, text: 'That trip is no longer open.' })); return ok(); }
    const firstDay = Math.max(dayFromISO(trip.from_day), istDay(now()) + 1);
    const pre = { trip: String(trip.id), city: trip.city, tagged: [trip.traveller_id], when: dayStartTs(firstDay) + 10 * 3600 };
    await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: newVisitModal(env, [pre], await openTrips(env)) });
    return ok();
  }
  if (a.action_id === 'cancel_trip') {
    const trip = await getTrip(env, a.value);
    if (!trip || trip.status !== 'open') return ok();
    const who = p.user && p.user.id;
    if (who !== trip.traveller_id && who !== trip.created_by) {
      ctx.waitUntil(respond(env, p.response_url, { response_type: 'ephemeral', replace_original: false, text: `Only ${travellerName(env, trip.traveller_id)} can cancel this trip.` }));
      return ok();
    }
    ctx.waitUntil((async () => {
      await updateTrip(env, trip.id, { status: 'cancelled' });
      await refreshTrip(env, trip.id, `:heavy_multiplication_x: <!here> ${travellerName(env, trip.traveller_id)}'s ${esc(trip.city)} trip is cancelled. Meetings already booked stay as they are; check their cards.`);
    })());
    return ok();
  }
  // "+ Add another meeting" / "Remove last meeting" inside the form: rebuild it, keeping what was typed.
  if ((a.action_id === 'add_meeting' || a.action_id === 'remove_meeting') && p.view) {
    const n = formCount(p.view);
    const meetings = splitMeetings(readValues(p.view), n);
    if (a.action_id === 'add_meeting' && n < MAX_MEETINGS) {
      const last = meetings[n - 1] || {};
      meetings.push({ trip: last.trip, city: last.city, address: null, tagged: last.tagged, duration: '60' }); // same trip usually = same city + people
    } else if (a.action_id === 'remove_meeting' && n > 1) {
      meetings.pop();
    }
    await slackApi(env, 'views.update', { view_id: p.view.id, hash: p.view.hash, view: newVisitModal(env, meetings, await openTrips(env)) });
    return ok();
  }
  const v = await getVisit(env, a.value);
  if (!v) { ctx.waitUntil(respond(env, p.response_url, { response_type: 'ephemeral', replace_original: false, text: 'That meeting no longer exists.' })); return ok(); }
  const ephemeral = text => ctx.waitUntil(respond(env, p.response_url, { response_type: 'ephemeral', replace_original: false, text }));

  if (!isOpen(v)) { ephemeral(`This meeting is already ${v.status}.`); return ok(); }

  // Buttons that open a modal must call views.open before replying (trigger_id lasts 3 s).
  if (a.action_id === 'reassign') { await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: reassignModal(env, v) }); return ok(); }
  if (a.action_id === 'reschedule') { await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: rescheduleModal(v) }); return ok(); }
  if (a.action_id === 'visited') { await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: visitedModal(v) }); return ok(); }
  if (a.action_id === 'edit') { await slackApi(env, 'views.open', { trigger_id: p.trigger_id, view: editVisitModal(env, v) }); return ok(); }

  // Booked means going: there is no I'll go / Can't make it step any more (old cards and DMs may still show them).
  if (a.action_id === 'go' || a.action_id === 'cant') {
    ephemeral('Meetings are assigned when they are booked, so there is nothing to confirm. Use "Tag / reassign" to hand it to someone else.');
    return ok();
  }

  if (a.action_id === 'cancel') {
    ctx.waitUntil((async () => {
      await updateVisit(env, v.id, { status: 'cancelled' });
      await logAction(env, v.id, uid, 'cancelled');
      const people = [...new Set([...v.confirmed, ...v.tagged])];
      await afterChange(env, v.id, `:heavy_multiplication_x: Cancelled by <@${uid}>.${people.length ? ' ' + mentions(people) + ' - no need to travel.' : ''}`);
    })());
    return ok();
  }
  return ok();
}

async function handleSubmit(env, ctx, p) {
  const view = p.view;
  const vals = readValues(view);
  const uid = p.user.id;

  if (view.callback_id === 'new_trip') {
    const errors = {};
    const today = isoFromTs(now());
    if (!vals.traveller) errors.traveller = 'Pick who is travelling.';
    if (!vals.from || vals.from < today) errors.from = 'Pick today or a later day.';
    if (!vals.to || (vals.from && vals.to < vals.from)) errors.to = 'The last day must be on or after the first day.';
    else if (vals.from && dayFromISO(vals.to) - dayFromISO(vals.from) > 30) errors.to = 'Keep a trip to 31 days or fewer.';
    if (Object.keys(errors).length) return json({ response_action: 'errors', errors });
    const id = await insertTrip(env, {
      traveller_id: vals.traveller, city: titleCase(vals.city), from_day: vals.from, to_day: vals.to,
      base_area: vals.base, notes: vals.notes, created_by: uid, status: 'open', channel: env.CHANNEL_ID,
    });
    ctx.waitUntil(announceTrip(env, id, uid).catch(err => console.error('announceTrip', err && err.stack || err)));
    return json({ response_action: 'clear' });
  }

  if (view.callback_id === 'new_visit') {
    const n = formCount(view);
    const meetings = splitMeetings(vals, n);
    const errors = await checkMeetings(env, meetings);
    if (Object.keys(errors).length) return json({ response_action: 'errors', errors });

    const ids = [];
    for (const m of meetings) {
      ids.push(await insertVisit(env, {
        company: m.company, city: titleCase(m.city), address: m.address, starts_at: m.when,
        duration_min: Number(m.duration || 60), contact: m.contact, objective: m.objective,
        deal_value: m.deal_value, deal_stage: m.deal_stage, deal_link: m.deal_link, notes: m.notes,
        bde_id: uid, bde_name: p.user.name || p.user.username || uid,
        confirmed: m.tagged || [], tagged: [], status: 'open', channel: env.CHANNEL_ID, trip_id: m.trip ? Number(m.trip) : null,
      }));
    }
    ctx.waitUntil(postNewVisits(env, ids, uid).catch(err => console.error('postNewVisits', err && err.stack || err)));
    return json({ response_action: 'clear' });
  }

  const v = await getVisit(env, view.private_metadata);
  if (!v) return json({ response_action: 'clear' });

  if (view.callback_id === 'edit_visit') {
    if (!isOpen(v)) return json({ response_action: 'errors', errors: { m1_company: `This meeting is already ${v.status}, so it can't be edited.` } });
    const m = splitMeetings(vals, 1)[0];
    const errors = {};
    if (!m.when) errors.m1_when = 'Pick a date and time.';
    else if (m.when !== v.starts_at && m.when < now() - 3600) errors.m1_when = 'This time is in the past. Pick the upcoming meeting time.';
    if (m.deal_link && !/^https?:\/\//i.test(m.deal_link)) errors.m1_deal_link = 'Paste the full link (https://...).';
    if (Object.keys(errors).length) return json({ response_action: 'errors', errors });

    const next = {
      company: m.company, city: titleCase(m.city), address: m.address, starts_at: m.when, duration_min: Number(m.duration || 60),
      contact: m.contact, objective: m.objective, deal_value: m.deal_value, deal_stage: m.deal_stage, deal_link: m.deal_link, notes: m.notes,
    };
    const blank = x => (x === undefined || x === '' ? null : x);
    const changed = Object.keys(next).filter(k => blank(next[k]) !== blank(v[k]));
    if (!changed.length) return json({ response_action: 'clear' });
    const LABEL = {
      company: 'company', city: 'city', address: 'address', starts_at: 'date and time', duration_min: 'length', contact: 'who we meet',
      objective: 'objective', deal_value: 'deal value', deal_stage: 'deal stage', deal_link: 'CRM link', notes: 'notes',
    };
    const fields = { ...next };
    const moved = changed.includes('starts_at');
    if (moved) Object.assign(fields, { reschedule_count: (v.reschedule_count || 0) + 1, last_nudge_at: null, outcome_prompted: 0 });
    // Moved outside its trip's dates: it is no longer part of that trip.
    let leftTrip = null;
    if (moved && v.trip_id) {
      const trip = await getTrip(env, v.trip_id);
      if (trip && (istDay(m.when) < dayFromISO(trip.from_day) || istDay(m.when) > dayFromISO(trip.to_day))) { fields.trip_id = null; leftTrip = trip; }
    }
    ctx.waitUntil((async () => {
      await updateVisit(env, v.id, fields);
      await logAction(env, v.id, uid, 'edited', changed.join(','));
      const people = [...new Set([...v.confirmed, ...v.tagged])];
      const where = changed.some(k => k === 'starts_at' || k === 'city' || k === 'address');
      const list = changed.map(k => LABEL[k]).join(', ');
      let note = `:pencil2: <@${uid}> edited this meeting: changed ${list}.`;
      if (moved) note += ` Now *${fmtWhen(m.when)}*.`;
      if (leftTrip) note += ` It is outside ${esc(travellerName(env, leftTrip.traveller_id))}'s ${esc(leftTrip.city)} trip dates, so it is no longer part of that trip.`;
      if (where && people.length) note += ` ${mentions(people)}, please check you can still go.`;
      await afterChange(env, v.id, note);
      if (leftTrip) await refreshTrip(env, leftTrip.id, null);
      if (v.bde_id && v.bde_id !== uid) await dm(env, v.bde_id, `:pencil2: <@${uid}> edited your on-site meeting with *${esc(next.company)}* (changed ${list}).${v.permalink ? ` <${v.permalink}|Open the card>` : ''}`);
    })().catch(err => console.error('edit_visit', err && err.stack || err)));
    return json({ response_action: 'clear' });
  }

  if (view.callback_id === 'reassign') {
    const chosen = vals.tagged || [];
    const before = new Set([...v.tagged, ...v.confirmed]);
    const added = chosen.filter(u => !before.has(u));
    const removed = [...before].filter(u => !chosen.includes(u));
    ctx.waitUntil((async () => {
      await updateVisit(env, v.id, { confirmed: chosen, tagged: [], declined: v.declined.filter(u => !chosen.includes(u)) });
      await logAction(env, v.id, uid, 'reassigned', `added ${added.join(',')} removed ${removed.join(',')}`);
      const bits = [];
      if (added.length) bits.push(`${mentions(added)} - <@${uid}> assigned this meeting to you.`);
      if (removed.length) bits.push(`Taken off: ${removed.map(u => travellerName(env, u)).join(', ')}.`);
      if (!chosen.length) bits.push('Nobody is assigned now - this meeting *needs a traveller*.');
      await afterChange(env, v.id, bits.join('\n') || null);
      const fresh = await getVisit(env, v.id);
      for (const u of added) await askTraveller(env, fresh, u, uid);
    })());
    return json({ response_action: 'clear' });
  }

  if (view.callback_id === 'reschedule') {
    if (!vals.when || vals.when < now() - 3600) return json({ response_action: 'errors', errors: { when: 'Pick an upcoming date and time.' } });
    ctx.waitUntil((async () => {
      await updateVisit(env, v.id, { starts_at: vals.when, reschedule_count: (v.reschedule_count || 0) + 1, last_nudge_at: null, outcome_prompted: 0 });
      await logAction(env, v.id, uid, 'rescheduled', `${v.starts_at} -> ${vals.when} ${vals.reason || ''}`);
      const people = [...new Set([...v.confirmed, ...v.tagged])];
      await afterChange(env, v.id, `:calendar: Rescheduled by <@${uid}> from ${fmtWhen(v.starts_at)} to *${fmtWhen(vals.when)}*${vals.reason ? ` - ${esc(vals.reason)}` : ''}.${people.length ? ' ' + mentions(people) + ', please check you can still go.' : ''}`);
    })());
    return json({ response_action: 'clear' });
  }

  if (view.callback_id === 'visited') {
    ctx.waitUntil((async () => {
      await updateVisit(env, v.id, { status: 'visited', outcome: vals.outcome });
      await logAction(env, v.id, uid, 'visited', vals.outcome);
      await afterChange(env, v.id, `:checkered_flag: Marked visited by <@${uid}>: ${esc(vals.outcome)}`);
    })());
    return json({ response_action: 'clear' });
  }
  return json({ response_action: 'clear' });
}

// ---------- Shared flows ----------

// Checks a batch of new meetings (from the Slack form or the dashboard). Returns { m1_when: 'message', ... };
// empty means fine. A meeting booked into a trip with nobody picked gets that trip's traveller.
async function checkMeetings(env, meetings) {
  const errors = {};
  const tripCache = {};
  for (const [idx, m] of meetings.entries()) {
    const p = `m${idx + 1}_`;
    if (!m.company) errors[p + 'company'] = 'Enter the company.';
    if (!m.city) errors[p + 'city'] = 'Enter the city.';
    if (!m.when) errors[p + 'when'] = 'Pick a date and time.';
    else if (m.when < now() - 3600) errors[p + 'when'] = 'This time is in the past. Pick the upcoming meeting time.';
    if (m.deal_link && !/^https?:\/\//i.test(m.deal_link)) errors[p + 'deal_link'] = 'Paste the full link (https://...).';
    if (m.trip) {
      const trip = tripCache[m.trip] ||= await getTrip(env, m.trip);
      if (!trip || trip.status !== 'open') errors[p + 'trip'] = 'This trip was cancelled. Pick another or leave it empty.';
      else {
        if (m.when && (istDay(m.when) < dayFromISO(trip.from_day) || istDay(m.when) > dayFromISO(trip.to_day))) {
          errors[p + 'when'] = `This trip runs ${fmtTripRange(trip)}. Pick a time inside it, or leave the trip empty.`;
        }
        if (!m.tagged || !m.tagged.length) m.tagged = [trip.traveller_id];
      }
    }
  }
  return errors;
}

// Dashboard "Add meeting": same checks and same Slack cards as /visit. Anyone with the dashboard password can book for anyone.
async function bookFromDashboard(env, ctx, request) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Bad request.' }, 400); }
  const by = String(body.by || '');
  const list = Array.isArray(body.meetings) ? body.meetings.slice(0, MAX_MEETINGS) : [];
  if (!list.length) return json({ ok: false, error: 'Add at least one meeting.' }, 400);
  const people = await channelPeople(env);
  if (!by || !people.some(p => p.id === by)) return json({ ok: false, errors: { by: 'Pick your name.' } }, 400);
  const travellerIds = new Set(travellers(env).map(t => t.slack));
  const clean = x => String(x ?? '').trim();
  const meetings = list.map(m => {
    const [d, t] = clean(m.when).split('T');
    const [Y, M, D] = String(d || '').split('-').map(Number), [h, mi] = String(t || '').split(':').map(Number);
    const ts = Y && M && D && Number.isFinite(h) ? Math.floor(Date.UTC(Y, M - 1, D, h, mi || 0) / 1000) - IST_OFFSET : null;
    return {
      company: clean(m.company).slice(0, 120), city: clean(m.city).slice(0, 60), address: clean(m.address).slice(0, 300), when: ts,
      duration: String([30, 60, 90, 120, 240].includes(Number(m.duration)) ? Number(m.duration) : 60),
      contact: clean(m.contact).slice(0, 200), objective: clean(m.objective).slice(0, 1000),
      deal_value: clean(m.deal_value).slice(0, 60), deal_stage: STAGE_CHOICES.includes(m.deal_stage) ? m.deal_stage : '',
      deal_link: clean(m.deal_link), notes: clean(m.notes).slice(0, 1000), trip: m.trip ? String(Number(m.trip) || '') : '',
      tagged: (Array.isArray(m.tagged) ? m.tagged : []).filter(u => travellerIds.has(u)),
    };
  });
  const errors = await checkMeetings(env, meetings);
  if (Object.keys(errors).length) return json({ ok: false, errors }, 400);
  const ids = [];
  for (const m of meetings) {
    ids.push(await insertVisit(env, {
      company: m.company, city: titleCase(m.city), address: m.address, starts_at: m.when,
      duration_min: Number(m.duration || 60), contact: m.contact, objective: m.objective,
      deal_value: m.deal_value, deal_stage: m.deal_stage, deal_link: m.deal_link, notes: m.notes,
      bde_id: by, bde_name: people.find(p => p.id === by).name,
      confirmed: m.tagged || [], tagged: [], status: 'open', channel: env.CHANNEL_ID, trip_id: m.trip ? Number(m.trip) : null,
    }));
  }
  ctx.waitUntil(postNewVisits(env, ids, by).catch(err => console.error('postNewVisits (dashboard)', err && err.stack || err)));
  return json({ ok: true, count: ids.length });
}

function formCount(view) {
  try { return Math.max(1, Math.min(MAX_MEETINGS, JSON.parse(view.private_metadata || '{}').n || 1)); } catch { return 1; }
}

// Posts one card per meeting (in date order), then one combined DM per tagged traveller.
async function postNewVisits(env, ids, submitter) {
  const visits = [];
  for (const id of ids) visits.push(await getVisit(env, id));
  visits.sort((a, b) => a.starts_at - b.starts_at);
  // Store the BDE's display name (Slack payloads only carry the username).
  const info = await slackApi(env, 'users.info', { user: submitter });
  const realName = info.ok && (info.user.profile?.real_name || info.user.real_name);
  if (realName) for (const v of visits) { await updateVisit(env, v.id, { bde_name: realName }); v.bde_name = realName; }
  const failed = [];
  for (const v of visits) {
    const post = await slackApi(env, 'chat.postMessage', {
      channel: v.channel, text: cardText(v) + (v.confirmed.length ? ` - going: ${mentions(v.confirmed)}` : ' - needs a traveller'),
      blocks: cardBlocks(v, await getTrip(env, v.trip_id), env), unfurl_links: false,
    });
    if (!post.ok) failed.push(`${v.company} (visit #${v.id}): ${post.error}`);
    else {
      const link = await slackApi(env, 'chat.getPermalink', { channel: post.channel, message_ts: post.ts });
      await updateVisit(env, v.id, { channel: post.channel, message_ts: post.ts, permalink: link.ok ? link.permalink : null });
    }
    await logAction(env, v.id, submitter, 'created', ids.length > 1 ? `batch of ${ids.length}` : '');
  }
  if (failed.length) {
    await dm(env, submitter, `:warning: Saved, but these could not be posted in the channel:\n• ${failed.join('\n• ')}\nIf it says not_in_channel, ask Jordan to add the Travel Plans app to the channel.`);
  }
  const fresh = [];
  for (const v of visits) fresh.push(await getVisit(env, v.id));
  const byTraveller = new Map();
  for (const v of fresh) for (const u of v.confirmed) byTraveller.set(u, [...(byTraveller.get(u) || []), v]);
  for (const [u, list] of byTraveller) await askTraveller(env, list, u, submitter);
  for (const v of fresh) {
    const eventId = await syncEvent(env, v);
    if (eventId !== v.gcal_event_id) await updateVisit(env, v.id, { gcal_event_id: eventId });
  }
  // Tell each trip's thread what was booked into it, and refresh its free-slot count.
  const byTrip = new Map();
  for (const v of fresh) if (v.trip_id) byTrip.set(v.trip_id, [...(byTrip.get(v.trip_id) || []), v]);
  for (const [tripId, list] of byTrip) {
    await refreshTrip(env, tripId, `:round_pushpin: <@${submitter}> booked ${list.map(v => `*${esc(v.company)}* (${fmtWhen(v.starts_at)})`).join(', ')} into this trip.`);
  }
}

async function openTrips(env) {
  return listTrips(env, isoFromTs(now()), { openOnly: true });
}

// The traveller's meetings (asked or going) during the trip's dates, whichever form they came from.
async function tripMeetings(env, trip) {
  const start = dayStartTs(dayFromISO(trip.from_day)), end = dayStartTs(dayFromISO(trip.to_day) + 1);
  return (await listVisits(env, start)).filter(v => v.status !== 'cancelled' && v.starts_at < end &&
    (v.confirmed.includes(trip.traveller_id) || v.tagged.includes(trip.traveller_id) || v.trip_id === trip.id));
}

function tripMessage(env, trip, visits) {
  return {
    text: `${travellerName(env, trip.traveller_id)} is going to ${trip.city}, ${fmtTripRange(trip)}. Book client meetings into this trip.`,
    blocks: tripBlocks(env, trip, visits, tripFreeSlots(trip, visits), env.DASHBOARD_URL),
  };
}

async function announceTrip(env, tripId, creator) {
  const trip = await getTrip(env, tripId);
  const msg = tripMessage(env, trip, await tripMeetings(env, trip));
  const post = await slackApi(env, 'chat.postMessage', { channel: trip.channel, unfurl_links: false, text: '<!here> ' + msg.text, blocks: msg.blocks });
  if (!post.ok) {
    await dm(env, creator, `:warning: The ${trip.city} trip was saved (trip #${trip.id}) but could not be announced (${post.error}). If it says not_in_channel, ask Jordan to add the Travel Plans app to the channel.`);
    return;
  }
  const link = await slackApi(env, 'chat.getPermalink', { channel: post.channel, message_ts: post.ts });
  await updateTrip(env, trip.id, { channel: post.channel, message_ts: post.ts, permalink: link.ok ? link.permalink : null });
}

async function refreshTrip(env, tripId, note) {
  const trip = await getTrip(env, tripId);
  if (!trip || !trip.message_ts) return;
  const msg = tripMessage(env, trip, await tripMeetings(env, trip));
  await slackApi(env, 'chat.update', { channel: trip.channel, ts: trip.message_ts, text: msg.text, blocks: msg.blocks });
  if (note) await slackApi(env, 'chat.postMessage', { channel: trip.channel, thread_ts: trip.message_ts, text: note, unfurl_links: false });
}

// DM an assigned traveller (one DM for a whole batch). Information only: booked means going.
export async function askTraveller(env, visitOrList, uid, askedBy) {
  const list = Array.isArray(visitOrList) ? visitOrList : [visitOrList];
  const head = list.length === 1
    ? `:round_pushpin: <@${askedBy}> booked you on an on-site meeting. It is on your calendar.`
    : `:round_pushpin: <@${askedBy}> booked you on ${list.length} on-site meetings. They are on your calendar.`;
  const blocks = [{ type: 'section', text: { type: 'mrkdwn', text: head } }];
  for (const v of list.slice(0, 15)) {
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*${esc(v.company)}*, ${esc(v.city)} - ${fmtWhen(v.starts_at)}
*Objective:* ${esc(v.objective || '-').slice(0, 500)}${v.permalink ? `
<${v.permalink}|Open the card>` : ''}` } });
  }
  const text = `${head} ${list.map(v => `${v.company} (${v.city}, ${fmtWhen(v.starts_at)})`).join('; ')}`;
  return dm(env, uid, text, blocks);
}

// Re-render the card, add a thread note, and sync the calendar event.
async function afterChange(env, id, note) {
  const v = await getVisit(env, id);
  if (v.channel && v.message_ts) {
    await slackApi(env, 'chat.update', { channel: v.channel, ts: v.message_ts, text: cardText(v), blocks: cardBlocks(v, await getTrip(env, v.trip_id), env) });
    if (note) await slackApi(env, 'chat.postMessage', { channel: v.channel, thread_ts: v.message_ts, text: note, unfurl_links: false });
  }
  const eventId = await syncEvent(env, v);
  if (eventId !== v.gcal_event_id) await updateVisit(env, id, { gcal_event_id: eventId });
  // Keep trip announcements' meeting lists and free-slot counts current.
  const people = new Set([...v.confirmed, ...v.tagged, ...(v.declined || [])]);
  for (const t of await openTrips(env)) {
    if (v.trip_id === t.id || people.has(t.traveller_id)) await refreshTrip(env, t.id, null);
  }
}

function titleCase(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}
