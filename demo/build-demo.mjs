// Builds demo/index.html: the real dashboard page rendered from invented data, with no server behind it.
// Every company, person and number here is made up. Dates are shifted in the browser so the demo always looks current.
//   node demo/build-demo.mjs
import fs from 'node:fs';
import { dashboardHtml } from '../src/dashboard.js';

const D = 86400, H = 3600;
const nowS = Math.floor(Date.now() / 1000);
const day0 = Math.floor((nowS + 19800) / D) * D - 19800;      // today 00:00 IST
const at = (d, hh, mm = 0) => day0 + d * D + hh * H + mm * 60;
const today = Math.floor((nowS + 19800) / D);
const iso = d => new Date((today + d) * D * 1000).toISOString().slice(0, 10);

const people = [
  { name: 'Jordan', slack: 'UJORDAN', home: 'Bengaluru' }, { name: 'Riley', slack: 'URILEY', home: 'Bengaluru' },
  { name: 'Morgan', slack: 'UMORGAN', home: 'Hyderabad' }, { name: 'Casey', slack: 'UCASEY', home: 'Mumbai' },
];
const env = { TRAVELLERS: JSON.stringify(people.map(p => ({ ...p, email: p.name.toLowerCase() + '@example.com' }))) };
const bdes = ['Avery', 'Quinn', 'Sage'];

const trips = [
  { id: 1, traveller_id: 'UJORDAN', city: 'Singapore', from_day: iso(22), to_day: iso(25), base_area: 'Marina Bay', notes: null, status: 'open', permalink: null },
  { id: 2, traveller_id: 'URILEY', city: 'Delhi', from_day: iso(8), to_day: iso(10), base_area: 'Connaught Place', notes: null, status: 'open', permalink: null },
  { id: 3, traveller_id: 'UMORGAN', city: 'Pune', from_day: iso(14), to_day: iso(15), base_area: 'Koregaon Park', notes: null, status: 'open', permalink: null },
];
// company, city, day offset, hour, contact, objective, value, stage, tagged, confirmed, status, outcome, trip
const rows = [
  ['Northgate Builders', 'Mumbai', 2, 11, 'Rahul M., GM Projects', 'Demo the document hub to the project team', '60 L / yr', 'Proposal sent', ['UJORDAN'], [], 'open', null, null],
  ['Harbor Projects', 'Mumbai', 3, 15, 'Priya S., Head of Digital Delivery', 'Close the pilot scope', '40 L / yr', 'Negotiation', [], ['UCASEY'], 'open', null, null],
  ['Cobalt Infra', 'Mumbai', 3, 10, 'Anil K., VP Planning', 'First intro and site walk', null, 'First meeting', [], [], 'open', null, null],
  ['Ridgeline Rail', 'Ahmedabad', 9, 11, 'S. Iyer, Project Manager', 'Package requirements for the rail corridor', '1.2 Cr', 'Demo done', ['URILEY', 'UMORGAN'], [], 'open', null, null],
  ['Lakeshore Metro', 'Bengaluru', 6, 14, 'R. Rao, Chief Engineer', 'Phase 3 document control', '80 L', 'Proposal sent', [], ['UMORGAN'], 'open', null, null],
  ['Pinecrest Developers', 'Bengaluru', 7, 11, 'M. Shetty, BIM Lead', 'Renewal and two new projects', '35 L', 'Renewal / expansion', [], [], 'open', null, null],
  ['Summit Rapid Transit', 'Delhi', 12, 10, 'A. Gupta, Director Projects', 'Present the project-control module', null, 'Demo done', ['UCASEY'], [], 'open', null, null],
  ['Redwood Estates', 'Pune', 20, 16, 'N. Joshi, Design Head', 'First meeting', null, 'First meeting', [], [], 'open', null, null],
  ['Granite Rail Works', 'Delhi', -5, 11, 'K. Singh, Chief GM', 'Tender clarification', '2 Cr', 'Negotiation', [], ['UCASEY'], 'visited', 'Shortlisted, commercial bid due next week', null],
  ['Keystone Construction', 'Chennai', -9, 15, 'V. Kumar, DGM BIM', 'Pilot review', '50 L', 'Demo done', [], ['UJORDAN'], 'visited', 'Pilot extended by 2 months', null],
  ['Atlas Engineering', 'Singapore', 22, 10, 'Omar H., BIM Director', 'Document hub for the harbour towers', 'SGD 60k', 'Proposal sent', [], ['UJORDAN'], 'open', null, 1],
  ['Tidewater Construction', 'Singapore', 23, 14, 'Sameer P., Digital Lead', 'First intro, bring the regional case studies', null, 'First meeting', ['UJORDAN'], [], 'open', null, 1],
  ['Bayline Transit Authority', 'Singapore', 24, 11, 'Procurement team', 'Pre-tender meeting for the line extension', 'SGD 150k', 'Demo done', [], ['UJORDAN'], 'open', null, 1],
  ['Orion Metro Phase 4', 'Delhi', 9, 15, 'P. Sharma, GM Design', 'Show the dashboards to the design cell', '90 L', 'Demo done', ['URILEY'], [], 'open', null, 2],
  ['Vantage Estates', 'Pune', 14, 11, 'D. Kulkarni, Head of Projects', 'Intro and scope', null, 'First meeting', [], ['UMORGAN'], 'open', null, 3],
];
const visits = rows.map(([company, city, d, h, contact, objective, value, stage, tagged, confirmed, status, outcome, trip], i) => ({
  id: i + 1, company, city, starts_at: at(d, h), duration_min: 60, address: null, notes: null, outcome, contact, objective, deal_value: value, deal_stage: stage,
  deal_link: null, bde_id: 'UBDE' + (i % 3 + 1), bde_name: bdes[i % 3], tagged, confirmed, status, permalink: null, trip_id: trip,
}));

let html = dashboardHtml(env, visits, trips, {
  people: bdes.map((n, i) => ({ id: 'UBDE' + (i + 1), name: n })).concat(people.map(p => ({ id: p.slack, name: p.name }))),
  durations: [['30 min', '30'], ['1 hour', '60'], ['1.5 hours', '90'], ['2 hours', '120'], ['Half day', '240']],
  stages: ['First meeting', 'Demo done', 'Proposal sent', 'Negotiation', 'Renewal / expansion'],
});

// Evergreen dates: shift the data by whole days to today, and make the booking form harmless.
const shim = `<script>(function(){
  var el=document.getElementById('data'),d=JSON.parse(el.textContent);
  var days=Math.round((Date.now()/1000-d.now)/86400);
  function sh(s){var t=new Date(s+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+days);return t.toISOString().slice(0,10);}
  d.now+=days*86400;d.built=Date.now();
  d.visits.forEach(function(v){v.at+=days*86400;});
  d.trips.forEach(function(t){t.from=sh(t.from);t.to=sh(t.to);});
  el.textContent=JSON.stringify(d).replace(/</g,'\\\\u003c');
  var of=window.fetch;window.fetch=function(u,o){
    if(String(u).indexOf('/api/book')===0){var n=1;try{n=JSON.parse(o.body).meetings.length;}catch(e){}
      return Promise.resolve(new Response(JSON.stringify({ok:true,count:n}),{status:200,headers:{'content-type':'application/json'}}));}
    return of.apply(this,arguments);};
})();</script>`;
const banner = '<div style="background:#1a1a1a;color:#fff;font:500 13px/1.4 system-ui,sans-serif;text-align:center;padding:8px 12px">Demo with invented people, companies and meetings. Booking a meeting here posts nothing. <a style="color:#ffb199" href="https://github.com/Karthik07p/travel-plans-bot">Source on GitHub</a></div>';
html = html.replace('<script type="application/json" id="data">', m => m);
html = html.replace(/(<script type="application\/json" id="data">[\s\S]*?<\/script>)/, '$1' + shim.replace(/\$/g, '$$$$'));
html = html.replace('<body>', () => '<body>' + banner).replace('<title>AXIS Travel Plans</title>', '<title>Travel Plans (demo)</title>');
fs.writeFileSync(new URL('./index.html', import.meta.url), html);
console.log('wrote demo/index.html', Math.round(html.length / 1024) + ' KB');
