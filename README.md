# Travel Plans: a Slack bot and dashboard for on-site meetings

Sales reps log client meetings that need someone to travel. The bot turns each one into a card in a Slack channel, asks the right people to go, keeps a shared calendar in step, and feeds a password-protected dashboard that shows who is where.

I built it for a small B2B sales team where reps booked on-site meetings in chat and nobody could see, in one place, which meetings still had no one to attend them.

**Live demo (invented data, nothing is posted):** https://karthik07p.github.io/projects/travel-plans/demo/

![Schedules tab](demo/img/schedules.png)
![Meetings tab](demo/img/meetings.png)

## What it does
- **Log a meeting** with `/visit` or a pinned button: company, city, time, contact, objective, deal value and stage, and who should go. One form takes up to six meetings.
- **One card per meeting** in the channel. Tagged travellers are mentioned and get one DM with *I'll go* and *Can't make it* buttons. The card moves through Needs traveller, Waiting for yes, Confirmed, Visited or Cancelled, and every change edits the card and the calendar event.
- **Trips (`/trip`):** a traveller announces a trip ("Jordan, Singapore, 15 to 18 Dec"). Reps book meetings straight into it, and the post shows how many free hours are left.
- **Google Calendar:** every meeting is an event. Confirmed travellers are added as attendees.
- **Daily 09:30 digest (Mon to Fri):** meetings in the next 14 days with nobody confirmed, nudges, day-before briefs and "did it happen?" prompts.
- **Dashboard:** a Meetings board (Next 7 days, Future, Planned, Done) and a Schedules tab with a team timeline and an hourly week view. Filters live in the URL so a link can be shared.

## Stack
Cloudflare Workers and D1 (SQLite), the Slack API, Google Calendar API. No framework: the dashboard is one server-rendered HTML page with its data embedded as JSON.

## Run the demo
```
node demo/build-demo.mjs   # writes demo/index.html from invented data
```

## Run it for real
1. Create a D1 database and copy `wrangler.example.toml` to `wrangler.toml` with your ids.
2. `npx wrangler d1 execute <name> --file schema.sql`
3. Create the Slack app from `slack-manifest.yml` (replace the worker URL) and set the secrets listed in `wrangler.example.toml`.
4. `npx wrangler deploy`

`test/e2e.mjs` is a local check that sends signed Slack payloads to a dry-run worker (`.dev.vars.example` has the dry-run settings).

## Privacy
This repository holds code only. All names, companies and numbers in the demo and tests are invented, and no keys, ids or URLs from a real workspace are included.
