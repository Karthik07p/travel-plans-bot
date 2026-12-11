// Daily 09:30 IST run (Mon to Fri): channel digest, nudges, day-before reminders, "did it happen?" prompts.
import { listVisits, updateVisit, logAction } from './db.js';
import { slackApi, dm, actionButtons } from './slack.js';
import { now, istDay, fmtWhen, fmtDay, isWeekend, esc, stateOf, mentions } from './shared.js';

export async function runDaily(env) {
  const t = now();
  const today = istDay(t);
  let nextRun = today + 1;                 // the next weekday the bot runs
  while (isWeekend(nextRun)) nextRun++;
  const visits = (await listVisits(env, t - 30 * 86400)).filter(v => v.status === 'open');
  const summary = { digest: 0, nudges: 0, dayBefore: 0, outcomePrompts: 0 };

  // 1. Digest: meetings in the next 14 days that nobody has confirmed.
  const uncovered = visits.filter(v => v.starts_at >= t && v.starts_at < t + 14 * 86400 && !v.confirmed.length);
  if (uncovered.length) {
    const lines = uncovered.map(v => {
      const days = istDay(v.starts_at) - today;
      const flag = days <= 7 ? ':red_circle:' : ':large_orange_circle:';
      const who = v.tagged.length ? `asked ${mentions(v.tagged)}` : '*nobody tagged*';
      const name = v.permalink ? `<${v.permalink}|${esc(v.company)}>` : `*${esc(v.company)}*`;
      return `${flag} ${name}, ${esc(v.city)} - ${fmtWhen(v.starts_at)} (in ${days} day${days === 1 ? '' : 's'}) - ${who}`;
    });
    const cities = {};
    for (const v of uncovered) cities[v.city] = (cities[v.city] || 0) + 1;
    const clusters = Object.entries(cities).filter(([, n]) => n >= 2).map(([c, n]) => `${n} in ${c}`);
    await slackApi(env, 'chat.postMessage', {
      channel: env.CHANNEL_ID, unfurl_links: false,
      text: `${uncovered.length} on-site meeting(s) in the next 14 days still need a traveller`,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: `${uncovered.length} meeting${uncovered.length === 1 ? '' : 's'} still need a traveller` } },
        { type: 'section', text: { type: 'mrkdwn', text: lines.join('\n').slice(0, 2900) } },
        ...(clusters.length ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: `Trip idea: ${clusters.join(', ')} - one trip can cover them.` }] }] : []),
        ...(env.DASHBOARD_URL ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: `<${env.DASHBOARD_URL}|Open the travel dashboard>` }] }] : []),
      ],
    });
    summary.digest = uncovered.length;
  }

  for (const v of visits) {
    // 2. Nudge tagged people who have not answered for 24 h.
    if (v.starts_at > t && v.tagged.length && t - (v.last_nudge_at || v.created_at) >= 24 * 3600) {
      for (const u of v.tagged) {
        await dm(env, u, `Reminder: can you go to ${v.company}?`, [
          { type: 'section', text: { type: 'mrkdwn', text: `:bell: Still waiting for your answer: *${esc(v.company)}*, ${esc(v.city)} - ${fmtWhen(v.starts_at)}.${v.permalink ? ` <${v.permalink}|Open the card>` : ''}` } },
          actionButtons(v, { compact: true }),
        ]);
        summary.nudges++;
      }
      await updateVisit(env, v.id, { last_nudge_at: t });
    }
    // 3. Reminder the working day before, to whoever is going. The bot runs Mon to Fri,
    //    so Friday's run also covers Saturday, Sunday and Monday meetings.
    const d = istDay(v.starts_at);
    if (d > today && d <= nextRun) {
      const when = d === today + 1 ? 'Tomorrow' : fmtDay(d);
      for (const u of v.confirmed) {
        await dm(env, u, `${when}: ${v.company}, ${v.city}`, [{
          type: 'section', text: {
            type: 'mrkdwn',
            text: `:calendar: *${when}:* ${esc(v.company)}, ${esc(v.city)} - ${fmtWhen(v.starts_at)}\n*Meeting with:* ${esc(v.contact || '-')}\n*Objective:* ${esc(v.objective || '-')}\n*Address:* ${esc(v.address || '-')}${v.notes ? `\n*Notes:* ${esc(v.notes)}` : ''}${v.bde_id ? `\nQuestions? Ask <@${v.bde_id}>.` : ''}`,
          },
        }]);
        summary.dayBefore++;
      }
    }
    // 4. Meeting date has passed and it is still open: ask the BDE what happened.
    if (istDay(v.starts_at) < today && !v.outcome_prompted && v.bde_id) {
      const state = stateOf(v);
      await dm(env, v.bde_id, `Did the ${v.company} meeting happen?`, [
        { type: 'section', text: { type: 'mrkdwn', text: `:question: Did the on-site meeting with *${esc(v.company)}* (${fmtWhen(v.starts_at)}) happen?${state !== 'confirmed' ? ' Nobody from the travel team confirmed it.' : ''} Mark it visited with the outcome, reschedule it, or cancel it.` } },
        actionButtons(v),
      ]);
      await updateVisit(env, v.id, { outcome_prompted: 1 });
      await logAction(env, v.id, null, 'outcome_prompt');
      summary.outcomePrompts++;
    }
  }
  console.log('daily run', JSON.stringify(summary));
  return summary;
}
