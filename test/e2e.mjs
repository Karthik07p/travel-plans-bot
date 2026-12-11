// Local end-to-end test against `wrangler dev` (DRY_RUN=1). Sends signed Slack payloads and checks responses.
// Usage: node test/e2e.mjs [baseUrl]   (default http://127.0.0.1:8787)
import crypto from 'node:crypto';
import { cardBlocks } from '../src/slack.js';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const SECRET = 'local-test-secret';
const H = 3600, DAY = 86400, now = Math.floor(Date.now() / 1000);
let pass = 0, fail = 0;
const check = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

async function slack(path, body, { badSig = false } = {}) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = 'v0=' + crypto.createHmac('sha256', badSig ? 'wrong' : SECRET).update(`v0:${ts}:${body}`).digest('hex');
  return fetch(BASE + path, { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-slack-request-timestamp': String(ts), 'x-slack-signature': sig } });
}
const interact = (payload, opts) => slack('/slack/interactions', new URLSearchParams({ payload: JSON.stringify(payload) }).toString(), opts);
const auth = { authorization: 'Basic ' + Buffer.from('x:local-pass').toString('base64') };
const visits = async () => (await fetch(BASE + '/api/visits', { headers: auth })).json();
const wait = ms => new Promise(r => setTimeout(r, ms));

// Builds view.state.values like Slack does.
const txt = v => ({ v: { type: 'plain_text_input', value: v } });
const dt = v => ({ v: { type: 'datetimepicker', selected_date_time: v } });
const sel = v => ({ v: { type: 'static_select', selected_option: v ? { value: v } : null } });
const multi = vs => ({ v: { type: 'multi_static_select', selected_options: vs.map(value => ({ value })) } });
function meeting(i, m) {
  const p = `m${i}_`;
  return {
    [p + 'company']: txt(m.company), [p + 'city']: txt(m.city), [p + 'address']: txt(m.address ?? null),
    [p + 'when']: dt(m.when), [p + 'duration']: sel('60'), [p + 'contact']: txt(m.contact || 'A. Person, GM Projects'),
    [p + 'objective']: txt(m.objective || 'Demo AXIS CDE to the PMC team'), [p + 'deal_value']: txt(m.deal ?? null),
    [p + 'deal_stage']: sel(m.stage ?? null), [p + 'deal_link']: { v: { type: 'url_text_input', value: m.link ?? null } },
    [p + 'tagged']: multi(m.tagged || []), [p + 'notes']: txt(null),
    ...(m.trip ? { [p + 'trip']: sel(String(m.trip)) } : {}),
  };
}
const user = id => ({ id, name: id.toLowerCase(), username: id.toLowerCase() });
const submitNew = (meetings, who = 'UBDE1') => interact({
  type: 'view_submission', user: user(who),
  view: { callback_id: 'new_visit', private_metadata: JSON.stringify({ n: meetings.length }), state: { values: Object.assign({}, ...meetings.map((m, i) => meeting(i + 1, m))) } },
});
const button = (action_id, value, who, extra = {}) => interact({
  type: 'block_actions', user: user(who), trigger_id: 't1', response_url: '', container: { channel_id: 'CTEST0001' },
  actions: [{ action_id, value: String(value) }], ...extra,
});

// 1. Security
check('bad signature rejected', (await slack('/slack/commands', 'text=', { badSig: true })).status === 401);
check('dashboard needs login', (await fetch(BASE + '/', { redirect: 'manual' })).status === 302);

// 2. /visit pin and /visit
let r = await slack('/slack/commands', new URLSearchParams({ text: 'pin', channel_id: 'CTEST0001', trigger_id: 't' }).toString());
check('/visit pin replies', r.status === 200 && (await r.json()).text.includes('Pin'));
r = await slack('/slack/commands', new URLSearchParams({ text: '', trigger_id: 't' }).toString());
check('/visit opens form', r.status === 200);

// 3. Form grows / shrinks
r = await interact({ type: 'block_actions', user: user('UBDE1'), trigger_id: 't', actions: [{ action_id: 'add_meeting', value: 'add' }],
  view: { id: 'V1', hash: 'h', private_metadata: JSON.stringify({ n: 1 }), state: { values: meeting(1, { company: 'Bluepeak', city: 'Mumbai', when: now + 3 * DAY }) } } });
check('add another meeting', r.status === 200);

// 4. Validation: past date + bad link
r = await submitNew([{ company: 'Past Co', city: 'Pune', when: now - 2 * DAY }, { company: 'X', city: 'Pune', when: now + DAY, link: 'freshsales' }]);
let j = await r.json();
check('past date + bad link refused', j.response_action === 'errors' && j.errors.m1_when && j.errors.m2_deal_link, JSON.stringify(j.errors));

// 5. Multi-meeting submit (3 meetings, one form)
const prior = await visits(); const before = prior.length; const maxId = Math.max(0, ...prior.map(v => v.id));
r = await submitNew([
  { company: 'Northgate Builders', city: 'mumbai', when: now + 3 * DAY + 5 * H, tagged: ['UJORDAN'], deal: '60 L', stage: 'Proposal sent' },
  { company: 'Harbor Projects', city: 'Mumbai', when: now + 4 * DAY + 2 * H, tagged: ['UJORDAN', 'UCASEY'] },
  { company: 'Ridgeline Rail', city: 'Ahmedabad', when: now + 10 * DAY },
]);
check('3-meeting form accepted', (await r.json()).response_action === 'clear');
await wait(1500);
let all = await visits();
const created = all.filter(v => v.id > maxId).sort((x, y) => x.id - y.id);
check('3 visits stored', all.length === before + 3, `${before} -> ${all.length}`);
check('BDE real name stored', created.every(v => v.bde_name === 'Test UBDE1'));
check('city title-cased', created.some(v => v.city === 'Mumbai' && v.company === 'Northgate Builders'));
check('cards posted (message_ts set)', created.every(v => v.message_ts && v.permalink));
check('calendar events made', created.every(v => v.gcal_event_id));
const [northgate, harbor, ridgeline] = created;

// 6. Booked means going: assigned travellers are confirmed at booking, no go / cant step
let a = (await visits()).find(v => v.id === northgate.id);
check('tagged traveller is booked straight away', a.confirmed.includes('UJORDAN') && !a.tagged.length, JSON.stringify({ c: a.confirmed, t: a.tagged }));
let t = (await visits()).find(v => v.id === harbor.id);
check('two travellers both booked', t.confirmed.includes('UJORDAN') && t.confirmed.includes('UCASEY') && !t.tagged.length);
check("no I'll go / Can't make it buttons on the card", !JSON.stringify(cardBlocks(a)).includes('"go"') && !JSON.stringify(cardBlocks(a)).includes('"cant"'));
await button('cant', harbor.id, 'UCASEY'); await wait(500);
t = (await visits()).find(v => v.id === harbor.id);
check("old Can't make it button changes nothing", t.confirmed.includes('UCASEY') && !t.declined.length);

// 7. Reassign via modal
r = await interact({ type: 'view_submission', user: user('UBDE1'), view: { callback_id: 'reassign', private_metadata: String(ridgeline.id), state: { values: { tagged: multi(['URILEY', 'UMORGAN']) } } } });
await wait(800);
let n = (await visits()).find(v => v.id === ridgeline.id);
check('reassign books two people', n.confirmed.length === 2 && n.confirmed.includes('URILEY') && !n.tagged.length);

// 8. Reschedule (past refused, future ok)
r = await interact({ type: 'view_submission', user: user('UBDE1'), view: { callback_id: 'reschedule', private_metadata: String(northgate.id), state: { values: { when: dt(now - DAY), reason: txt(null) } } } });
check('reschedule to past refused', (await r.json()).response_action === 'errors');
await interact({ type: 'view_submission', user: user('UBDE1'), view: { callback_id: 'reschedule', private_metadata: String(northgate.id), state: { values: { when: dt(now + 5 * DAY), reason: txt('Client asked') } } } });
await wait(800);
a = (await visits()).find(v => v.id === northgate.id);
check('reschedule after confirmation keeps traveller', a.starts_at === now + 5 * DAY && a.reschedule_count === 1 && a.confirmed.includes('UJORDAN'));

// 8b. Edit details (pre-filled form; anyone can edit)
const editForm = (id, m, who = 'UBDE2') => interact({ type: 'view_submission', user: user(who), view: { callback_id: 'edit_visit', private_metadata: String(id), state: { values: (() => { const x = meeting(1, m); delete x.m1_tagged; return x; })() } } });
r = await button('edit', ridgeline.id, 'UBDE2');
check('Edit details button opens the form', r.status === 200);
n = (await visits()).find(v => v.id === ridgeline.id);
j = await (await editForm(ridgeline.id, { company: 'Ridgeline Rail', city: 'Ahmedabad', when: now - DAY })).json();
check('edit to a past time refused', j.response_action === 'errors' && j.errors.m1_when, JSON.stringify(j.errors));
j = await (await editForm(ridgeline.id, { company: 'Ridgeline Rail', city: 'surat', when: now + 11 * DAY, contact: 'B. Person, CPM', deal: '1 Cr' })).json();
await wait(1000);
n = (await visits()).find(v => v.id === ridgeline.id);
check('edit saves new city, time, contact, deal', j.response_action === 'clear' && n.city === 'Surat' && n.starts_at === now + 11 * DAY && n.contact === 'B. Person, CPM' && n.deal_value === '1 Cr', JSON.stringify({ city: n.city, contact: n.contact, deal: n.deal_value }));
check('edit keeps the people booked', n.confirmed.length === 2 && n.confirmed.includes('URILEY') && n.reschedule_count === 1);

// 9. Visited + cancel
await interact({ type: 'view_submission', user: user('UJORDAN'), view: { callback_id: 'visited', private_metadata: String(northgate.id), state: { values: { outcome: txt('Good meeting, pilot next month') } } } });
await button('cancel', harbor.id, 'UBDE1'); await wait(1000);
all = await visits();
check('mark visited', all.find(v => v.id === northgate.id).status === 'visited');
const tc = all.find(v => v.id === harbor.id);
check('cancel removes calendar event', tc.status === 'cancelled' && !tc.gcal_event_id);
r = await button('reassign', harbor.id, 'UJORDAN');
check('buttons on a cancelled meeting are ignored', r.status === 200 && (await visits()).find(v => v.id === harbor.id).status === 'cancelled');

// 10. Trips: /trip, announcement, booking into a trip, cancel
const tripsNow = async () => (await fetch(BASE + '/api/trips', { headers: auth })).json();
const dp = v => ({ v: { type: 'datepicker', selected_date: v } });
const isoIn = d => new Date((Math.floor((now + 19800) / DAY) + d) * DAY * 1000).toISOString().slice(0, 10);
const tripForm = (from, to, who = 'UJORDAN') => interact({ type: 'view_submission', user: user(who), view: { callback_id: 'new_trip',
  state: { values: { traveller: sel('UJORDAN'), city: txt('dubai'), from: dp(from), to: dp(to), base: txt('Business Bay'), notes: txt(null) } } } });
r = await slack('/slack/commands', new URLSearchParams({ command: '/trip', text: '', trigger_id: 't', user_id: 'UJORDAN' }).toString());
check('/trip opens the trip form', r.status === 200);
j = await (await tripForm(isoIn(30), isoIn(28))).json();
check('trip ending before it starts refused', j.response_action === 'errors' && j.errors.to, JSON.stringify(j.errors));
const tripMax = Math.max(0, ...(await tripsNow()).map(t => t.id));
j = await (await tripForm(isoIn(30), isoIn(33))).json();
await wait(1200);
const trip = (await tripsNow()).find(t => t.id > tripMax);
check('trip saved + announced', j.response_action === 'clear' && trip && trip.city === 'Dubai' && trip.message_ts && trip.permalink, JSON.stringify(trip));
r = await button('book_trip', trip.id, 'UBDE2');
check('Book on this trip button opens the form', r.status === 200);
j = await (await submitNew([{ company: 'Outside Co', city: 'Dubai', when: now + 40 * DAY, trip: trip.id }], 'UBDE2')).json();
check('meeting outside the trip dates refused', j.response_action === 'errors' && j.errors.m1_when && j.errors.m1_when.includes('trip runs'), JSON.stringify(j.errors));
const vMax = Math.max(0, ...(await visits()).map(v => v.id));
const inTrip = Math.floor((now + 19800) / DAY + 31) * DAY - 19800 + 11 * H; // day 31, 11:00 IST
j = await (await submitNew([{ company: 'Meridian Engineering', city: 'Dubai', when: inTrip, trip: trip.id }], 'UBDE2')).json();
await wait(1500);
const booked = (await visits()).find(v => v.id > vMax);
check('meeting booked into trip (trip_id + traveller auto-tagged)', j.response_action === 'clear' && booked && booked.trip_id === trip.id && booked.confirmed.includes('UJORDAN'), JSON.stringify(booked && { trip_id: booked.trip_id, confirmed: booked.confirmed }));
await button('cancel_trip', trip.id, 'UBDE2'); await wait(600);
check('only the traveller can cancel a trip', (await tripsNow()).find(t => t.id === trip.id).status === 'open');
await button('cancel_trip', trip.id, 'UJORDAN'); await wait(800);
check('traveller cancels trip', (await tripsNow()).find(t => t.id === trip.id).status === 'cancelled');

// 10b. One-time card refresh link
check('card refresh needs password', (await fetch(BASE + '/admin/refresh-cards')).status === 401);
r = await fetch(BASE + '/admin/refresh-cards', { headers: auth });
const rt = await r.text();
check('card refresh redraws open cards only', r.status === 200 && /^Refreshed \d+ open meeting card/.test(rt) && !rt.includes('FAILED') && !rt.includes('Harbor Projects'), rt.split('\n')[0]);

// 11. Dashboard renders
r = await fetch(BASE + '/', { headers: auth });
const html = await r.text();
check('dashboard renders', r.status === 200 && html.includes('Future') && html.includes('Booked meeting') && html.includes('Schedules') && html.includes('Booked by') && html.includes('Ridgeline Rail') && !html.includes('__DATA__'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
