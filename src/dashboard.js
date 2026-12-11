// The web dashboard: Schedules first, colour per traveller, everyone's week on one screen,
// compact colour-coded Meetings board (Next 7 days, Future, Planned, Done) grouped by trip or city,
// and a click-for-details pane.
//   Meetings  - bookings for the next 7 days and days 8–30, with Traveller, City, Booked by and Trip filters.
//   Schedules - a team timeline (trips + meetings per day) and an hourly week view for one or all travellers.
// Everything renders in the browser from one JSON payload; filters and tab live in the URL so links can be shared.
import { travellers, travellerName, now } from './shared.js';

export function dashboardHtml(env, visits, trips = [], extra = {}) {
  const name = u => travellerName(env, u);
  const safe = u => (u && /^https?:\/\//i.test(String(u).trim()) ? String(u).trim() : null);
  const data = {
    now: now(), built: Date.now(),
    people: extra.people || [], durations: extra.durations || [], stages: extra.stages || [],
    travellers: travellers(env).map(t => ({ id: t.slack, name: t.name, home: t.home && !/^REPLACE/.test(t.home) ? t.home : '' })),
    visits: visits.filter(v => v.status !== 'cancelled').map(v => ({
      id: v.id, company: v.company, city: v.city, at: v.starts_at, dur: v.duration_min || 60,
      address: v.address, notes: v.notes, outcome: v.outcome, contact: v.contact, objective: v.objective, value: v.deal_value, stage: v.deal_stage, dealLink: safe(v.deal_link),
      by: v.bde_name, tagged: v.tagged.map(name), going: v.confirmed.map(name), status: v.status,
      link: safe(v.permalink), tripId: v.trip_id || null,
    })),
    trips: trips.map(t => ({
      id: t.id, who: name(t.traveller_id), city: t.city, from: t.from_day, to: t.to_day,
      base: t.base_area, notes: t.notes, status: t.status, link: safe(t.permalink),
    })),
  };
  const payload = JSON.stringify(data).replace(/</g, '\\u003c');
  return PAGE.replace('__DATA__', () => payload); // function form: "$" in data is not a pattern
}

const PAGE = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AXIS Travel Plans</title>
<meta name="description" content="On-site client meetings and traveller schedules for the AXIS sales team.">
<link rel="preconnect" href="https://api.fontshare.com">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400&display=swap" rel="stylesheet">
<script>
  // Apply the saved theme before paint (no flash). Default follows the device.
  try { const t = localStorage.getItem('tp-theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch {}
</script>
<style>
/* Hallmark · shape: app screen · genre: modern-minimal · theme: Coral (deal 1/3, seed travel-plans-dashboard-b2b-815a·d7d691b4·2026-11-23·r0, by request)
 * nav: sticky bar, wordmark + a pressed groove of two tabs + theme toggle · signature: the team timeline on the ink board, trips as blue-grey bars on a cotton sheet · states: empty, filtered-empty, booked
 * axes: light/grotesk-sans/warm · posture: restrained · contrast: pass · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H4 E4 S4 R3 V4 · weakest: R (two dense tabs), kept one idea per tab and moved detail into the week view */
/* waive texture: cotton/felt tiles left out so the Worker serves one file; stock reads from edges and casts alone */
:root {
  color-scheme: light;
  --space-3xs: 2px; --space-2xs: 4px; --space-xs: 8px; --space-sm: 12px; --space-md: 16px; --space-lg: 24px; --space-xl: 40px; --space-2xl: 64px; --space-3xl: 96px;
  --text-xs: 0.75rem; --text-sm: 0.875rem; --text-md: 0.9375rem; --text-lg: 1rem; --text-xl: 1.25rem; --text-2xl: 1.375rem;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1); --dur-micro: 120ms; --dur-short: 220ms;
  --container: 1440px; --gutter: 40px; --gap-columns: 24px;
  --z-raised: 10; --z-sticky-nav: 300;
  --color-paper: oklch(97% 0.006 55); --color-paper-2: oklch(94.5% 0.007 55); --color-paper-3: oklch(91.5% 0.009 55);
  --color-ink: oklch(21% 0.012 38); --color-ink-2: oklch(29% 0.013 40); --color-muted: oklch(47% 0.013 45);
  --color-rule: oklch(87% 0.009 55); --color-rule-2: oklch(81% 0.011 55);
  --color-accent: oklch(74% 0.125 30); --color-accent-ink: oklch(21% 0.012 38); --color-accent-2: oklch(54% 0.165 29); --color-focus: oklch(54% 0.17 30);
  --color-cotton: oklch(98.8% 0.0045 80); --color-desk: oklch(94.3% 0.008 64); --color-print: oklch(23% 0.012 38);
  --color-board: oklch(99% 0.004 80); --color-board-2: oklch(95.5% 0.003 90); --color-board-type: oklch(23% 0.012 38); --color-board-muted: oklch(47% 0.013 45);
  --color-go-bg: oklch(93% 0.05 150); --color-go-ink: oklch(36% 0.1 150); --color-hot-bg: oklch(95% 0.07 92); --color-hot-ink: oklch(42% 0.09 70);
  --color-trip: oklch(89% 0.035 240); --color-trip-ink: oklch(27% 0.04 250);
  --person-bg: 90% 0.055; --person-ink: 46% 0.14; --person-row: 96.5% 0.03; --person-row-we: 92.5% 0.04; --color-board-alt: oklch(94% 0.006 70); --color-table-alt: oklch(96.5% 0.006 70); --color-board-alt-we: oklch(91% 0.007 70);
  --color-paid: oklch(55.5% 0.15 33); --color-success: oklch(48% 0.11 150); --color-error: oklch(52% 0.19 27);
  --shade: 32% 0.03 50; --lit: 100% 0.005 80; --deep: 7% 0.01 40;
  --font-display: "General Sans", ui-sans-serif, system-ui, sans-serif; --font-body: var(--font-display);
  --font-outlier: "Geist Mono", ui-monospace, monospace;
  --radius-card: 8px; --radius-input: 6px; --radius-pill: 999px; --radius-stock: 8px; --radius-groove: 12px; --rule-hair: 1px;
  --edge-stock: inset 0 1px 0 oklch(var(--lit) / 0.9), inset 0 -1px 0 oklch(var(--shade) / 0.07), 0 0 0 0.5px oklch(var(--shade) / 0.22), 0 1px 0 oklch(var(--shade) / 0.12);
  --cast-stock: 6px 5px 10px -6px oklch(var(--shade) / 0.3); --cast-stock-lift: 12px 10px 18px -8px oklch(var(--shade) / 0.3);
  --press-groove: inset 1px 1.5px 2px oklch(var(--shade) / 0.16), inset -1px -1px 0 oklch(var(--lit) / 0.9), 0 0 0 0.5px oklch(var(--shade) / 0.2);
  --cast-deep: 6px 5px 10px -6px oklch(var(--deep) / 0.7);
  --tracking-display: -0.03em; --display-weight: 600;
  --day-col: 2.5rem; --name-col: 8.5rem; --hour-row: 4.25rem;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --color-paper: oklch(19% 0.009 45); --color-paper-2: oklch(23% 0.01 45); --color-paper-3: oklch(16% 0.009 45);
    --color-ink: oklch(95% 0.006 70); --color-ink-2: oklch(86% 0.008 65); --color-muted: oklch(72% 0.01 60);
    --color-rule: oklch(31% 0.01 45); --color-rule-2: oklch(38% 0.011 45);
    --color-accent-2: oklch(74% 0.13 32); --color-focus: oklch(74% 0.13 32);
    --color-cotton: oklch(25% 0.01 50); --color-desk: oklch(21% 0.009 48); --color-print: oklch(95% 0.006 70);
    --color-board: oklch(23% 0.01 50); --color-board-2: oklch(27% 0.011 50); --color-board-type: oklch(95% 0.006 70); --color-board-muted: oklch(72% 0.01 60);
    --color-go-bg: oklch(33% 0.06 150); --color-go-ink: oklch(89% 0.09 150); --color-hot-bg: oklch(33% 0.06 85); --color-hot-ink: oklch(90% 0.1 92);
    --color-trip: oklch(38% 0.05 245); --color-trip-ink: oklch(95% 0.01 240);
    --person-bg: 36% 0.07; --person-ink: 88% 0.08; --person-row: 25% 0.03; --person-row-we: 21% 0.03; --color-board-alt: oklch(29% 0.011 50); --color-table-alt: oklch(26% 0.01 50); --color-board-alt-we: oklch(25% 0.011 50);
    --color-paid: oklch(74% 0.13 33); --color-success: oklch(76% 0.12 150); --color-error: oklch(72% 0.16 27);
    --edge-stock: inset 0 1px 0 oklch(100% 0 0 / 0.06), 0 0 0 0.5px oklch(0% 0 0 / 0.5);
    --cast-stock: 6px 5px 10px -6px oklch(0% 0 0 / 0.6); --cast-stock-lift: 12px 10px 18px -8px oklch(0% 0 0 / 0.6);
    --press-groove: inset 1px 1.5px 3px oklch(0% 0 0 / 0.5), 0 0 0 0.5px oklch(0% 0 0 / 0.4);
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --color-paper: oklch(19% 0.009 45); --color-paper-2: oklch(23% 0.01 45); --color-paper-3: oklch(16% 0.009 45);
  --color-ink: oklch(95% 0.006 70); --color-ink-2: oklch(86% 0.008 65); --color-muted: oklch(72% 0.01 60);
  --color-rule: oklch(31% 0.01 45); --color-rule-2: oklch(38% 0.011 45);
  --color-accent-2: oklch(74% 0.13 32); --color-focus: oklch(74% 0.13 32);
  --color-cotton: oklch(25% 0.01 50); --color-desk: oklch(21% 0.009 48); --color-print: oklch(95% 0.006 70);
  --color-board: oklch(23% 0.01 50); --color-board-2: oklch(27% 0.011 50); --color-board-type: oklch(95% 0.006 70); --color-board-muted: oklch(72% 0.01 60);
  --color-go-bg: oklch(33% 0.06 150); --color-go-ink: oklch(89% 0.09 150); --color-hot-bg: oklch(33% 0.06 85); --color-hot-ink: oklch(90% 0.1 92);
  --color-trip: oklch(38% 0.05 245); --color-trip-ink: oklch(95% 0.01 240);
  --person-bg: 36% 0.07; --person-ink: 88% 0.08; --person-row: 25% 0.03; --person-row-we: 21% 0.03; --color-board-alt: oklch(29% 0.011 50); --color-table-alt: oklch(26% 0.01 50); --color-board-alt-we: oklch(25% 0.011 50);
  --color-paid: oklch(74% 0.13 33); --color-success: oklch(76% 0.12 150); --color-error: oklch(72% 0.16 27);
  --edge-stock: inset 0 1px 0 oklch(100% 0 0 / 0.06), 0 0 0 0.5px oklch(0% 0 0 / 0.5);
  --cast-stock: 6px 5px 10px -6px oklch(0% 0 0 / 0.6); --cast-stock-lift: 12px 10px 18px -8px oklch(0% 0 0 / 0.6);
  --press-groove: inset 1px 1.5px 3px oklch(0% 0 0 / 0.5), 0 0 0 0.5px oklch(0% 0 0 / 0.4);
}

/* ---- base (Hallmark scaffold) ---- */
*, *::before, *::after { box-sizing: border-box; }
html, body { overflow-x: clip; }
html { scrollbar-color: var(--color-rule-2) var(--color-paper); }
body { margin: 0; background: var(--color-desk); color: var(--color-ink); font-family: var(--font-body); font-size: var(--text-md); line-height: 1.5; -webkit-font-smoothing: antialiased; caret-color: var(--color-accent-2); }
::selection { background: var(--color-accent); color: var(--color-print); }
:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
a { color: inherit; text-decoration-thickness: 1px; text-underline-offset: 0.18em; text-decoration-color: var(--color-accent-2); }
h1, h2, h3 { margin: 0; font-family: var(--font-display); font-weight: var(--display-weight); font-synthesis: none; letter-spacing: var(--tracking-display); line-height: 1.08; overflow-wrap: break-word; min-width: 0; text-wrap: balance; }
p { margin: 0; }
[hidden] { display: none !important; }
button, input, select { font: inherit; color: inherit; }
.num { font-family: var(--font-outlier); font-variant-numeric: tabular-nums; letter-spacing: 0; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.container { width: 100%; max-width: var(--container); margin-inline: auto; padding-inline: var(--gutter); }

/* ---- controls: letterpress cards, grooves for 2-4 choices ---- */
.btn {
  min-height: 44px; padding: 0 var(--space-md); border: 0; border-radius: var(--radius-stock);
  background: var(--color-cotton); color: var(--color-print); box-shadow: var(--edge-stock), var(--cast-stock);
  cursor: pointer; font-weight: 500; font-size: var(--text-sm); display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;
  transition: transform var(--dur-short) var(--ease-out), box-shadow var(--dur-short) var(--ease-out);
}
.btn:hover { transform: translateY(-1px); box-shadow: var(--edge-stock), var(--cast-stock-lift); }
.btn:active { transform: translateY(1px); box-shadow: var(--edge-stock); }
.btn:disabled { background: var(--color-paper-2); color: var(--color-muted); cursor: not-allowed; transform: none; box-shadow: none; }
.group, .seg, .who { display: inline-flex; gap: var(--space-3xs); padding: var(--space-2xs); border-radius: var(--radius-groove); background: var(--color-paper-3); box-shadow: var(--press-groove); }
.group > .tab, .group > .btn, .seg button, .who button {
  min-height: 36px; padding: 0 var(--space-md); border: 0; border-radius: var(--radius-stock); background: transparent; color: var(--color-muted); box-shadow: none;
  cursor: pointer; font-weight: 500; font-size: var(--text-sm); display: inline-flex; align-items: center; justify-content: center; gap: var(--space-xs); white-space: nowrap;
  transition: color var(--dur-micro) var(--ease-out), background-color var(--dur-micro) var(--ease-out);
}
.group > .tab:hover, .group > .btn:hover, .seg button:hover, .who button:hover { color: var(--color-ink); transform: none; box-shadow: none; }
.group > .btn:active, .seg button:active, .who button:active, .group > .tab:active { transform: translateY(1px); }
.group > .btn:disabled { background: transparent; color: var(--color-rule-2); cursor: not-allowed; transform: none; }
.tab[aria-current="page"], .seg button[aria-pressed="true"], .who button[aria-pressed="true"] {
  background: var(--color-cotton); color: var(--color-print); box-shadow: var(--edge-stock), var(--cast-stock);
}

/* ---- top bar ---- */
.bar { position: sticky; top: 0; z-index: var(--z-sticky-nav); background: var(--color-paper); box-shadow: 0 1px 0 var(--color-rule), 0 6px 14px -12px oklch(var(--shade) / 0.5); }
.bar .container { display: flex; align-items: center; gap: var(--space-md); min-height: 68px; flex-wrap: wrap; padding-block: var(--space-xs); }
.wordmark { display: flex; align-items: baseline; gap: var(--space-sm); margin-right: auto; }
.wordmark h1 { font-size: var(--text-xl); }
.wordmark span { color: var(--color-muted); font-size: var(--text-sm); }
.updated { color: var(--color-muted); font-size: var(--text-xs); }

main { padding-block: var(--space-lg) var(--space-2xl); }

/* ---- meetings: urgent note + filters ---- */
.filters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) auto; gap: var(--space-md); align-items: end; margin-bottom: var(--space-md); }
.field { display: grid; gap: var(--space-2xs); min-width: 0; }
.field label { font-size: var(--text-sm); font-weight: 500; color: var(--color-muted); }
.field select {
  min-height: 44px; width: 100%; min-width: 0; padding: 0 var(--space-sm); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-input);
  background: var(--color-cotton); color: var(--color-print); font-size: var(--text-sm); cursor: pointer;
}
.field select:hover { border-color: var(--color-muted); }
.field select.is-set { border-color: var(--color-ink); box-shadow: inset 0 0 0 1px var(--color-ink); }

/* ---- meetings: board ---- */
.seg { margin-bottom: var(--space-md); }
.board { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--gap-columns); align-items: start; }
.board.is-single { grid-template-columns: minmax(0, 1fr); }
.col-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-xs); padding: var(--space-xs) var(--space-2xs); margin-bottom: var(--space-sm); border-bottom: var(--rule-hair) solid var(--color-rule-2); }
.col-head h2 { font-size: var(--text-md); }
.col-head .count { font-size: var(--text-md); color: var(--color-muted); }
.list { display: grid; gap: var(--space-md); }
.empty { color: var(--color-muted); font-size: var(--text-sm); padding: var(--space-md) var(--space-2xs); }

.card { background: var(--color-cotton); color: var(--color-print); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); padding: var(--space-sm); display: grid; gap: var(--space-2xs); min-width: 0; }
.card-head { display: flex; justify-content: space-between; align-items: start; gap: var(--space-xs); }
.card h3 { font-size: var(--text-lg); line-height: 1.15; }
.due { flex: none; font-size: var(--text-xs); font-weight: 500; padding: var(--space-3xs) var(--space-xs); border: var(--rule-hair) solid var(--color-print); border-radius: var(--radius-input); white-space: nowrap; }
.card-when { font-size: var(--text-sm); color: var(--color-ink-2); }
.card-deal { display: flex; align-items: baseline; gap: var(--space-xs); flex-wrap: wrap; font-size: var(--text-sm); }
.card-deal b { font-size: var(--text-xl); font-weight: 600; letter-spacing: -0.04em; font-family: var(--font-display); }
.card-deal span { color: var(--color-muted); }
.card-obj { font-size: var(--text-sm); color: var(--color-ink-2); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.pill { justify-self: start; font-size: var(--text-xs); font-weight: 500; padding: var(--space-3xs) var(--space-sm); border-radius: var(--radius-pill); background: var(--color-paper-3); color: var(--color-print); box-shadow: var(--press-groove); }
.card-foot { display: flex; justify-content: space-between; align-items: center; gap: var(--space-xs); padding-top: var(--space-xs); border-top: var(--rule-hair) dashed var(--color-rule-2); font-size: var(--text-sm); }
.card-foot .by { color: var(--color-muted); min-width: 0; overflow-wrap: anywhere; }
.card-foot .by b { color: var(--color-print); font-weight: 500; }
.faces { display: flex; flex-wrap: wrap; justify-content: end; gap: var(--space-2xs); }
.face { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: var(--radius-pill); font-size: var(--text-xs); font-weight: 600; border: var(--rule-hair) solid var(--color-go-ink); background: var(--color-go-bg); color: var(--color-go-ink); }
.card-links { display: flex; gap: var(--space-md); font-size: var(--text-sm); }
.card-links a { min-height: 24px; display: inline-flex; align-items: center; }

/* ---- schedules: the board (signature) ---- */
.band { background: var(--color-board); color: var(--color-board-type); padding: var(--space-lg) 0 var(--space-md); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); overflow: hidden; }
.band-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-md); flex-wrap: wrap; padding-inline: var(--space-lg); margin-bottom: var(--space-md); }
.band-head h2 { font-size: var(--text-xl); }
.legend { display: flex; gap: var(--space-md); flex-wrap: wrap; font-size: var(--text-xs); color: var(--color-board-muted); }
.legend span { display: inline-flex; align-items: center; gap: var(--space-2xs); }
.key { width: 12px; height: 12px; display: inline-block; border-radius: 3px; border: var(--rule-hair) solid var(--color-board-type); }
.key.is-booked { background: var(--color-go-bg); border-color: var(--color-go-ink); }
.key.is-trip { background: var(--color-trip); border-color: var(--color-trip); width: 22px; }
.tl-scroll { overflow-x: auto; scrollbar-color: var(--color-board-muted) var(--color-board); }
.tl { width: max-content; min-width: 100%; }
.tl-row { display: grid; grid-template-columns: var(--name-col) repeat(var(--days), var(--day-col)); align-items: stretch; }
.tl-row > * { grid-row: 1; }
.tl-sticky { position: sticky; left: 0; z-index: var(--z-raised); background: var(--color-board); padding-inline: var(--space-lg) var(--space-xs); }
.tl-weeks .tl-wk { font-size: var(--text-xs); color: var(--color-board-muted); padding: var(--space-2xs); border: 0; border-left: var(--rule-hair) solid var(--color-board-2); white-space: nowrap; background: transparent; cursor: pointer; text-align: left; }
.tl-weeks .tl-wk:hover { text-decoration: underline; }
.tl-weeks .tl-wk[aria-pressed="true"] { background: var(--color-board-2); color: var(--color-board-type); font-weight: 600; }
.tl-days .tl-d { font-family: var(--font-outlier); font-size: var(--text-xs); text-align: center; padding-block: var(--space-2xs); color: var(--color-board-type); }
.tl-days .tl-d.is-we { color: var(--color-board-muted); }
.tl-days .tl-d.is-today { background: var(--color-hot-ink); color: var(--color-board); border-radius: var(--radius-input); font-weight: 600; }
.tl-person { min-height: 64px; border-top: var(--rule-hair) solid var(--color-board-2); }
.tl-name { display: grid; align-content: center; text-align: left; border: 0; background: var(--color-board); color: var(--color-board-type); cursor: pointer; font-weight: 600; font-size: var(--text-md); min-height: 60px; }
.tl-name small { font-weight: 400; color: var(--color-board-muted); font-size: var(--text-xs); }
.tl-name:hover { text-decoration: underline; text-decoration-color: var(--color-print); text-underline-offset: 0.2em; }
.tl-name[aria-pressed="true"] { box-shadow: inset 3px 0 0 var(--color-print); }
.tl-cell { border-left: var(--rule-hair) solid var(--color-board-2); }
.tl-cell.is-we { background: var(--color-board-2); }
.tl-cell.is-today { box-shadow: inset 1px 0 0 var(--color-hot-ink), inset -1px 0 0 var(--color-hot-ink); }
.tl-trip {
  align-self: start; margin-top: var(--space-xs); height: 26px; margin-inline: var(--space-3xs); border: 0; border-radius: var(--radius-input); padding: 0 var(--space-xs);
  background: var(--color-trip); color: var(--color-trip-ink); box-shadow: var(--edge-stock);
  font-size: var(--text-xs); font-weight: 600; text-align: left; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; cursor: pointer; z-index: 1;
  transition: transform var(--dur-short) var(--ease-out);
}
.tl-trip:hover { transform: translateY(-1px); }
.tl-mark { align-self: end; justify-self: center; margin-bottom: var(--space-2xs); width: 20px; height: 20px; border-radius: 4px; display: grid; place-items: center; font-family: var(--font-outlier); font-size: var(--text-xs); border: var(--rule-hair) solid var(--color-go-ink); z-index: 2; line-height: 1; background: var(--color-go-bg); color: var(--color-go-ink); }
.tl-mark { cursor: pointer; padding: 0; }
.tl-mark:hover { filter: brightness(0.92); transform: translateY(-1px); }
.tl-mark:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
.tl-hint { padding: var(--space-sm) var(--space-lg) 0; color: var(--color-board-muted); font-size: var(--text-sm); }

/* ---- schedules: week view ---- */
.week { margin-top: var(--space-xl); scroll-margin-top: 80px; }
.week-top { display: flex; align-items: end; justify-content: space-between; gap: var(--space-md); flex-wrap: wrap; margin-bottom: var(--space-md); }
.week-top h2 { font-size: var(--text-2xl); }
.week-top p { color: var(--color-muted); font-size: var(--text-sm); margin-top: var(--space-2xs); max-width: 60ch; }
.week-ctrls { display: flex; align-items: center; gap: var(--space-sm); flex-wrap: wrap; }
.week-jump { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-xs); font-size: var(--text-sm); color: var(--color-muted); }
.week-jump input { min-height: 40px; padding: var(--space-2xs) var(--space-xs); border: var(--rule-hair) solid var(--color-rule-2); border-radius: var(--radius-input); background: var(--color-cotton); color: var(--color-print); }
.trips-now { display: grid; gap: var(--space-xs); margin-bottom: var(--space-md); }
.trip-line { display: flex; gap: var(--space-md); align-items: baseline; flex-wrap: wrap; font-size: var(--text-sm); padding: var(--space-sm) var(--space-md); background: var(--color-cotton); color: var(--color-print); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); }
.trip-line b { font-weight: 600; font-size: var(--text-md); }
.trip-line a { margin-left: auto; }
.grid-wrap { background: var(--color-cotton); color: var(--color-print); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); overflow: hidden; }
.wk { display: grid; grid-template-columns: 4.5rem repeat(7, minmax(0, 1fr)); grid-template-rows: auto repeat(9, var(--hour-row)); }
.wk-h { grid-column: 1; font-family: var(--font-outlier); font-size: var(--text-xs); color: var(--color-muted); padding: var(--space-2xs) var(--space-xs); border-top: var(--rule-hair) solid var(--color-rule); }
.wk-day { padding: var(--space-sm) var(--space-xs); border-left: var(--rule-hair) solid var(--color-rule); border-bottom: var(--rule-hair) solid var(--color-rule-2); min-width: 0; }
.wk-day b { display: block; font-size: var(--text-sm); font-weight: 600; }
.wk-day span { display: block; font-size: var(--text-xs); color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wk-day.is-trip { background: var(--color-paper-2); }
.wk-day.is-trip span { color: var(--color-print); font-weight: 600; }
.wk-day.is-today b { text-decoration: underline; text-decoration-color: var(--color-accent-2); text-underline-offset: 0.25em; text-decoration-thickness: 2px; }
.slot { border-left: var(--rule-hair) solid var(--color-rule); border-top: var(--rule-hair) solid var(--color-rule); padding: var(--space-2xs) var(--space-xs); font-size: var(--text-xs); min-width: 0; overflow: hidden; }
.slot.is-free { color: var(--color-success); }
.slot.is-free.is-past { color: var(--color-muted); }
.slot.is-buffer { background: var(--color-paper-2); color: var(--color-muted); }
.slot.is-meet { border: var(--rule-hair) solid var(--color-go-ink); border-radius: var(--radius-input); margin: var(--space-3xs); display: grid; align-content: start; gap: var(--space-3xs); background: var(--color-go-bg); color: var(--color-go-ink); }
.slot.is-meet b { font-size: var(--text-sm); font-weight: 600; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.slot.is-meet .meta { color: var(--color-go-ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.week-tables { display: grid; gap: var(--space-lg); }
.traveller-week h3 { font-size: var(--text-lg); margin-bottom: var(--space-xs); }
.daylist { display: none; list-style: none; margin: 0; padding: 0; gap: var(--space-sm); }
.daylist li { background: var(--color-cotton); color: var(--color-print); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); padding: var(--space-sm) var(--space-md); display: grid; gap: var(--space-xs); }
.daylist .d-top { display: flex; justify-content: space-between; gap: var(--space-sm); align-items: baseline; }
.daylist .d-top b { font-weight: 600; }
.daylist .d-top span { font-size: var(--text-sm); color: var(--color-muted); text-align: right; }
.daylist .d-top span.is-trip { color: var(--color-print); font-weight: 600; }
.daylist .d-meet { font-size: var(--text-sm); padding: var(--space-xs) var(--space-sm); border: var(--rule-hair) solid var(--color-go-ink); border-radius: var(--radius-input); background: var(--color-go-bg); color: var(--color-go-ink); }
.daylist .d-meet small { display: block; color: var(--color-go-ink); }
.daylist .d-free { font-size: var(--text-sm); color: var(--color-success); }
.daylist .d-free.is-none { color: var(--color-muted); }

@media (max-width: 60rem) {
  :root { --gutter: 20px; --gap-columns: 16px; }
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filters .clear { grid-column: 1 / -1; justify-self: start; }
  .seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: 100%; }
  .seg button { padding: 0 var(--space-2xs); min-height: 44px; white-space: normal; line-height: 1.15; text-align: center; }
  .board { grid-template-columns: minmax(0, 1fr); }
  .grid-wrap { display: none; }
  .daylist { display: grid; }
  .group > .tab, .who button, .group > .btn { min-height: 40px; }
}
@media (max-width: 40rem) {
  :root { --gutter: 16px; --day-col: 2.1rem; --name-col: 6.5rem; }
  .bar .container { gap: var(--space-xs); min-height: 60px; flex-wrap: nowrap; }
  .wordmark { min-width: 0; }
  .wordmark h1 { font-size: var(--text-md); line-height: 1.05; }
  .wordmark span, .updated { display: none; }
  .group > .tab { padding: 0 var(--space-xs); font-size: var(--text-xs); }
  #theme { padding: 0 var(--space-sm); font-size: var(--text-xs); }
  .seg button { font-size: var(--text-xs); }
  .band { border-radius: var(--radius-input); }
  .band-head, .tl-hint { padding-inline: var(--space-md); }
  .tl-sticky { padding-inline: var(--space-md) var(--space-2xs); }
  .week-top h2 { font-size: var(--text-xl); }
  .week-ctrls, .week-ctrls > * { width: 100%; }
  .who { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .week-ctrls .group { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .who button, .week-ctrls .group > .btn { padding: 0 var(--space-2xs); font-size: var(--text-xs); }
}

/* ---- preview: one colour per traveller (hue set per row via --p) ---- */
.dot { display: inline-block; width: 10px; height: 10px; border-radius: var(--radius-pill); margin-right: var(--space-2xs); background: oklch(var(--person-ink) var(--p)); vertical-align: 0.05em; }
/* rows alternate white and grey, with a dark line between people */
.tl-person { border-top: 2px solid var(--color-ink-2); }
.tl-person.is-alt .tl-cell, .tl-person.is-alt .tl-name { background: var(--color-board-alt); }
.tl-person.is-alt .tl-cell.is-we { background: var(--color-board-alt-we); }
.tl-name { box-shadow: inset 6px 0 0 oklch(var(--person-ink) var(--p)); }
.tl-name[aria-pressed="true"] { box-shadow: inset 6px 0 0 oklch(var(--person-ink) var(--p)), inset 0 0 0 2px var(--color-print); }
.tl-name span { white-space: nowrap; }
.tl-trip { background: oklch(var(--person-bg) var(--p)); color: oklch(var(--person-ink) var(--p)); box-shadow: inset 0 0 0 1px oklch(var(--person-ink) var(--p) / 0.45); }
.key.is-trip { background: var(--color-paper-3); border-color: var(--color-rule-2); }

/* ---- preview: meetings grouped by trip or city ---- */
.board { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.col-note { font-size: var(--text-sm); color: var(--color-muted); margin: calc(-1 * var(--space-xs)) var(--space-2xs) var(--space-sm); }
.grp { background: var(--color-paper-2); border-radius: var(--radius-card); padding: var(--space-sm); display: grid; gap: var(--space-sm); box-shadow: inset 0 0 0 1px var(--color-rule); }
.grp.is-planned { background: var(--color-hot-bg); box-shadow: inset 0 0 0 1px oklch(from var(--color-hot-ink) l c h / 0.35); }
.grp-head { display: grid; gap: var(--space-3xs); }
.grp-head h3 { font-size: var(--text-xl); display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--space-xs) var(--space-sm); }
.grp-who { font-size: var(--text-md); font-weight: 500; letter-spacing: 0; color: var(--color-ink-2); }
.grp-head p { display: flex; flex-wrap: wrap; gap: var(--space-2xs) var(--space-md); font-size: var(--text-sm); color: var(--color-muted); }
.grp.is-planned .grp-head p { color: var(--color-hot-ink); }
.grp-list { display: grid; gap: var(--space-sm); }
.card h4 { margin: 0; font-size: var(--text-lg); line-height: 1.15; font-weight: 600; letter-spacing: var(--tracking-display); overflow-wrap: break-word; min-width: 0; }

/* ---- preview: compact meetings board, one colour per period ---- */
.tone-booked  { --tone-bg: oklch(95.5% 0.05 150); --tone-bar: oklch(55% 0.14 150); --tone-ink: oklch(36% 0.1 150); }
.tone-future  { --tone-bg: oklch(95.5% 0.03 240); --tone-bar: oklch(55% 0.12 245); --tone-ink: oklch(36% 0.09 250); }
.tone-planned { --tone-bg: oklch(95.5% 0.07 92);  --tone-bar: oklch(70% 0.14 80);  --tone-ink: oklch(42% 0.09 70); }
.tone-done    { --tone-bg: oklch(94% 0.004 70);   --tone-bar: oklch(66% 0.008 70); --tone-ink: oklch(45% 0.01 60); }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .tone-booked  { --tone-bg: oklch(30% 0.05 150); --tone-bar: oklch(70% 0.14 150); --tone-ink: oklch(88% 0.09 150); }
  :root:not([data-theme="light"]) .tone-future  { --tone-bg: oklch(30% 0.045 245); --tone-bar: oklch(70% 0.12 245); --tone-ink: oklch(90% 0.06 245); }
  :root:not([data-theme="light"]) .tone-planned { --tone-bg: oklch(32% 0.06 85); --tone-bar: oklch(78% 0.13 85); --tone-ink: oklch(90% 0.1 92); }
  :root:not([data-theme="light"]) .tone-done    { --tone-bg: oklch(26% 0.005 60); --tone-bar: oklch(55% 0.008 60); --tone-ink: oklch(72% 0.01 60); }
}
:root[data-theme="dark"] .tone-booked  { --tone-bg: oklch(30% 0.05 150); --tone-bar: oklch(70% 0.14 150); --tone-ink: oklch(88% 0.09 150); }
:root[data-theme="dark"] .tone-future  { --tone-bg: oklch(30% 0.045 245); --tone-bar: oklch(70% 0.12 245); --tone-ink: oklch(90% 0.06 245); }
:root[data-theme="dark"] .tone-planned { --tone-bg: oklch(32% 0.06 85); --tone-bar: oklch(78% 0.13 85); --tone-ink: oklch(90% 0.1 92); }
:root[data-theme="dark"] .tone-done    { --tone-bg: oklch(26% 0.005 60); --tone-bar: oklch(55% 0.008 60); --tone-ink: oklch(72% 0.01 60); }
.board { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-md); }
.col-head { margin-bottom: var(--space-xs); padding: var(--space-2xs); border-bottom: 3px solid var(--tone-bar); }
.col-head h2 { font-size: var(--text-md); color: var(--tone-ink); }
.col-head .count { font-size: var(--text-sm); color: var(--tone-ink); font-weight: 600; }
.col-note { font-size: var(--text-xs); margin: 0 var(--space-2xs) var(--space-xs); }
.list { gap: var(--space-xs); }
.grp { padding: var(--space-xs); gap: var(--space-xs); background: var(--color-paper-2); }
.grp.is-planned { background: var(--color-paper-2); box-shadow: inset 0 0 0 1px var(--color-rule); }
.grp.is-planned .grp-head p { color: var(--color-muted); }
.grp-head { gap: 0; }
.grp-head h3 { font-size: var(--text-lg); gap: 0 var(--space-xs); }
.grp-who { font-size: var(--text-sm); }
.grp-head p { font-size: var(--text-xs); gap: 0 var(--space-sm); }
.grp-list { gap: var(--space-2xs); }
.card { background: var(--tone-bg); border: 1px solid color-mix(in oklch, var(--tone-bar) 55%, transparent); border-radius: var(--radius-input); box-shadow: none; padding: var(--space-2xs) var(--space-sm); gap: 0; }
.card h4 { font-size: var(--text-md); line-height: 1.2; }
.due { color: var(--tone-ink); border-color: var(--tone-bar); font-size: var(--text-xs); padding: 0 var(--space-xs); }
.card-when { font-size: var(--text-xs); color: var(--color-ink-2); }
.card-when .num { font-weight: 600; color: var(--tone-ink); }
.card-foot { padding-top: 0; border-top: 0; font-size: var(--text-xs); gap: var(--space-xs); flex-wrap: wrap; justify-content: flex-start; }
.card-foot .by { flex: 1 1 auto; }
.card-foot a { color: var(--tone-ink); }
.face { width: 20px; height: 20px; font-size: 10px; background: var(--color-cotton); border-color: var(--tone-bar); color: var(--tone-ink); }
.card.tone-done h4 { text-decoration: none; color: var(--color-ink-2); }
.seg .sw { flex: none; display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: var(--space-2xs); background: var(--tone-bar); }

/* ---- preview: trip boxes open and close ---- */
.grp > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: var(--space-xs); border-radius: var(--radius-input); }
.grp > summary::-webkit-details-marker { display: none; }
.grp > summary:hover .grp-txt h3 { text-decoration: underline; text-decoration-color: var(--color-rule-2); text-underline-offset: 0.2em; }
.grp-txt { min-width: 0; flex: 1; }
.grp.no-collapse > summary { cursor: default; }
.grp.no-collapse > summary:hover .grp-txt h3 { text-decoration: none; }
.chev { flex: none; width: 8px; height: 8px; border-right: 2px solid var(--color-muted); border-bottom: 2px solid var(--color-muted); transform: rotate(-45deg); transition: transform var(--dur-micro) var(--ease-out); margin: 0 var(--space-2xs) 0 var(--space-2xs); }
.grp[open] > summary .chev { transform: rotate(45deg); }
.grp[open] > summary { margin-bottom: var(--space-xs); }
.seg + .expand { margin-left: var(--space-sm); min-height: 36px; font-size: var(--text-sm); margin-bottom: var(--space-md); }

/* ---- preview: meeting detail pane ---- */
[data-vid] { cursor: pointer; }
.card[data-vid]:hover { filter: brightness(0.97); }
/* meetings that overlap in time sit side by side so none is hidden */
.slot-cluster { display: grid; grid-template-rows: auto minmax(0, 1fr); margin: var(--space-3xs); min-width: 0; border: 2px solid var(--color-hot-ink); border-radius: var(--radius-input); background: var(--color-hot-bg); overflow: hidden; }
.slot-cluster > .clash { padding: 1px var(--space-xs); font-size: var(--text-xs); font-weight: 600; color: var(--color-hot-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.slot-cluster > .lanes { display: flex; gap: var(--space-3xs); padding: 0 var(--space-3xs) var(--space-3xs); min-height: 0; }
.slot.is-lane { flex: 1 1 0; min-width: 0; margin: 0; padding: var(--space-3xs) var(--space-2xs); }
.slot.is-lane b { white-space: normal; overflow-wrap: anywhere; font-size: var(--text-xs); line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; }
.slot.is-lane .meta { white-space: normal; }
.tw-meet[data-vid]:hover, .slot.is-meet:hover, .d-meet:hover { filter: brightness(0.94); }
.scrim { position: fixed; inset: 0; background: oklch(20% 0.01 40 / 0.35); z-index: 400; }
.drawer { position: fixed; top: 0; right: 0; bottom: 0; width: min(30rem, 100vw); z-index: 410; background: var(--color-paper); color: var(--color-ink); box-shadow: -12px 0 30px -12px oklch(var(--shade) / 0.5); overflow-y: auto; display: grid; align-content: start; }
.dr-top { position: sticky; top: 0; display: flex; justify-content: space-between; align-items: start; gap: var(--space-md); padding: var(--space-md) var(--space-lg); background: var(--tone-bg); border-bottom: 3px solid var(--tone-bar); }
.dr-top h2 { font-size: var(--text-2xl); }
.dr-tag { display: inline-block; margin-top: var(--space-xs); font-size: var(--text-xs); font-weight: 600; padding: var(--space-3xs) var(--space-sm); border-radius: var(--radius-pill); border: var(--rule-hair) solid var(--tone-bar); color: var(--tone-ink); }
.dr-x { flex: none; min-height: 40px; min-width: 40px; border: 0; border-radius: var(--radius-stock); background: var(--color-cotton); color: var(--color-print); box-shadow: var(--edge-stock); cursor: pointer; font-size: var(--text-lg); }
.dr-body { margin: 0; padding: var(--space-md) var(--space-lg) var(--space-xl); display: grid; gap: var(--space-md); }
.dr-row { display: grid; gap: var(--space-3xs); padding-bottom: var(--space-md); border-bottom: var(--rule-hair) solid var(--color-rule); }
.dr-row:last-child { border-bottom: 0; }
.dr-row dt { font-size: var(--text-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-muted); }
.dr-row dd { margin: 0; font-size: var(--text-md); overflow-wrap: anywhere; white-space: pre-wrap; }
.dr-row dd .face { display: inline-grid; margin-right: var(--space-2xs); }
.dr-links { display: flex; gap: var(--space-md); flex-wrap: wrap; }
body.has-drawer { overflow: hidden; }

/* ---- preview: everyone's week on one screen ---- */
.tw-scroll { overflow-x: auto; background: var(--color-cotton); color: var(--color-print); border-radius: var(--radius-card); box-shadow: var(--edge-stock), var(--cast-stock); }
.tw { width: 100%; min-width: 60rem; border-collapse: collapse; table-layout: fixed; font-size: var(--text-sm); }
.tw th, .tw td { border-left: var(--rule-hair) solid var(--color-rule); border-top: var(--rule-hair) solid var(--color-rule); padding: var(--space-xs); vertical-align: top; text-align: left; }
.tw thead th { font-weight: 600; background: var(--color-paper-2); border-top: 0; }
.tw thead th[data-we] { color: var(--color-muted); }
.tw thead th.is-today { background: var(--color-hot-bg); color: var(--color-hot-ink); }
.tw thead small { display: block; font-weight: 500; font-size: var(--text-xs); }
.tw-corner { width: 9rem; }
.tw tbody th { position: sticky; left: 0; z-index: 1; background: var(--color-cotton); border-left: 0; box-shadow: inset 4px 0 0 oklch(var(--person-ink) var(--p)); padding: 0; }
.tw tbody tr.is-alt th, .tw tbody tr.is-alt td { background: var(--color-table-alt); }
.tw tbody th button { width: 100%; min-height: 100%; padding: var(--space-xs) var(--space-xs) var(--space-xs) var(--space-md); border: 0; background: transparent; text-align: left; cursor: pointer; display: grid; gap: var(--space-3xs); font-weight: 600; font-size: var(--text-md); color: var(--color-print); }
.tw tbody th button:hover span { text-decoration: underline; text-underline-offset: 0.2em; }
.tw tbody th small { font-weight: 400; font-size: var(--text-xs); color: var(--color-muted); }
.tw td.is-trip { background: oklch(var(--person-bg) var(--p)); }
.tw tbody tr.is-alt td.is-trip { background: oklch(var(--person-bg) var(--p)); }
.tw-loc { display: block; font-size: var(--text-xs); color: var(--color-muted); margin-bottom: var(--space-2xs); }
.tw td.is-trip .tw-loc { color: oklch(var(--person-ink) var(--p)); font-weight: 600; font-size: var(--text-sm); }
.tw-meet { display: block; margin-bottom: var(--space-2xs); padding: var(--space-3xs) var(--space-2xs); border-radius: var(--radius-input); background: var(--color-go-bg); color: var(--color-go-ink); border: var(--rule-hair) solid var(--color-go-ink); overflow-wrap: anywhere; }
.tw-meet b { font-weight: 600; }
.tw-free { display: block; font-size: var(--text-xs); color: var(--color-success); }
.tw-free.is-none { color: var(--color-muted); }
.preview-tag { font-size: var(--text-xs); font-weight: 600; padding: var(--space-3xs) var(--space-xs); border-radius: var(--radius-pill); background: var(--color-hot-bg); color: var(--color-hot-ink); }
@media (max-width: 75rem) { .board { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 60rem) { .board { grid-template-columns: minmax(0, 1fr); } .seg { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
/* phone: keep the top short (about a quarter of the screen): filters hide behind one button, date chips sit on one line */
.filt-toggle { display: none; }
@media (max-width: 60rem) {
  main { padding-block: var(--space-sm) var(--space-xl); }
  .filt-toggle { display: inline-flex; width: 100%; justify-content: space-between; min-height: 40px; margin-bottom: var(--space-xs); }
  .filt-toggle::after { content: ""; width: 7px; height: 7px; border-right: 2px solid var(--color-muted); border-bottom: 2px solid var(--color-muted); transform: rotate(45deg); transition: transform var(--dur-micro) var(--ease-out); }
  .filt-toggle[aria-expanded="true"]::after { transform: rotate(-135deg); }
  .filters { display: none; margin-bottom: var(--space-xs); gap: var(--space-xs); }
  .filters.is-open { display: grid; }
  .filters .field label { font-size: var(--text-xs); }
  .field select { min-height: 40px; }
  .seg { display: flex; width: 100%; overflow-x: auto; margin-bottom: var(--space-sm); scrollbar-width: none; }
  .seg button { flex: 1 0 auto; min-height: 36px; padding: 0 var(--space-sm); white-space: nowrap; font-size: var(--text-xs); }
  .col-head { margin-top: var(--space-2xs); }
}

/* ---- Add meeting form ---- */
.btn-add { background: var(--color-accent); color: var(--color-accent-ink); font-size: var(--text-md); min-height: 46px; padding: 0 var(--space-lg); }
dialog.book { width: min(780px, calc(100vw - 24px)); max-height: calc(100vh - 24px); padding: 0; border: 0; border-radius: 12px; background: var(--color-paper); color: var(--color-ink); box-shadow: var(--cast-stock-lift), 0 0 0 1px var(--color-rule-2); overflow: hidden; }
dialog.book[open] { display: flex; flex-direction: column; }
dialog.book::backdrop { background: oklch(21% 0.012 38 / 0.5); }
.bk-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); padding: var(--space-md) var(--space-lg); border-bottom: 1px solid var(--color-rule); }
.bk-head h2 { font-size: var(--text-2xl); }
.bk-x { min-height: 44px; min-width: 44px; border: 0; background: transparent; cursor: pointer; font-size: 1.25rem; border-radius: var(--radius-stock); color: var(--color-muted); }
.bk-x:hover { background: var(--color-paper-3); color: var(--color-ink); }
.bk-form { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
.bk-body { overflow-y: auto; padding: var(--space-md) var(--space-lg) var(--space-lg); display: grid; gap: var(--space-md); align-content: start; flex: 1 1 auto; }
.bk-foot { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: center; padding: var(--space-md) var(--space-lg); border-top: 1px solid var(--color-rule); background: var(--color-paper-2); }
.bk-foot .grow { margin-right: auto; }
.bk-m { display: grid; gap: var(--space-md); padding-top: var(--space-md); border-top: 2px solid var(--color-rule-2); }
.bk-m:first-child { border-top: 0; padding-top: 0; }
.bk-m > h3 { font-size: var(--text-xl); }
.bk-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-md); }
.bk-f { display: grid; gap: var(--space-2xs); min-width: 0; align-content: start; }
.bk-f.full { grid-column: 1 / -1; }
.bk-f > label, .bk-f > .lab { font-size: var(--text-md); font-weight: 500; }
.bk-f > label small, .bk-f > .lab small { color: var(--color-muted); font-weight: 400; }
.bk-f input, .bk-f select, .bk-f textarea { width: 100%; min-height: 48px; padding: 0 var(--space-sm); border: 1px solid var(--color-rule-2); border-radius: var(--radius-input); background: var(--color-cotton); color: var(--color-print); font-size: 1rem; }
.bk-f textarea { padding: var(--space-xs) var(--space-sm); min-height: 84px; resize: vertical; line-height: 1.4; font-family: inherit; }
.bk-f input:hover, .bk-f select:hover, .bk-f textarea:hover { border-color: var(--color-muted); }
.bk-f .bad { border-color: var(--color-error); box-shadow: inset 0 0 0 1px var(--color-error); }
.bk-f .msg { color: var(--color-error); font-size: var(--text-sm); font-weight: 500; }
.bk-hint { color: var(--color-muted); font-size: var(--text-sm); }
.bk-chips { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
.bk-chips label { display: inline-flex; align-items: center; gap: var(--space-xs); min-height: 44px; padding: 0 var(--space-md); border-radius: var(--radius-pill); background: var(--color-cotton); color: var(--color-print); box-shadow: var(--edge-stock); cursor: pointer; font-size: var(--text-md); font-weight: 500; }
.bk-chips input { width: 20px; min-height: 20px; height: 20px; padding: 0; accent-color: var(--color-accent-2); }
.bk-chips label:has(input:checked) { background: var(--color-go-bg); color: var(--color-go-ink); }
.bk-alert { padding: var(--space-sm) var(--space-md); border-radius: var(--radius-card); background: var(--color-hot-bg); color: var(--color-hot-ink); font-weight: 500; }
.bk-done { display: grid; gap: var(--space-md); padding: var(--space-xl) var(--space-lg); text-align: center; justify-items: center; }
.bk-done h3 { font-size: var(--text-2xl); }
.bk-tick { width: 56px; height: 56px; border-radius: 50%; background: var(--color-go-bg); color: var(--color-go-ink); display: grid; place-items: center; font-size: 1.75rem; font-weight: 600; }
@media (max-width: 40rem) { .bk-grid { grid-template-columns: minmax(0, 1fr); } .bk-head, .bk-body, .bk-foot { padding-inline: var(--space-md); } .btn-add { padding: 0 var(--space-md); } }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
</style>
</head>
<body>
<header class="bar">
  <div class="container">
    <div class="wordmark"><h1>Travel Plans</h1><span>AXIS on-site meetings</span></div>
    <nav class="group" aria-label="Views">
      <button class="tab" type="button" data-tab="schedules">Schedules</button>
      <button class="tab" type="button" data-tab="meetings">Meetings</button>
    </nav>
    <span class="updated" id="updated"></span>
    <button class="btn btn-add" type="button" id="add">+ Add meeting</button>
    <button class="btn btn-quiet" type="button" id="theme" aria-pressed="false">Dark</button>
    <a class="btn btn-quiet" href="/logout" style="text-decoration:none;display:inline-flex;align-items:center">Sign out</a>
  </div>
</header>
<main class="container" id="main">
  <noscript><p>This page needs JavaScript to show the meetings.</p></noscript>
</main>
<script type="application/json" id="data">__DATA__</script>
<script>
(() => {
  const D = JSON.parse(document.getElementById('data').textContent);
  const IST = 19800, DAY = 86400;
  const istDay = ts => Math.floor((ts + IST) / DAY);
  const isoDay = s => { const [y, m, d] = String(s).split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); };
  const dayIso = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const fmt = (n, o) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...o }).format(new Date(n * 864e5));
  const fDay = n => fmt(n, { weekday: 'short', day: 'numeric', month: 'short' });
  const fShort = n => fmt(n, { day: 'numeric', month: 'short' });
  const fTime = ts => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ts * 1000));
  const hourLabel = h => ((h + 11) % 12 + 1) + (h < 12 ? ' am' : ' pm');
  const monday = n => n - ((new Date(n * 864e5).getUTCDay() + 6) % 7);
  const isWe = n => { const w = new Date(n * 864e5).getUTCDay(); return w === 0 || w === 6; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = n => String(n).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
  const today = istDay(D.now);
  const W0 = 9, W1 = 18; // working hours shown, IST
  const names = D.travellers.map(t => t.name);
  const HUES = [255, 165, 300, 20, 135, 205, 85, 190];
  const pstyle = n => '--p:' + HUES[Math.max(0, names.indexOf(n)) % HUES.length];
  const home = n => (D.travellers.find(t => t.name === n) || {}).home || '';
  const trips = D.trips.filter(t => t.status !== 'cancelled').map(t => ({ ...t, a: isoDay(t.from), b: isoDay(t.to) }));
  const tripLabel = t => t.a === t.b ? fDay(t.a) : fDay(t.a) + ' to ' + fDay(t.b);
  const tripOn = (who, n) => trips.find(t => t.who === who && n >= t.a && n <= t.b);
  const involves = (v, who) => v.going.includes(who) || v.tagged.includes(who);
  const inTrip = (v, t) => v.tripId === t.id || (involves(v, t.who) && istDay(v.at) >= t.a && istDay(v.at) <= t.b);

  // ---------- URL state ----------
  const S = Object.fromEntries(new URLSearchParams(location.search));
  S.tab = S.tab === 'meetings' ? 'meetings' : 'schedules';
  if (S.person !== 'all' && !names.includes(S.person)) {
    S.person = 'all';
    if (S.tab === 'schedules' && S.who === S.person) delete S.who;
  }
  function save() {
    const q = new URLSearchParams();
    for (const k of ['tab', 'who', 'city', 'by', 'trip', 'range', 'person', 'week']) if (S[k]) q.set(k, S[k]);
    history.replaceState(null, '', '?' + q.toString());
  }

  // ---------- theme ----------
  const themeBtn = document.getElementById('theme');
  const isDark = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  function paintTheme() { const d = isDark(); themeBtn.textContent = d ? 'Light' : 'Dark'; themeBtn.setAttribute('aria-pressed', String(d)); themeBtn.setAttribute('aria-label', d ? 'Switch to light theme' : 'Switch to dark theme'); }
  themeBtn.addEventListener('click', () => {
    const t = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('tp-theme', t); } catch {}
    paintTheme();
  });
  paintTheme();
  document.getElementById('updated').textContent = 'Updated ' + new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(D.built));

  // ---------- Meetings ----------
  // Booked = next 7 days, Future = days 8-30, Planned = nobody tagged yet (any future date).
  // Inside each column, meetings sit in one box per trip, or per city when there is no trip.
  const PERIODS = [
    { key: 'booked', title: 'Next 7 days', label: 'Next 7 days', from: 0, to: 7 },
    { key: 'future', title: 'Future', label: 'Days 8–30', from: 7, to: 30 },
    { key: 'planned', title: 'Planned', label: 'Planned', planned: true },
    { key: 'done', title: 'Done', label: 'Done', done: true },
  ];
  const DONE_DAYS = 14; // Done shows meetings from the last 14 days, newest first
  const rel = d => d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d < 0 ? -d + ' days ago' : 'In ' + d + ' days';
  const link = (href, text) => href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + text + '</a>' : '';
  const people = v => [...new Set([...v.going, ...v.tagged])];
  const isPlanned = v => !people(v).length;
  const tripOf = v => trips.find(t => t.id === v.tripId) || trips.find(t => inTrip(v, t));

  function matches(v) {
    if (S.who && !involves(v, S.who)) return false;
    if (S.city && v.city !== S.city) return false;
    if (S.by && v.by !== S.by) return false;
    if (S.trip) { const t = trips.find(t => String(t.id) === S.trip); if (!t || !inTrip(v, t)) return false; }
    return true;
  }

  function card(v, tone) {
    const state = n => n + (v.going.includes(n) ? ', going' : ', asked');
    const faces = people(v)
      .map(n => '<span class="face" role="img" aria-label="' + esc(state(n)) + '" title="' + esc(state(n)) + '">' + esc(initials(n)) + '</span>').join('');
    const due = tone === 'done' && v.status === 'visited' ? 'Visited' : rel(istDay(v.at) - today);
    const tip = [v.objective, v.stage].filter(Boolean).join(' · ');
    return '<article class="card tone-' + tone + '" data-vid="' + v.id + '" tabindex="0" role="button"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>'
      + '<div class="card-head"><h4>' + esc(v.company) + '</h4><span class="due">' + due + '</span></div>'
      + '<p class="card-when">' + fDay(istDay(v.at)) + ', ' + fTime(v.at) + (v.value ? ' · <span class="num">' + esc(v.value) + '</span>' : '') + (v.contact ? ' · ' + esc(v.contact) : '') + '</p>'
      + '<div class="card-foot"><span class="by">By <b>' + esc(v.by || 'unknown') + '</b></span>' + link(v.link, 'Slack') + link(v.dealLink, 'CRM') + '<span class="faces">' + faces + '</span></div>'
      + '</article>';
  }

  // One box per trip (city + traveller), else per city.
  function groups(list, newestFirst) {
    const map = new Map();
    for (const v of list) {
      const t = isPlanned(v) ? null : tripOf(v);
      const key = t ? 'trip:' + t.id : 'city:' + String(v.city || '').trim().toLowerCase();
      if (!map.has(key)) map.set(key, { key, trip: t, city: t ? t.city : v.city, list: [] });
      map.get(key).list.push(v);
    }
    const out = [...map.values()];
    const dir = newestFirst ? -1 : 1;
    for (const g of out) g.list.sort((a, b) => dir * (a.at - b.at));
    return out.sort((a, b) => dir * (a.list[0].at - b.list[0].at));
  }

  const COLLAPSE = false; // set true to bring back the open/close trip boxes
  const OPEN = new Set(); // groups the user has opened (kept across filter changes)
  function groupBox(g, tone) {
    const planned = tone === 'planned';
    const who = g.trip ? [g.trip.who] : [...new Set(g.list.flatMap(people))];
    const n = g.list.length;
    const sub = g.trip
      ? 'Trip ' + tripLabel(g.trip) + (g.trip.base ? ', staying near ' + esc(g.trip.base) : '')
      : planned ? 'Needs a traveller' : '';
    const gk = tone + ':' + g.key;
    const col = tone === 'done'; // Done trips are drop-downs, closed until clicked
    return '<details class="grp' + (planned ? ' is-planned' : '') + (col ? '' : ' no-collapse') + '" data-gk="' + esc(gk) + '"' + (!col || OPEN.has(gk) ? ' open' : '') + '>'
      + '<summary class="grp-head">' + (col ? '<span class="chev" aria-hidden="true"></span>' : '') + '<div class="grp-txt"><h3>' + esc(g.city || 'City not given')
      + (who.length ? '<span class="grp-who">' + who.map(w => '<i class="dot" style="' + pstyle(w) + '"></i>' + esc(w)).join(', ') + '</span>' : '') + '</h3>'
      + '<p>' + (sub ? '<span>' + sub + '</span>' : '') + '<span>' + n + ' meeting' + (n === 1 ? '' : 's') + '</span>' + (g.trip && g.trip.link ? link(g.trip.link, 'Trip in Slack') : '') + '</p></div></summary>'
      + '<div class="grp-list">' + g.list.map(v => card(v, tone)).join('') + '</div>'
      + '</details>';
  }

  function options(label, key, values) {
    const cur = S[key] || '';
    return '<div class="field"><label for="f-' + key + '">' + label + '</label><select id="f-' + key + '" data-filter="' + key + '"' + (cur ? ' class="is-set"' : '') + '>'
      + '<option value="">All</option>'
      + values.map(([val, text]) => '<option value="' + esc(val) + '"' + (String(val) === cur ? ' selected' : '') + '>' + esc(text) + '</option>').join('')
      + '</select></div>';
  }

  function inPeriod(v, p) {
    const day = istDay(v.at) - today;
    if (p.done) return (v.status === 'visited' || (v.status === 'open' && day < 0)) && day >= -DONE_DAYS;
    if (v.status !== 'open' || day < 0) return false;
    if (p.planned) return isPlanned(v);
    return !isPlanned(v) && day >= p.from && day < p.to;
  }

  function renderMeetings() {
    const all = D.visits.filter(v => PERIODS.some(p => inPeriod(v, p)));
    const uniq = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const rows = all.filter(matches);
    const anyFilter = S.who || S.city || S.by || S.trip;
    const upcomingTrips = trips.filter(t => t.b >= today && t.a < today + 30);
    const selected = PERIODS.find(p => p.key === S.range);
    const periods = selected ? [selected] : PERIODS;
    const nSet = [S.who, S.city, S.by, S.trip].filter(Boolean).length;
    return '<button class="btn btn-quiet filt-toggle" type="button" data-filt aria-expanded="' + FILT_OPEN + '">Filters' + (nSet ? ' (' + nSet + ' on)' : '') + '</button>'
      + '<form class="filters' + (FILT_OPEN ? ' is-open' : '') + '" aria-label="Filter meetings" onsubmit="return false">'
      + options('Traveller', 'who', names.map(n => [n, n]))
      + options('City', 'city', uniq(all.map(v => v.city)).map(c => [c, c]))
      + options('Booked by', 'by', uniq(all.map(v => v.by)).map(b => [b, b]))
      + options('Trip', 'trip', upcomingTrips.map(t => [t.id, t.who + ', ' + t.city + ', ' + fShort(t.a) + (t.a === t.b ? '' : ' to ' + fShort(t.b))]))
      + '<button class="btn btn-quiet clear" type="button" data-clear' + (anyFilter ? '' : ' disabled') + '>Clear filters</button>'
      + '</form>'
      + '<div class="seg" role="group" aria-label="Meeting dates">'
      + [{ key: 'all', label: 'All' }, ...PERIODS].map(p => '<button type="button" data-range="' + p.key + '" aria-pressed="' + (p.key === (selected?.key || 'all')) + '">' + (p.key === 'all' ? '' : '<i class="sw tone-' + p.key + '"></i>') + p.label + '</button>').join('')
      + '</div>' + (COLLAPSE ? ' <button class="btn btn-quiet expand" type="button" data-expand>Open all trips</button>' : '')
      + '<div class="board' + (selected ? ' is-single' : '') + '">'
      + periods.map(p => {
        const list = rows.filter(v => inPeriod(v, p));
        const gs = groups(list, p.done);
        const empty = anyFilter ? 'No meetings match these filters.' : p.planned ? 'Every meeting has a traveller.' : p.done ? 'Nothing in the last ' + DONE_DAYS + ' days.' : 'No meetings in this period.';
        return '<section class="col tone-' + p.key + '" aria-labelledby="h-' + p.key + '">'
          + '<header class="col-head"><h2 id="h-' + p.key + '">' + p.title + '</h2><span class="count num">' + list.length + '</span></header>'
          + (p.planned ? '<p class="col-note">Booked without a traveller. Someone still has to go.</p>' : p.done ? '<p class="col-note">Last ' + DONE_DAYS + ' days, newest first.</p>' : '')
          + '<div class="list">' + (gs.length ? gs.map(g => groupBox(g, p.key)).join('') : '<p class="empty">' + empty + '</p>') + '</div>'
          + '</section>';
      }).join('')
      + '</div>';
  }

  // ---------- Schedules ----------
  const SPAN = 28; // days on the timeline: 4 weeks from this Monday

  function timeline() {
    const start = monday(today);
    const days = Array.from({ length: SPAN }, (_, i) => start + i);
    const style = 'style="--days:' + SPAN + '"';
    const selectedWeek = weekStart();
    let h = '<div class="tl" ' + style + '>';
    h += '<div class="tl-row tl-weeks"><span class="tl-sticky" aria-hidden="true"></span>'
      + days.filter((_, i) => i % 7 === 0).map((n, k) => '<button type="button" class="tl-wk" style="grid-column:' + (k * 7 + 2) + ' / span 7" data-week="' + dayIso(n) + '" aria-pressed="' + (n === selectedWeek) + '">Week of ' + fShort(n) + '</button>').join('') + '</div>';
    h += '<div class="tl-row tl-days"><span class="tl-sticky" aria-hidden="true"></span>'
      + days.map((n, i) => '<span class="tl-d' + (isWe(n) ? ' is-we' : '') + (n === today ? ' is-today' : '') + '" style="grid-column:' + (i + 2) + '" title="' + fDay(n) + '">' + new Date(n * 864e5).getUTCDate() + '</span>').join('') + '</div>';
    names.forEach((who, row) => {
      h += '<div class="tl-row tl-person' + (row % 2 ? ' is-alt' : '') + '" style="' + pstyle(who) + '">';
      h += '<button type="button" class="tl-name tl-sticky" data-person="' + esc(who) + '" aria-pressed="' + (S.person === who) + '"><span><i class="dot"></i>' + esc(who) + '</span>' + (home(who) ? '<small>' + esc(home(who)) + '</small>' : '') + '</button>';
      h += days.map((n, i) => '<span class="tl-cell' + (isWe(n) ? ' is-we' : '') + (n === today ? ' is-today' : '') + '" style="grid-column:' + (i + 2) + '"></span>').join('');
      for (const t of trips.filter(t => t.who === who && t.b >= start && t.a < start + SPAN)) {
        const a = Math.max(t.a, start) - start, b = Math.min(t.b, start + SPAN - 1) - start;
        const long = b - a >= 3;
        h += '<button type="button" class="tl-trip" style="grid-column:' + (a + 2) + ' / ' + (b + 3) + '" data-person="' + esc(who) + '" data-week="' + dayIso(monday(t.a)) + '" title="' + esc(who + ' in ' + t.city + ', ' + tripLabel(t)) + '" aria-label="' + esc(who + ' in ' + t.city + ', ' + tripLabel(t)) + '">' + esc(long ? who + ': ' + t.city : t.city) + '</button>';
      }
      const perDay = new Map();
      for (const v of D.visits) {
        if (!involves(v, who)) continue;
        const n = istDay(v.at); if (n < start || n >= start + SPAN) continue;
        const e = perDay.get(n) || [];
        e.push(v);
        perDay.set(n, e);
      }
      for (const [n, e] of perDay) {
        const label = fDay(n) + ': ' + e.map(x => x.company).join(', ');
        // One meeting: opens its details. Several: opens that traveller's week hour by hour.
        const act = e.length === 1 ? 'data-vid="' + e[0].id + '"' : 'data-person="' + esc(who) + '" data-week="' + dayIso(monday(n)) + '"';
        h += '<button type="button" class="tl-mark" style="grid-column:' + (n - start + 2) + '" ' + act + ' aria-label="' + esc(who + ', ' + label + (e.length === 1 ? '. Open details' : '. See the day hour by hour')) + '" title="' + esc(label) + '">' + (e.length > 1 ? e.length : '') + '</button>';
      }
      h += '</div>';
    });
    return h + '</div>';
  }

  // Hours 9..17 for one person and day: meeting id, 'buffer', or null (free).
  function dayPlan(who, n) {
    const start = n * DAY - IST;
    const meets = D.visits.filter(v => involves(v, who) && istDay(v.at) === n).sort((a, b) => a.at - b.at);
    const slots = Array(W1 - W0).fill(null);
    const blocks = [];
    for (const v of meets) {
      let sh = Math.floor((v.at - start) / 3600), eh = Math.ceil((v.at + v.dur * 60 - start) / 3600);
      sh = Math.min(Math.max(sh, W0), W1 - 1); eh = Math.max(sh + 1, Math.min(eh, W1));
      if (slots.slice(sh - W0, eh - W0).some(s => s && s !== 'buffer')) { blocks.push({ v, sh, eh, stacked: true }); continue; }
      for (let x = sh; x < eh; x++) slots[x - W0] = v.id;
      if (eh < W1 && !slots[eh - W0]) slots[eh - W0] = 'buffer';
      blocks.push({ v, sh, eh });
    }
    const free = [];
    for (let x = W0; x < W1; x++) if (!slots[x - W0]) free.push(x);
    return { meets, slots, blocks, free };
  }
  function ranges(hours) {
    const out = []; let s = null, p = null;
    for (const x of [...hours, 99]) {
      if (s === null) { s = p = x; continue; }
      if (x === p + 1) { p = x; continue; }
      out.push([s, p + 1]); s = p = x;
    }
    return out;
  }
  const locOf = (who, n, meets) => { const t = tripOn(who, n); if (t) return { text: t.city, trip: true }; if (meets.length) return { text: meets[0].city, trip: false }; return { text: home(who) ? home(who) : 'Base', trip: false, home: true }; };

  function weekStart() {
    const ws = S.week && /^\\d{4}-\\d{2}-\\d{2}$/.test(S.week) ? monday(isoDay(S.week)) : NaN;
    return Number.isFinite(ws) ? ws : monday(today);
  }

  function week() {
    const who = S.person;
    const ws = weekStart();
    const everyone = who === 'all';
    const title = everyone ? 'Everyone’s week' : who + '’s week';
    const people = [{ key: 'all', label: 'All' }, ...names.map(name => ({ key: name, label: name }))];
    let h = '<section class="week" aria-labelledby="wk-title">';
    h += '<div class="week-top"><div><h2 id="wk-title" tabindex="-1">' + esc(title) + '</h2><p>' + fDay(ws) + ' to ' + fDay(ws + 6) + '. Working hours 9 am to 6 pm IST, one hour kept free after each meeting for travel.' + (everyone ? ' Pick a name to see their day hour by hour.' : '') + '</p></div>'
      + '<div class="week-ctrls"><div class="who" role="group" aria-label="Traveller">' + people.map(p => '<button type="button" data-person="' + esc(p.key) + '" aria-pressed="' + (p.key === who) + '">' + esc(p.label) + '</button>').join('') + '</div>'
      + '<div class="group" role="group" aria-label="Week navigation"><button class="btn" type="button" data-week="' + dayIso(ws - 7) + '" aria-label="Previous week">Previous</button><button class="btn" type="button" data-week="' + dayIso(monday(today)) + '"' + (ws === monday(today) ? ' disabled' : '') + '>This week</button><button class="btn" type="button" data-week="' + dayIso(ws + 7) + '" aria-label="Next week">Next</button></div>'
      + '<div class="week-jump"><label for="week-date">Jump to date</label><input type="date" id="week-date" value="' + dayIso(ws) + '"></div></div></div>';
    return h + (everyone ? teamWeek(ws) : '<div class="week-tables">' + travellerWeek(who, ws, false) + '</div>') + '</section>';
  }

  // Everyone on one screen: a row per traveller, a column per day.
  function teamWeek(ws) {
    const days = Array.from({ length: 7 }, (_, i) => ws + i);
    let h = '<div class="tw-scroll"><table class="tw"><caption class="visually-hidden">Everyone, ' + fDay(ws) + ' to ' + fDay(ws + 6) + '</caption><thead><tr><th scope="col" class="tw-corner">Traveller</th>'
      + days.map(n => '<th scope="col"' + (n === today ? ' class="is-today"' : '') + (isWe(n) ? ' data-we' : '') + '>' + fDay(n) + (n === today ? '<small>Today</small>' : '') + '</th>').join('') + '</tr></thead><tbody>';
    names.forEach((who, row) => {
      h += '<tr style="' + pstyle(who) + '"' + (row % 2 ? ' class="is-alt"' : '') + '><th scope="row"><button type="button" data-person="' + esc(who) + '"><span><i class="dot"></i>' + esc(who) + '</span>' + (home(who) ? '<small>' + esc(home(who)) + '</small>' : '') + '</button></th>';
      for (const n of days) {
        const p = dayPlan(who, n), loc = locOf(who, n, p.meets), past = n < today;
        h += '<td' + (loc.trip ? ' class="is-trip"' : '') + '>'
          + '<span class="tw-loc">' + esc(loc.text) + '</span>'
          + p.meets.map(v => '<span class="tw-meet" data-vid="' + v.id + '" tabindex="0" role="button"><b>' + fTime(v.at) + '</b> ' + esc(v.company) + '</span>').join('')
          + (past ? '' : '<span class="tw-free' + (p.free.length ? '' : ' is-none') + '">' + (p.free.length ? p.free.length + ' free hour' + (p.free.length === 1 ? '' : 's') : 'Fully booked') + '</span>')
          + '</td>';
      }
      h += '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  function travellerWeek(who, ws, showName) {
    const days = Array.from({ length: 7 }, (_, i) => ws + i);
    const wkTrips = trips.filter(t => t.who === who && t.b >= ws && t.a <= ws + 6);
    let h = '<div class="traveller-week">';
    if (showName) h += '<h3>' + esc(who) + '</h3>';
    if (wkTrips.length) {
      h += '<div class="trips-now">' + wkTrips.map(t => {
        const booked = D.visits.filter(v => inTrip(v, t)).length;
        let free = 0; for (let n = t.a; n <= t.b; n++) free += dayPlan(who, n).free.length;
        return '<p class="trip-line"><b>' + esc(t.city) + ' trip</b><span>' + tripLabel(t) + (t.base ? ', staying near ' + esc(t.base) : '') + '</span><span>' + booked + ' booked, ' + free + ' free hours</span>' + link(t.link, 'Announcement in Slack') + '</p>';
      }).join('') + '</div>';
    }
    // Desktop grid
    let g = '<div class="grid-wrap"><div class="wk" role="table" aria-label="' + esc(who) + ' hourly week">';
    g += '<span style="grid-column:1;grid-row:1" class="wk-day" aria-hidden="true"></span>';
    days.forEach((n, i) => {
      const p = dayPlan(who, n), loc = locOf(who, n, p.meets);
      g += '<div class="wk-day' + (loc.trip ? ' is-trip' : '') + (n === today ? ' is-today' : '') + '" style="grid-column:' + (i + 2) + ';grid-row:1" role="columnheader"><b>' + fDay(n) + '</b><span title="' + esc(loc.text) + '">' + esc(loc.text) + '</span></div>';
    });
    for (let x = W0; x < W1; x++) g += '<span class="wk-h" style="grid-row:' + (x - W0 + 2) + '">' + hourLabel(x) + '</span>';
    days.forEach((n, i) => {
      const p = dayPlan(who, n), col = i + 2, past = n < today;
      // Meetings that overlap in time sit side by side in one box, so none is hidden.
      const clusters = [];
      for (const b of [...p.blocks].sort((a, b) => a.sh - b.sh || a.v.at - b.v.at)) {
        const c = clusters[clusters.length - 1];
        if (c && b.sh < c.eh) { c.items.push(b); c.eh = Math.max(c.eh, b.eh); } else clusters.push({ sh: b.sh, eh: b.eh, items: [b] });
      }
      for (const c of clusters) {
        const pos = 'grid-column:' + col + ';grid-row:' + (c.sh - W0 + 2) + ' / ' + (c.eh - W0 + 2);
        if (c.items.length === 1) {
          const v = c.items[0].v;
          g += '<div class="slot is-meet" data-vid="' + v.id + '" tabindex="0" role="button" title="' + esc(fTime(v.at) + ', ' + v.company + ', booked by ' + (v.by || 'unknown')) + '" style="' + pos + '">'
            + '<span class="meta">' + fTime(v.at) + ', booked' + '</span><b>' + esc(v.company) + '</b><span class="meta">Booked by ' + esc(v.by || 'unknown') + '</span></div>';
        } else {
          g += '<div class="slot-cluster" style="' + pos + '"><span class="clash">Clash: ' + c.items.length + ' meetings overlap</span><div class="lanes">'
            + c.items.map(b => { const v = b.v;
              return '<div class="slot is-meet is-lane" data-vid="' + v.id + '" tabindex="0" role="button" title="' + esc(fTime(v.at) + ', ' + v.company + ', booked by ' + (v.by || 'unknown') + '. Overlaps another meeting.') + '"><span class="meta">' + fTime(v.at) + '</span><b>' + esc(v.company) + '</b></div>'; }).join('')
            + '</div></div>';
        }
      }
      p.slots.forEach((s, k) => { if (s === 'buffer') g += '<span class="slot is-buffer" style="grid-column:' + col + ';grid-row:' + (k + 2) + '">Travel</span>'; });
      for (const [a, b] of ranges(p.free)) {
        g += '<span class="slot is-free' + (past ? ' is-past' : '') + '" style="grid-column:' + col + ';grid-row:' + (a - W0 + 2) + ' / ' + (b - W0 + 2) + '">' + (past ? '' : 'Free') + '</span>';
      }
    });
    g += '</div></div>';
    // Phone list
    let l = '<ol class="daylist">';
    for (const n of days) {
      const p = dayPlan(who, n), loc = locOf(who, n, p.meets);
      l += '<li><div class="d-top"><b>' + fDay(n) + (n === today ? ', today' : '') + '</b><span' + (loc.trip ? ' class="is-trip"' : '') + '>' + esc(loc.text) + '</span></div>';
      for (const v of p.meets) {
        l += '<div class="d-meet" data-vid="' + v.id + '" tabindex="0" role="button"><b>' + fTime(v.at) + ' ' + esc(v.company) + '</b><small>' + esc(v.city) + ', booked by ' + esc(v.by || 'unknown') + '</small></div>';
      }
      const fr = ranges(p.free).map(([a, b]) => hourLabel(a) + ' to ' + hourLabel(b)).join(', ');
      l += n < today ? '' : '<p class="d-free' + (fr ? '' : ' is-none') + '">' + (fr ? 'Free ' + fr : 'No free hours') + '</p>';
      l += '</li>';
    }
    l += '</ol>';
    return h + g + l + '</div>';
  }

  function renderSchedules() {
    const anyTrips = trips.some(t => t.b >= today);
    return '<section class="band" aria-labelledby="tl-title">'
      + '<div class="band-head"><h2 id="tl-title">Where everyone is, next 4 weeks</h2>'
      + '<div class="legend"><span><i class="key is-trip"></i>Trip</span><span><i class="key is-booked"></i>Booked meeting</span></div></div>'
      + '<div class="tl-scroll">' + timeline() + '</div>'
      + '<p class="tl-hint">' + (anyTrips ? 'Click a green box to open the meeting, or a name or trip to see that week hour by hour.' : 'No trips announced yet. Travellers can type /trip in #travel-plans.') + '</p>'
      + '</section>'
      + (S.person ? week() : '<p class="empty">Add the travellers in the bot settings to see schedules.</p>');
  }

  // ---------- meeting detail pane ----------
  let drawerFrom = null;
  let FILT_OPEN = false; // phone only: whether the filter boxes are showing
  function toneOf(v) {
    const day = istDay(v.at) - today;
    if (v.status === 'visited' || day < 0) return 'done';
    if (isPlanned(v)) return 'planned';
    return day < 7 ? 'booked' : 'future';
  }
  const TAGS = { booked: 'Next 7 days', future: 'Coming up', planned: 'Needs a traveller', done: 'Done' };
  function openDrawer(id, from) {
    const v = D.visits.find(x => x.id === Number(id)); if (!v) return;
    closeDrawer(true);
    drawerFrom = from || null;
    const tone = toneOf(v), day = istDay(v.at), t = tripOf(v);
    const end = v.at + v.dur * 60;
    const row = (k, val) => val ? '<div class="dr-row"><dt>' + k + '</dt><dd>' + val + '</dd></div>' : '';
    const addr = v.address ? (/^https?:\\/\\//i.test(v.address) ? '<a href="' + esc(v.address) + '" target="_blank" rel="noopener">Open in Maps</a>' : esc(v.address)) : '';
    const going = v.going.map(n => '<span class="face" title="Going">' + esc(initials(n)) + '</span>' + esc(n) + ' (going)');
    const asked = v.tagged.filter(n => !v.going.includes(n)).map(n => '<span class="face" title="Asked">' + esc(initials(n)) + '</span>' + esc(n) + ' (asked)');
    const who = [...going, ...asked].join('<br>') || 'Nobody yet. Someone still has to go.';
    const deal = [v.value ? '<b class="num">' + esc(v.value) + '</b>' : '', v.stage ? esc(v.stage) : ''].filter(Boolean).join(' · ');
    const el = document.createElement('div');
    el.id = 'drawer-root';
    el.innerHTML = '<div class="scrim" data-close></div>'
      + '<aside class="drawer tone-' + tone + '" role="dialog" aria-modal="true" aria-labelledby="dr-h">'
      + '<div class="dr-top"><div><h2 id="dr-h">' + esc(v.company) + '</h2><span class="dr-tag">' + TAGS[tone] + ' · ' + rel(day - today) + '</span></div><button type="button" class="dr-x" data-close aria-label="Close">✕</button></div>'
      + '<dl class="dr-body">'
      + row('When', esc(fDay(day)) + ', ' + fTime(v.at) + ' to ' + fTime(end) + ' (' + v.dur + ' min)')
      + row('Where', esc(v.city) + (addr ? '<br>' + addr : ''))
      + row('Who we are meeting', v.contact ? esc(v.contact) : '')
      + row('Objective', v.objective ? esc(v.objective) : '')
      + row('Deal', deal + (v.dealLink ? (deal ? '<br>' : '') + '<a href="' + esc(v.dealLink) + '" target="_blank" rel="noopener">Deal in CRM</a>' : ''))
      + row('Notes', v.notes ? esc(v.notes) : '')
      + row('Outcome', v.outcome ? esc(v.outcome) : '')
      + row('Travelling', who)
      + row('Trip', t ? esc(t.who + ', ' + t.city + ', ' + tripLabel(t)) + (t.base ? '<br>Staying near ' + esc(t.base) : '') + (t.link ? '<br><a href="' + esc(t.link) + '" target="_blank" rel="noopener">Trip in Slack</a>' : '') : '')
      + row('Booked by', esc(v.by || 'unknown'))
      + (v.link ? '<div class="dr-row"><dd class="dr-links"><a href="' + esc(v.link) + '" target="_blank" rel="noopener">Open in Slack</a></dd></div>' : '')
      + '</dl></aside>';
    document.body.append(el);
    document.body.classList.add('has-drawer');
    el.querySelector('.dr-x').focus();
  }
  function closeDrawer(quiet) {
    const el = document.getElementById('drawer-root'); if (!el) return;
    el.remove(); document.body.classList.remove('has-drawer');
    if (!quiet && drawerFrom && document.contains(drawerFrom)) drawerFrom.focus();
    drawerFrom = null;
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { closeDrawer(); return; }
    const c = e.target.closest('[data-vid]');
    if (c && !e.target.closest('a')) openDrawer(c.dataset.vid, c);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeDrawer();
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-vid]')) { e.preventDefault(); openDrawer(e.target.dataset.vid, e.target); }
  });

  // ---------- render + events ----------
  const main = document.getElementById('main');
  function render() {
    document.querySelectorAll('.tab').forEach(b => { if (b.dataset.tab === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    main.innerHTML = S.tab === 'schedules' ? renderSchedules() : renderMeetings();
    syncExpand();
    save();
  }
  function syncExpand() { const b = main.querySelector('[data-expand]'); if (b) b.textContent = main.querySelector('.grp:not([open])') || !main.querySelector('.grp') ? 'Open all trips' : 'Close all trips'; }
  document.querySelector('.bar nav').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    if (S.tab === b.dataset.tab) return;
    S.tab = b.dataset.tab;
    if (S.tab === 'schedules') delete S.week;
    render();
    window.scrollTo(0, 0);
  });
  main.addEventListener('click', e => {
    const sm = e.target.closest('.grp > summary'); if (!sm || e.target.closest('a')) return;
    const d = sm.parentElement;
    if (d.classList.contains('no-collapse')) { e.preventDefault(); return; }
    setTimeout(() => { if (d.open) OPEN.add(d.dataset.gk); else OPEN.delete(d.dataset.gk); }, 0);
  });
  main.addEventListener('toggle', e => {
    const g = e.target.closest && e.target.closest('.grp'); if (!g) return;
    if (g.open) OPEN.add(g.dataset.gk); else OPEN.delete(g.dataset.gk);
    syncExpand();
  }, true);
  main.addEventListener('change', e => {
    if (e.target.id === 'week-date' && e.target.value) {
      S.week = dayIso(monday(isoDay(e.target.value)));
      render();
      document.getElementById('week-date').focus();
      return;
    }
    const f = e.target.closest('[data-filter]'); if (!f) return;
    S[f.dataset.filter] = f.value || ''; render();
    const again = document.getElementById(f.id); if (again) again.focus();
  });
  main.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.hasAttribute('data-expand')) {
      const groups = [...main.querySelectorAll('.grp')], anyClosed = groups.some(g => !g.open);
      groups.forEach(g => { g.open = anyClosed; if (anyClosed) OPEN.add(g.dataset.gk); else OPEN.delete(g.dataset.gk); });
      t.textContent = anyClosed ? 'Close all trips' : 'Open all trips';
      return;
    }
    if (t.hasAttribute('data-filt')) {
      FILT_OPEN = !FILT_OPEN;
      t.setAttribute('aria-expanded', String(FILT_OPEN));
      main.querySelector('.filters').classList.toggle('is-open', FILT_OPEN);
      return;
    }
    if (t.hasAttribute('data-clear')) { S.who = S.city = S.by = S.trip = ''; render(); return; }
    if (t.dataset.range) {
      const range = t.dataset.range;
      S.range = range === 'all' ? '' : range;
      render();
      main.querySelector('[data-range="' + range + '"]').focus();
      return;
    }
    if (t.dataset.person || t.dataset.week) {
      if (t.dataset.person) S.person = t.dataset.person;
      if (t.dataset.week) S.week = t.dataset.week;
      else if (t.classList.contains('tl-name')) S.week = '';
      const fromTimeline = !!t.closest('.band');
      const controls = t.closest('.week-ctrls');
      const controlIndex = controls ? [...controls.querySelectorAll('button')].indexOf(t) : -1;
      render();
      if (fromTimeline) {
        const heading = document.getElementById('wk-title');
        heading?.focus({ preventScroll: true });
        document.querySelector('.week')?.scrollIntoView({ block: 'start' });
      } else if (controlIndex >= 0) {
        const control = main.querySelectorAll('.week-ctrls button')[controlIndex];
        if (control?.disabled) document.getElementById('week-date').focus();
        else control?.focus();
      }
    }
  });

  // ---------- Add meeting form ----------
  const MAXM = 6;
  const bk = document.createElement('dialog');
  bk.className = 'book'; bk.id = 'book'; bk.setAttribute('aria-labelledby', 'bk-h');
  document.body.append(bk);
  const openTrips = () => trips.filter(t => t.status === 'open' && t.b >= today).sort((a, b) => a.a - b.a);
  const timeOpts = () => {
    let o = '<option value="">Pick a time</option>';
    for (let m = 7 * 60; m <= 21 * 60; m += 15) { const h = Math.floor(m / 60), mi = m % 60; o += '<option value="' + String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') + '">' + ((h + 11) % 12 + 1) + ':' + String(mi).padStart(2, '0') + (h < 12 ? ' am' : ' pm') + '</option>'; }
    return o;
  };
  const fld = (cls, key, label, control, hint) => '<div class="bk-f ' + cls + '" data-f="' + key + '"><label>' + label + (hint ? ' <small>' + hint + '</small>' : '') + '</label>' + control + '<span class="msg" hidden></span></div>';
  function mSection(i) {
    const trs = openTrips();
    const tripSel = trs.length ? fld('full', 'trip', 'Is this for a trip already announced?', '<select data-k="trip"><option value="">No, not part of a trip</option>'
      + trs.map(t => '<option value="' + t.id + '">' + esc(t.who + ' in ' + t.city + ', ' + tripLabel(t)) + '</option>').join('') + '</select>',
      '(the traveller is added automatically)') : '';
    const chips = D.travellers.map(t => '<label><input type="checkbox" data-k="tagged" value="' + esc(t.id) + '">' + esc(t.name) + '</label>').join('');
    return '<section class="bk-m" data-m="' + i + '"><h3>' + (i === 1 ? 'The meeting' : 'Meeting ' + i) + '</h3><div class="bk-grid">'
      + tripSel
      + fld('', 'company', 'Company', '<input data-k="company" maxlength="120" autocomplete="off">')
      + fld('', 'contact', 'Meeting with', '<input data-k="contact" maxlength="150" placeholder="Name and designation" autocomplete="off">')
      + fld('', 'city', 'City', '<input data-k="city" maxlength="60" placeholder="e.g. Mumbai" autocomplete="off">')
      + fld('', 'phone', 'Contact number', '<input data-k="phone" type="tel" inputmode="tel" maxlength="30" placeholder="e.g. 98765 43210" autocomplete="off">', '(optional)')
      + fld('full', 'address', 'Address or Google Maps link', '<input data-k="address" maxlength="300" autocomplete="off">', '(optional)')
      + fld('', 'when', 'Date', '<input type="date" data-k="date" min="' + dayIso(today) + '">')
      + fld('', 'time', 'Time (India time)', '<select data-k="time">' + timeOpts() + '</select>')
      + fld('', 'duration', 'Expected length', '<select data-k="duration">' + D.durations.map(d => '<option value="' + d[1] + '"' + (d[1] === '60' ? ' selected' : '') + '>' + esc(d[0]) + '</option>').join('') + '</select>')
      + fld('', 'deal_value', 'Deal value', '<input data-k="deal_value" maxlength="60" placeholder="e.g. 40 L / year" autocomplete="off">', '(optional)')
      + fld('', 'deal_stage', 'Deal stage', '<select data-k="deal_stage"><option value="">Not sure</option>' + D.stages.map(x => '<option>' + esc(x) + '</option>').join('') + '</select>', '(optional)')
      + fld('', 'deal_link', 'Freshsales deal link', '<input data-k="deal_link" type="url" placeholder="https://" autocomplete="off">', '(optional)')
      + fld('full', 'objective', 'Objective of the meeting', '<textarea data-k="objective" maxlength="1000"></textarea>')
      + '<div class="bk-f full" data-f="tagged"><span class="lab">Who should go? <small>(they get a Slack message. Leave empty if you are not sure: it shows as "Needs a traveller")</small></span><div class="bk-chips">' + chips + '</div></div>'
      + fld('full', 'notes', 'Anything else', '<textarea data-k="notes" maxlength="1000"></textarea>', '(parking, security pass, who else attends)')
      + '</div></section>';
  }
  function bkOpen() {
    const saved = (() => { try { return localStorage.getItem('tp-by') || ''; } catch { return ''; } })();
    bk.innerHTML = '<div class="bk-head"><h2 id="bk-h">Add an on-site meeting</h2><button type="button" class="bk-x" data-bk-close aria-label="Close">✕</button></div>'
      + '<form class="bk-form" novalidate><div class="bk-body">'
      + '<div class="bk-alert" id="bk-alert" role="alert" hidden></div>'
      + fld('', 'by', 'Your name', '<select data-k="by"><option value="">Pick your name</option>' + D.people.map(p => '<option value="' + esc(p.id) + '"' + (p.id === saved ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>')
      + '<p class="bk-hint">This posts a card in #travel-plans, the same as typing /visit in Slack, and tells the traveller.</p>'
      + '<div id="bk-ms">' + mSection(1) + '</div>'
      + '</div><div class="bk-foot"><button type="button" class="btn grow" id="bk-more">+ Add another meeting</button><button type="button" class="btn" data-bk-close>Cancel</button><button type="submit" class="btn btn-add" id="bk-post">Post meeting</button></div></form>';
    if (!bk.open) bk.showModal();
    bk.querySelector(saved ? '[data-k="company"]' : '[data-k="by"]').focus();
  }
  const bkSections = () => [...bk.querySelectorAll('.bk-m')];
  function bkLabels() {
    const n = bkSections().length;
    bk.querySelector('#bk-post').textContent = n > 1 ? 'Post all ' + n + ' meetings' : 'Post meeting';
    bk.querySelector('#bk-more').disabled = n >= MAXM;
  }
  const bkVal = (sec, k) => { const e = sec.querySelector('[data-k="' + k + '"]'); return e ? e.value.trim() : ''; };
  function bkMark(scope, key, text) {
    const f = scope.querySelector('[data-f="' + key + '"]'); if (!f) return;
    const m = f.querySelector('.msg'); if (m) { m.textContent = text; m.hidden = false; }
    f.querySelectorAll('input:not([type=checkbox]),select,textarea').forEach(e => e.classList.add('bad'));
  }
  function bkClear() { bk.querySelectorAll('.msg').forEach(m => { m.hidden = true; }); bk.querySelectorAll('.bad').forEach(e => e.classList.remove('bad')); const a = bk.querySelector('#bk-alert'); if (a) a.hidden = true; }
  function bkAlert(t) { const a = bk.querySelector('#bk-alert'); a.textContent = t; a.hidden = false; a.scrollIntoView({ block: 'nearest' }); }
  async function bkSubmit() {
    bkClear();
    const by = bk.querySelector('[data-k="by"]').value;
    let bad = false, first = null;
    const flag = (scope, key, text) => { bkMark(scope, key, text); bad = true; first = first || scope.querySelector('[data-f="' + key + '"]'); };
    if (!by) flag(bk, 'by', 'Pick your name.');
    const meetings = bkSections().map(sec => {
      const date = bkVal(sec, 'date'), time = bkVal(sec, 'time');
      if (!bkVal(sec, 'company')) flag(sec, 'company', 'Enter the company.');
      if (!bkVal(sec, 'city')) flag(sec, 'city', 'Enter the city.');
      if (!date) flag(sec, 'when', 'Pick a date.');
      if (!time) flag(sec, 'time', 'Pick a time.');
      const link = bkVal(sec, 'deal_link');
      const cname = bkVal(sec, 'contact'), phone = bkVal(sec, 'phone');
      if (phone && phone.replace(/[^0-9]/g, '').length < 8) flag(sec, 'phone', 'Enter the full number, with at least 8 digits.');
      if (link && !/^https?:[/][/]/i.test(link)) flag(sec, 'deal_link', 'Paste the full link, starting with https://');
      return {
        trip: bkVal(sec, 'trip'), company: bkVal(sec, 'company'), city: bkVal(sec, 'city'), address: bkVal(sec, 'address'),
        when: date && time ? date + 'T' + time : '', duration: bkVal(sec, 'duration'), contact: phone ? (cname ? cname + ' (' + phone + ')' : phone) : cname, objective: bkVal(sec, 'objective'),
        deal_value: bkVal(sec, 'deal_value'), deal_stage: bkVal(sec, 'deal_stage'), deal_link: link, notes: bkVal(sec, 'notes'),
        tagged: [...sec.querySelectorAll('[data-k="tagged"]:checked')].map(c => c.value),
      };
    });
    if (bad) { bkAlert('Some details are missing. Check the red messages below.'); first && first.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const btn = bk.querySelector('#bk-post'); btn.disabled = true; const label = btn.textContent; btn.textContent = 'Posting...';
    try { localStorage.setItem('tp-by', by); } catch {}
    try {
      const r = await fetch('/api/book', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ by, meetings }) });
      if (r.status === 401) { location.href = '/login'; return; }
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { bkDone(j.count); return; }
      btn.disabled = false; btn.textContent = label;
      if (j.errors) {
        const secs = bkSections();
        for (const [k, msg] of Object.entries(j.errors)) {
          const m = /^m(\d+)_(.+)$/.exec(k);
          if (m) bkMark(secs[Number(m[1]) - 1] || bk, m[2], msg); else bkMark(bk, k, msg);
        }
        bkAlert('Please fix the red messages below, then press Post again.');
      } else bkAlert(j.error || 'Something went wrong. Nothing was posted. Please try again.');
    } catch { btn.disabled = false; btn.textContent = label; bkAlert('Could not reach the server. Check your internet and try again. Nothing was posted.'); }
  }
  function bkDone(n) {
    bk.innerHTML = '<div class="bk-head"><h2>Meeting posted</h2><button type="button" class="bk-x" data-bk-close aria-label="Close">✕</button></div>'
      + '<div class="bk-done"><div class="bk-tick" aria-hidden="true">✓</div><h3>' + (n > 1 ? n + ' meetings are' : 'The meeting is') + ' in #travel-plans</h3>'
      + '<p class="bk-hint">The card is posted in Slack and the traveller has been told. It shows on this page in a moment.</p>'
      + '<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center"><button type="button" class="btn" id="bk-again">Add another</button><button type="button" class="btn btn-add" data-bk-close>Done</button></div></div>';
    bk.dataset.posted = '1';
  }
  document.getElementById('add').addEventListener('click', bkOpen);
  bk.addEventListener('click', e => {
    if (e.target === bk || e.target.closest('[data-bk-close]')) { bk.close(); return; }
    if (e.target.id === 'bk-again') { bk.dataset.posted = ''; bkOpen(); return; }
    if (e.target.id === 'bk-more') {
      const n = bkSections().length; if (n >= MAXM) return;
      bk.querySelector('#bk-ms').insertAdjacentHTML('beforeend', mSection(n + 1));
      bkLabels(); const sec = bkSections()[n]; sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); sec.querySelector('[data-k="company"]').focus({ preventScroll: true });
    }
  });
  bk.addEventListener('submit', e => { e.preventDefault(); bkSubmit(); });
  function clearMsg(el) {
    if (!el || !el.closest) return;
    if (el.classList.contains('bad')) el.classList.remove('bad');
    const f = el.closest('.bk-f'); const m = f && f.querySelector('.msg'); if (m) m.hidden = true;
    if (!bk.querySelector('.msg:not([hidden])')) { const a = bk.querySelector('#bk-alert'); if (a) a.hidden = true; }
  }
  bk.addEventListener('change', e => {
    if (e.target.matches('[data-k="trip"]')) {
      const sec = e.target.closest('.bk-m'), t = trips.find(x => String(x.id) === e.target.value), date = sec.querySelector('[data-k="date"]');
      if (t) {
        date.min = dayIso(Math.max(t.a, today)); date.max = dayIso(t.b);
        if (date.value && (isoDay(date.value) < t.a || isoDay(date.value) > t.b)) date.value = '';
        const cityEl = sec.querySelector('[data-k="city"]'); if (!cityEl.value) cityEl.value = t.city;
        const tr = D.travellers.find(x => x.name === t.who); const box = tr && sec.querySelector('[data-k="tagged"][value="' + tr.id + '"]'); if (box) box.checked = true;
      } else { date.min = dayIso(today); date.removeAttribute('max'); }
    }
    clearMsg(e.target);
  });
  bk.addEventListener('input', e => clearMsg(e.target));
  bk.addEventListener('close', () => { if (bk.dataset.posted) location.reload(); });
  render();
  // Keep it fresh: reload every 5 minutes while the tab is visible (filters stay, they live in the URL).
  setInterval(() => { if (document.visibilityState === 'visible' && !bk.open) location.reload(); }, 5 * 60 * 1000);
})();
</script>
</body>
</html>`;
