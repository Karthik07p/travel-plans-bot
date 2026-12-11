// Slack plumbing: request signing, Web API calls, the meeting card and the modals.
import { travellers, travellerName, mentions, esc, fmtWhen, mapsLink, stateOf, isOpen, fmtTripRange } from './shared.js';

const enc = s => new TextEncoder().encode(s);

export async function verifySlack(request, rawBody, secret) {
  const ts = request.headers.get('x-slack-request-timestamp');
  const sig = request.headers.get('x-slack-signature');
  if (!ts || !sig || !secret) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // replay guard
  const key = await crypto.subtle.importKey('raw', enc(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc(`v0:${ts}:${rawBody}`));
  const expected = 'v0=' + [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

const FORM_METHODS = new Set(['users.info', 'chat.getPermalink', 'conversations.replies', 'conversations.members', 'users.list']);

export async function slackApi(env, method, payload) {
  if (env.DRY_RUN === '1') {
    console.log(`[DRY slack] ${method} ${JSON.stringify(payload).slice(0, 400)}`);
    // Same shapes as real Slack: conversations.open -> channel object, chat.postMessage -> channel id string.
    const fake = { ok: true, ts: (Date.now() / 1000).toFixed(6), channel: method === 'conversations.open' ? { id: 'DDRY' } : payload.channel };
    if (method === 'conversations.members') fake.members = travellers(env).map(t => t.slack);
    if (method === 'users.list') fake.members = travellers(env).map(t => ({ id: t.slack, name: t.name.toLowerCase(), real_name: t.name, profile: { real_name: t.name } }));
    if (method === 'users.info') fake.user = { real_name: `Test ${payload.user}`, profile: { real_name: `Test ${payload.user}` } };
    if (method === 'chat.getPermalink') fake.permalink = `https://example.slack.com/archives/${payload.channel}/p${String(payload.message_ts).replace('.', '')}`;
    return fake;
  }
  // Slack's read methods (users.info, chat.getPermalink) only take form-encoded arguments.
  const form = FORM_METHODS.has(method);
  const r = await fetch('https://slack.com/api/' + method, {
    method: 'POST',
    headers: {
      'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json; charset=utf-8',
      authorization: 'Bearer ' + env.SLACK_BOT_TOKEN,
    },
    body: form ? new URLSearchParams(payload).toString() : JSON.stringify(payload),
  });
  const j = await r.json();
  if (!j.ok) console.error(`slack ${method} failed: ${j.error}`);
  return j;
}

export async function dm(env, userId, text, blocks) {
  const open = await slackApi(env, 'conversations.open', { users: userId });
  if (!open.ok) return open;
  return slackApi(env, 'chat.postMessage', { channel: open.channel.id, text, blocks, unfurl_links: false });
}

export async function respond(env, responseUrl, body) {
  if (!responseUrl) return;
  if (env.DRY_RUN === '1') { console.log(`[DRY respond] ${JSON.stringify(body).slice(0, 300)}`); return; }
  await fetch(responseUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

// ---------- The meeting card ----------

function statusLine(v) {
  const st = stateOf(v);
  if (st === 'needs') return ':red_circle: *Needs a traveller* - nobody is assigned yet';
  if (st === 'tagged') return `:large_yellow_circle: *Waiting for a yes from* ${mentions(v.tagged)}`;
  if (st === 'confirmed') return `:white_check_mark: *Going:* ${mentions(v.confirmed)}`
    + (v.tagged.filter(u => !v.confirmed.includes(u)).length ? `  |  still asked: ${mentions(v.tagged.filter(u => !v.confirmed.includes(u)))}` : '');
  if (st === 'visited') return `:checkered_flag: *Visited* - ${esc(v.outcome || '')}`;
  return ':heavy_multiplication_x: *Cancelled*';
}

export function cardText(v) {
  return `On-site meeting: ${v.company}, ${v.city} - ${fmtWhen(v.starts_at)}`;
}

export function cardBlocks(v, trip = null, env = null) {
  const fields = [
    `*When*\n${fmtWhen(v.starts_at)}${v.reschedule_count ? `  _(rescheduled x${v.reschedule_count})_` : ''}`,
    `*Where*\n${esc(v.city)} - <${mapsLink(v)}|${v.address && !/^https?:/i.test(v.address) ? esc(v.address).slice(0, 80) : 'Open in Maps'}>`,
    `*Meeting with*\n${esc(v.contact || '-')}`,
    `*Logged by*\n${v.bde_id ? `<@${v.bde_id}>` : esc(v.bde_name || '-')}`,
  ];
  if (v.deal_value || v.deal_stage) {
    fields.push(`*Deal*\n${esc([v.deal_value, v.deal_stage].filter(Boolean).join(' - '))}${v.deal_link ? ` (<${v.deal_link}|CRM>)` : ''}`);
  }
  const blocks = [
    { type: 'header', text: { type: 'plain_text', text: `On-site: ${v.company} - ${v.city}`.slice(0, 150) } },
    { type: 'section', fields: fields.map(t => ({ type: 'mrkdwn', text: t.slice(0, 2000) })) },
  ];
  if (v.objective) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*Objective*\n${esc(v.objective).slice(0, 2900)}` } });
  if (v.notes) blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `Notes: ${esc(v.notes).slice(0, 2900)}` }] });
  if (trip && env) blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `:airplane: Part of ${esc(travellerName(env, trip.traveller_id))}'s ${esc(trip.city)} trip, ${fmtTripRange(trip)}` }] });
  blocks.push({ type: 'section', text: { type: 'mrkdwn', text: statusLine(v) } });
  if (isOpen(v)) blocks.push(actionButtons(v));
  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `Visit #${v.id}` }] });
  return blocks;
}

export function actionButtons(v, { compact = false } = {}) {
  const id = String(v.id);
  const els = [];
  if (!compact) {
    els.push(
      { type: 'button', action_id: 'reassign', text: { type: 'plain_text', text: 'Tag / reassign' }, value: id },
      { type: 'button', action_id: 'reschedule', text: { type: 'plain_text', text: 'Reschedule' }, value: id },
      { type: 'button', action_id: 'edit', text: { type: 'plain_text', text: 'Edit details' }, value: id },
      { type: 'button', action_id: 'visited', text: { type: 'plain_text', text: 'Mark visited' }, value: id },
      {
        type: 'button', action_id: 'cancel', text: { type: 'plain_text', text: 'Cancel meeting' }, style: 'danger', value: id,
        confirm: {
          title: { type: 'plain_text', text: 'Cancel this meeting?' },
          text: { type: 'mrkdwn', text: `This marks *${esc(v.company)}* as cancelled and removes it from the visits calendar.` },
          confirm: { type: 'plain_text', text: 'Yes, cancel it' }, deny: { type: 'plain_text', text: 'Keep it' },
        },
      },
    );
  }
  return { type: 'actions', block_id: `visit_${id}`, elements: els };
}

export function openFormMessage(dashboardUrl) {
  const guide = [
    '*How to use this channel*',
    '',
    '*BDEs: booked an in-person meeting?*',
    '1. Click *Log on-site meeting* below (or type `/visit`). You can add up to 6 meetings in one form.',
    '2. Fill in company, city, date and time, and the deal. Choose the traveller who should go (they are booked and get the invite), or leave it empty.',
    '3. Each meeting gets its own card here. Untagged ones show as *Needs someone*.',
    '4. Something wrong or changed? Press *Edit details* on the card. Anyone in the channel can do this.',
    '',
    '*Travellers*',
    '• Press *I\'ll go* on a meeting card. It goes on the shared *AXIS On-site Visits* calendar and you get the invite.',
    '• Going to a city anyway? Type `/trip` with the city and dates. Everyone is told, and BDEs can book meetings into your trip with *Book a meeting in this trip*.',
    '• After the meeting, press *Mark visited*. Plans changed? Use *Cancel meeting* on the card.',
    '',
    '*Everyone*',
    '• Every weekday morning at 9:30 (Mon to Fri) the bot posts here which meetings in the next 14 days still need a traveller, and reminds travellers the working day before (on Friday for weekend and Monday meetings).',
  ];
  if (dashboardUrl) guide.push(`• See all meetings and who is where on the <${dashboardUrl}|dashboard> (ask the admin for the password).`);
  return {
    text: 'How to use this channel',
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: guide.join('\n') } },
      { type: 'actions', elements: [{ type: 'button', action_id: 'open_form', style: 'primary', text: { type: 'plain_text', text: 'Log on-site meeting' }, value: 'new' }] },
    ],
  };
}

// ---------- Modals ----------

function travellerOptions(env) {
  return travellers(env).map(t => ({ text: { type: 'plain_text', text: t.name }, value: t.slack }));
}

const input = (block_id, label, element, optional = false, hint) => ({
  type: 'input', block_id, optional, label: { type: 'plain_text', text: label }, element: { action_id: 'v', ...element },
  ...(hint ? { hint: { type: 'plain_text', text: hint } } : {}),
});

export const MAX_MEETINGS = 6; // Slack allows 100 blocks per modal; one meeting uses 13.

const opt = (text, value) => ({ text: { type: 'plain_text', text }, value });
export const DURATION_CHOICES = [['30 min', '30'], ['1 hour', '60'], ['1.5 hours', '90'], ['2 hours', '120'], ['Half day', '240']];
export const STAGE_CHOICES = ['First meeting', 'Demo done', 'Proposal sent', 'Negotiation', 'Renewal / expansion', 'Other'];
const DURATIONS = DURATION_CHOICES.map(([t, v]) => opt(t, v));
const STAGES = STAGE_CHOICES.map(s => opt(s, s));

// One meeting's inputs. `pre` holds values to show (kept when the form grows or shrinks).
// With { edit: true } it leaves out the trip and "Who should go?" fields (Tag / reassign handles people).
function meetingBlocks(env, i, pre = {}, total = 1, trips = [], { edit = false } = {}) {
  const p = `m${i}_`;
  const tOpts = travellerOptions(env);
  const text = (max, extra = {}) => ({ type: 'plain_text_input', max_length: max, ...extra });
  const withInit = (key, el) => {
    const val = pre[key];
    if (val === undefined || val === null || (Array.isArray(val) && !val.length)) return el;
    if (el.type === 'datetimepicker') return { ...el, initial_date_time: val };
    if (el.type === 'static_select') { const o = el.options.find(o => o.value === val); return o ? { ...el, initial_option: o } : el; }
    if (el.type === 'multi_static_select') { const os = el.options.filter(o => val.includes(o.value)); return os.length ? { ...el, initial_options: os } : el; }
    return { ...el, initial_value: String(val) };
  };
  const f = (key, label, el, optional = false, hint) => input(p + key, label, withInit(key, el), optional, hint);
  const blocks = [];
  if (total > 1 || i > 1) blocks.push({ type: 'divider' }, { type: 'header', text: { type: 'plain_text', text: `Meeting ${i}` } });
  if (trips.length && !edit) {
    blocks.push(f('trip', 'Part of a trip?', { type: 'static_select', options: trips.map(t => tripOption(env, t)) }, true,
      'Pick the trip if this meeting is for someone already travelling there. They are asked automatically.'));
  }
  blocks.push(
    f('company', 'Company', text(120)),
    f('city', 'City', text(60, { placeholder: { type: 'plain_text', text: 'e.g. Mumbai' } })),
    f('address', 'Address or Google Maps link', text(300), true),
    f('when', 'Date and time (IST)', { type: 'datetimepicker' }),
    f('duration', 'Expected length', { type: 'static_select', options: DURATIONS }),
    f('contact', 'Meeting with (name + designation)', text(200)),
    f('objective', 'Objective of the meeting', text(1000, { multiline: true })),
    f('deal_value', 'Deal value', text(60, { placeholder: { type: 'plain_text', text: 'e.g. 40 L / year' } }), true),
    f('deal_stage', 'Deal stage', { type: 'static_select', options: STAGES }, true),
    f('deal_link', 'Freshsales deal link', { type: 'url_text_input' }, true),
  );
  if (tOpts.length && !edit) {
    blocks.push(f('tagged', 'Who should go?', { type: 'multi_static_select', options: tOpts }, true,
      'They get a Slack notification. Leave empty if you are not sure; it shows as "Needs a traveller".'));
  }
  blocks.push(f('notes', 'Anything else (parking, security pass, who else attends)', text(1000, { multiline: true }), true));
  return blocks;
}

// meetings = array of prefill objects, one per meeting (length 1..MAX_MEETINGS).
export function newVisitModal(env, meetings = [{}], trips = []) {
  const n = Math.max(1, Math.min(MAX_MEETINGS, meetings.length));
  const blocks = [];
  for (let i = 1; i <= n; i++) blocks.push(...meetingBlocks(env, i, { duration: '60', ...meetings[i - 1] }, n, trips));
  const buttons = [];
  if (n < MAX_MEETINGS) buttons.push({ type: 'button', action_id: 'add_meeting', text: { type: 'plain_text', text: '+ Add another meeting' }, value: 'add' });
  if (n > 1) buttons.push({ type: 'button', action_id: 'remove_meeting', text: { type: 'plain_text', text: 'Remove last meeting' }, value: 'remove' });
  blocks.push({ type: 'divider' }, { type: 'actions', block_id: 'form_controls', elements: buttons });
  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `Up to ${MAX_MEETINGS} meetings per form. Each one gets its own card so it can be assigned separately.` }] });
  return {
    type: 'modal', callback_id: 'new_visit', private_metadata: JSON.stringify({ n }),
    title: { type: 'plain_text', text: n > 1 ? `${n} on-site meetings` : 'On-site meeting' },
    submit: { type: 'plain_text', text: n > 1 ? `Post all ${n}` : 'Post' }, close: { type: 'plain_text', text: 'Cancel' },
    blocks,
  };
}

// Splits the flat form values (m1_company, m2_city, ...) into one object per meeting.
export function splitMeetings(vals, n) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const m = {};
    for (const [k, v] of Object.entries(vals)) if (k.startsWith(`m${i}_`)) m[k.slice(`m${i}_`.length)] = v;
    out.push(m);
  }
  return out;
}

// The same form as /visit, filled in with the meeting as it is now. Fields: m1_company, m1_city, ...
export function editVisitModal(env, v) {
  const pre = {
    company: v.company, city: v.city, address: v.address, when: v.starts_at, duration: String(v.duration_min || 60),
    contact: v.contact, objective: v.objective, deal_value: v.deal_value, deal_stage: v.deal_stage, deal_link: v.deal_link, notes: v.notes,
  };
  return {
    type: 'modal', callback_id: 'edit_visit', private_metadata: String(v.id),
    title: { type: 'plain_text', text: 'Edit meeting' },
    submit: { type: 'plain_text', text: 'Save changes' }, close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      { type: 'context', elements: [{ type: 'mrkdwn', text: 'Change what is wrong and press *Save changes*. To change who goes, use *Tag / reassign* on the card.' }] },
      ...meetingBlocks(env, 1, pre, 1, [], { edit: true }),
    ],
  };
}

export function reassignModal(env, v) {
  const opts = travellerOptions(env);
  const current = [...new Set([...v.tagged, ...v.confirmed])];
  const initial = opts.filter(o => current.includes(o.value));
  const el = { type: 'multi_static_select', options: opts };
  if (initial.length) el.initial_options = initial;
  return {
    type: 'modal', callback_id: 'reassign', private_metadata: String(v.id),
    title: { type: 'plain_text', text: 'Tag / reassign' },
    submit: { type: 'plain_text', text: 'Save' }, close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `*${esc(v.company)}*, ${esc(v.city)} - ${fmtWhen(v.starts_at)}` } },
      input('tagged', 'Who should go?', el, true, 'Newly added people are notified. Anyone removed is taken off the meeting.'),
    ],
  };
}

export function rescheduleModal(v) {
  return {
    type: 'modal', callback_id: 'reschedule', private_metadata: String(v.id),
    title: { type: 'plain_text', text: 'Reschedule' },
    submit: { type: 'plain_text', text: 'Save' }, close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `*${esc(v.company)}*, ${esc(v.city)}\nNow: ${fmtWhen(v.starts_at)}` } },
      input('when', 'New date and time (IST)', { type: 'datetimepicker', initial_date_time: v.starts_at }),
      input('reason', 'Reason', { type: 'plain_text_input', max_length: 300 }, true),
    ],
  };
}

export function visitedModal(v) {
  return {
    type: 'modal', callback_id: 'visited', private_metadata: String(v.id),
    title: { type: 'plain_text', text: 'Mark visited' },
    submit: { type: 'plain_text', text: 'Save' }, close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `*${esc(v.company)}*, ${esc(v.city)} - ${fmtWhen(v.starts_at)}` } },
      input('outcome', 'How did it go? Next step?', { type: 'plain_text_input', multiline: true, max_length: 1000 }),
    ],
  };
}

// Reads view.state.values into a flat object keyed by block_id.
export function readValues(view) {
  const out = {};
  for (const [block, actions] of Object.entries(view.state?.values || {})) {
    const a = actions.v;
    if (!a) continue;
    if (a.type === 'datetimepicker') out[block] = a.selected_date_time ?? null;
    else if (a.type === 'datepicker') out[block] = a.selected_date ?? null;
    else if (a.type === 'multi_static_select') out[block] = (a.selected_options || []).map(o => o.value);
    else if (a.type === 'static_select') out[block] = a.selected_option ? a.selected_option.value : null;
    else out[block] = (a.value ?? '').trim() || null;
  }
  return out;
}

// ---------- Trips ----------

export function tripOption(env, t) {
  return opt(`${travellerName(env, t.traveller_id)}, ${t.city}, ${fmtTripRange(t)}`.slice(0, 75), String(t.id));
}

export function newTripModal(env, uid) {
  const tOpts = travellerOptions(env);
  const me = tOpts.find(o => o.value === uid);
  const who = { type: 'static_select', options: tOpts };
  if (me) who.initial_option = me;
  return {
    type: 'modal', callback_id: 'new_trip',
    title: { type: 'plain_text', text: 'Announce a trip' },
    submit: { type: 'plain_text', text: 'Announce' }, close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: 'All BDEs are told, and can book client meetings into these dates.' } },
      input('traveller', 'Who is travelling?', who),
      input('city', 'City', { type: 'plain_text_input', max_length: 60, placeholder: { type: 'plain_text', text: 'e.g. Dubai' } }),
      input('from', 'First day there', { type: 'datepicker' }),
      input('to', 'Last day there', { type: 'datepicker' }),
      input('base', 'Staying near (optional)', { type: 'plain_text_input', max_length: 120, placeholder: { type: 'plain_text', text: 'e.g. Business Bay' } }, true),
      input('notes', 'Notes for BDEs (optional)', { type: 'plain_text_input', multiline: true, max_length: 500, placeholder: { type: 'plain_text', text: 'e.g. Prefer mornings; free for dinners' } }, true),
    ],
  };
}

// The announcement in the channel; re-rendered whenever a meeting in the trip changes.
export function tripBlocks(env, trip, visits, freeSlots, dashboardUrl) {
  const name = travellerName(env, trip.traveller_id);
  const cancelled = trip.status === 'cancelled';
  const list = visits.length
    ? visits.map(v => `• ${fmtWhen(v.starts_at)}: *${esc(v.company)}*${v.confirmed.length ? '' : ' _(not confirmed yet)_'}, booked by ${v.bde_id ? `<@${v.bde_id}>` : esc(v.bde_name || '')}`).join('\n')
    : '_No meetings booked yet._';
  const blocks = [
    { type: 'section', text: { type: 'mrkdwn', text: `${cancelled ? ':heavy_multiplication_x: ~' : ':airplane: '}*${esc(name)} is going to ${esc(trip.city)}*, ${fmtTripRange(trip)}${cancelled ? '~ *Trip cancelled*' : ''}` } },
  ];
  if (!cancelled) {
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text:
      `*Booked so far*\n${list.slice(0, 2600)}\n\n*Free to book:* ${freeSlots} one-hour slot${freeSlots === 1 ? '' : 's'} (9 am to 6 pm, with an hour kept between meetings)` +
      (trip.base_area ? `\n*Staying near:* ${esc(trip.base_area)}` : '') + (trip.notes ? `\n*Notes:* ${esc(trip.notes)}` : '') } });
    const els = [{ type: 'button', action_id: 'book_trip', style: 'primary', text: { type: 'plain_text', text: 'Book a meeting in this trip' }, value: String(trip.id) }];
    if (dashboardUrl) els.push({ type: 'button', action_id: 'open_schedule', text: { type: 'plain_text', text: `See ${name}'s schedule` }, url: `${dashboardUrl}?tab=schedules&who=${encodeURIComponent(name)}&week=${trip.from_day}` });
    els.push({ type: 'button', action_id: 'cancel_trip', text: { type: 'plain_text', text: 'Cancel trip' }, value: String(trip.id),
      confirm: { title: { type: 'plain_text', text: 'Cancel this trip?' }, text: { type: 'mrkdwn', text: 'Meetings already booked stay; BDEs are told the trip is off.' },
        confirm: { type: 'plain_text', text: 'Yes, cancel' }, deny: { type: 'plain_text', text: 'Keep it' } } });
    blocks.push({ type: 'actions', block_id: `trip_${trip.id}`, elements: els });
  }
  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `Trip #${trip.id}` }] });
  return blocks;
}

// Everyone in the travel channel (for the dashboard's "Booked by" list), cached for an hour.
let peopleCache = { at: 0, list: [] };
export async function channelPeople(env) {
  if (peopleCache.list.length && Date.now() - peopleCache.at < 3600e3) return peopleCache.list;
  const mem = await slackApi(env, 'conversations.members', { channel: env.CHANNEL_ID, limit: 200 });
  if (!mem.ok) return peopleCache.list.length ? peopleCache.list : travellers(env).map(t => ({ id: t.slack, name: t.name }));
  const ids = new Set(mem.members);
  const all = await slackApi(env, 'users.list', { limit: 400 });
  if (!all.ok) return peopleCache.list.length ? peopleCache.list : travellers(env).map(t => ({ id: t.slack, name: t.name }));
  const list = all.members
    .filter(u => ids.has(u.id) && !u.deleted && !u.is_bot && u.id !== 'USLACKBOT')
    .map(u => ({ id: u.id, name: u.profile?.real_name || u.real_name || u.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  peopleCache = { at: Date.now(), list };
  return list;
}
