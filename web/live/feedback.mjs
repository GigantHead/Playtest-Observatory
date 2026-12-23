import { $, icon, esc, num, act, note, openFile, saveBlob, notify, options, pc, tag } from './kit.mjs';
import {
  GROUP,
  goals,
  level,
  linkStudy,
  combine,
  evidence,
  goalCounts,
  checkRetries,
  returnGroups,
  reportedPatterns,
  segment,
  interests,
  importance,
} from '../engine/fieldwork.mjs';
import { outcomes } from '../engine/motivation.mjs';
import { sheet } from './questionnaire.mjs';
const answers = new Map();
function card(t, value, base, desc) {
  return `<div class="measure"><span>${esc(t)}</span><strong>${esc(value)}</strong><small>${esc(base)} · ${esc(desc)}</small></div>`;
}
const ratio = (x) => (x.eligible ? x.yes + ' / ' + x.eligible : '—');
const histogram = (x, what) => `<div><h3>${what} · ${x.n} ratings</h3>
 <div class="hist">${x.hist.map((n, i) => `<span><b>${n}</b><i style="height:${(n / Math.max(...x.hist, 1)) * 60}px"></i><small>${i + 1}</small></span>`).join('')}</div></div>`;
const subject = (s) => s.linkedPool || s.manifest;
function reported(rows) {
  if (!rows.length) return '';
  const d = reportedPatterns(rows),
    answered = d.reasons.reduce((n, t) => n + t.yes + t.no, 0);
  const metrics = [
    ['Stopped after enjoying the game', 'Enjoyment 6–7 and a free choice', d.enjoymentAndStop],
    ['Restarted while frustrated', 'Frustration 6–7 and a free choice', d.frictionAndRetry],
    ['Came back after stopping', 'Stopped at first opportunity', d.visitAfterStop],
    ['Came back after retrying', 'Retried at first opportunity', d.visitAfterRetry],
    ['Came back after saying yes', 'Intended to return', d.visitIfIntended],
    ['Came back after saying no', 'Did not intend to return', d.visitIfUnintended],
    ['Ended with another goal', 'Named specific goals at both times', d.changed],
  ];
  return `<section class="panel stack" id="patterns"><h2>Where did experience and behavior differ?</h2>
    <p>Read each row within the selected audience. Every fraction uses only people who answered both relevant questions. A dash means no eligible answers.</p>
    <div class="table-scroll"><table><thead><tr><th>Reported outcome</th><th>Who could count</th><th>Yes / eligible</th></tr></thead><tbody>
    ${metrics.map(([label, who, x]) => `<tr><td>${label}</td><td>${who}</td><td>${ratio(x)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="small">For later visits we require a yes or no with access. The 6–7 bands describe the two highest ratings on each scale. They are a way to find cases to investigate.</p>
    ${
      d.transitions.length
        ? `<details><summary>How did goals change?</summary><div class="table-scroll"><table><thead><tr><th>Before play</th><th>At the end</th><th>Reports</th></tr></thead><tbody>
    ${d.transitions.map((t) => `<tr><td>${esc(goals[t.start])}</td><td>${esc(goals[t.end])}</td><td>${t.n}</td></tr>`).join('')}</tbody></table></div></details>`
        : ''
    }
    <h3>What influenced a later visit?</h3>
    ${
      answered
        ? `<div class="table-scroll"><table><thead><tr><th>Reason given after one week</th><th>Returned</th><th>Did not return</th></tr></thead><tbody>
    ${d.reasons.map((t) => `<tr><td>${esc(t.label)}</td><td>${t.yes}</td><td>${t.no}</td></tr>`).join('')}</tbody></table></div>`
        : '<p>No one in this selection has supplied a reason at follow-up.</p>'
    }
    <small>${answered} of ${rows.filter((r) => ['yes', 'no'].includes(r.week)).length} eligible follow-ups included a reason. These are reported explanations. They cannot establish the effect of a game feature.</small>
  </section>`;
}
function showResults(s, rows) {
  const cells =
    s.linkedPool?.byGoal ||
    goalCounts(
      outcomes(s.history).rows.map((l) => ({ goal: s.history[0].lanes[l.id].mind.tactic, first: l.first }))
    );
  const data = evidence(rows);
  const route = $('#feedbackBody');
  const validation = checkRetries(cells, rows);
  const names = [...new Set([...Object.keys(cells), ...rows.map((t) => t.goal)])];
  route.innerHTML = `<section class="panel stack">
  <div class="row wrap"><h2>Player reports</h2>${tag(rows.length + ' response files after matching', 'aqua')}</div>
  <div class="statline">
   ${card('Enjoyment', data.enjoyment.n ? num(data.enjoyment.mean, 2) + ' / 7' : '—', data.enjoyment.n + ' ratings', 'self-report')}
   ${card('Started again', ratio(data.again), pc(data.again.yes, data.again.eligible), 'eligible choices')}
   ${card('Would return', ratio(data.intent), pc(data.intent.yes, data.intent.eligible), 'stated intent')}
   ${card('Came back', ratio(data.week), pc(data.week.yes, data.week.eligible), '24 h to 7 days')}
  </div>
  <div class="inputs">${histogram(data.enjoyment, 'Enjoyment')}${histogram(data.frustration, 'Frustration')}</div>
  <p class="small">${data.missing} follow-ups pending. ${rows.length - data.week.eligible - data.missing} had unknown access or no opportunity. Only explicit, eligible yes and no answers enter each ratio. A token can identify a response across files, never a verified unique person.</p>
  ${
    rows.length
      ? `<h3>What influenced the first retry choice?</h3>
   <div class="table-scroll"><table><thead><tr><th>Reason given</th><th>Reports</th><th>Enjoyment</th><th>Retried</th><th>Would return</th><th>Returned later</th></tr></thead>
   <tbody>${returnGroups(rows)
     .map(
       (q) =>
         `<tr><td>${esc(q.label)}</td><td>${q.n}</td><td>${q.enjoyment.n ? num(q.enjoyment.mean, 2) + ' / 7 · n=' + q.enjoyment.n : '—'}</td><td>${ratio(q.again)}</td><td>${ratio(q.intent)}</td><td>${ratio(q.week)}</td></tr>`
     )
     .join('')}</tbody></table></div>
   <p class="small">Each column counts its own eligible answers. Filters change the volunteer rows only. These patterns cannot isolate the effect of a feature.</p>`
      : ''
  }
  </section>
  ${reported(rows)}
  <section class="panel stack"><h2>Did the bots anticipate immediate retries?</h2>
  <p>Compare the selected bot group with people who named a similar initial goal. Keep the game version and invitation criteria fixed before collecting responses.</p>
  <div class="table-scroll"><table><thead><tr><th>Starting goal</th><th>Bot retries</th><th>Player retries</th><th>Player enjoyment</th><th>Later visits</th></tr></thead><tbody>
  ${names
    .map((k) => {
      const group = evidence(rows.filter((t) => t.goal === k)),
        bot = cells[k];
      const counts = { yes: bot?.restarted || 0, eligible: bot?.eligible || 0 };
      return `<tr><td>${esc(goals[k])}</td><td>${ratio(counts)}</td><td>${ratio(group.again)}</td><td>${group.enjoyment.n ? num(group.enjoyment.mean, 2) + ' / 7 · n=' + group.enjoyment.n : '—'}</td><td>${ratio(group.week)}</td></tr>`;
    })
    .join('')}</tbody></table></div>
  <h3>Does the starting goal help?</h3>
   <p class="small">Use the bot retry fraction for each starting goal to predict each eligible player's immediate choice. Compare it with the fraction for the whole bot group on the same players. Mean squared error runs from 0 to 1. Lower is closer.</p>
   <div class="statline">
    ${card('By goal', validation.used ? num(validation.byGoal, 4) : '—', 'Error', 'matched goals')}
    ${card('Whole audience', validation.used ? num(validation.pooled, 4) : '—', 'Error', validation.eligibleBots + ' eligible bots')}
    ${card('Reports scored', validation.used, 'Same set', 'both errors')}
    ${card('Excluded', validation.missingGoal + validation.unresolved, validation.missingGoal + ' no bot match', validation.unresolved + ' no choice')}
   </div>
   <p class="small">Choose the model before collecting answers. A small group can give extreme estimates. Reserve fresh responses to test any later changes.</p>
  ${note('Bot goals are assignments. Player goals are self-reported. A difference may reflect who was recruited or who reached an ending. This display cannot establish what caused people to return.')}
  </section>`;
}
export function feedback(s) {
  const m = subject(s);
  $('#desk').className = 'sheet';
  if (
    !s.linkedPool &&
    (!m ||
      !s.history.length ||
      !['recorded', 'complete'].includes(s.phase) ||
      (s.phase === 'recorded' && s.status !== 'complete'))
  ) {
    $('#desk').innerHTML =
      `<div class="sheet-head"><h1>Player feedback</h1>${s.agents.length ? act('val-open', 'Validate agents', 'lab', 'primary') : ''}</div><div class="panel stack"><h2>Choose a completed run first</h2><p>Link an offline questionnaire to a single build, target audience and recording. The answers stay separate from simulated behavior.</p><div class="row wrap">${s.hasPools ? act('pools', 'Cohorts', 'lab', 'quiet') : ''}${!s.meta.archive ? act('recordings', 'Recordings', 'archive', 'quiet') : ''}${act(s.manifest ? 'room' : 'mixer', s.manifest ? 'Live room' : 'Choose audience', 'play', 'primary')}</div></div>`;
    return;
  }
  const link = linkStudy(m);
  const rows = answers.get(m.id) || [];
  $('#desk').innerHTML =
    `<div class="sheet-head"><div><span class="kicker">${esc(m.title)} / ${esc(m.personas.config.name)} · ${s.linkedPool ? esc(m.mode) + ' cohort · ' + esc(m.count) + ' profiles' : esc(m.mode)} · ${esc(m.id.slice(0, 8))}</span>
 <h1>Player feedback</h1></div><div class="row wrap">${s.agents.length ? act('val-open', 'Validate agents', 'lab', 'quiet') : ''}${act('sheet', 'Get offline form', 'download', 'primary')}</div></div>
 <div class="stack">
 <section class="panel stack">
  <div class="steps"><div><span class="kicker">01 / Before play</span><h3>Ask for a goal</h3><p>Give each volunteer the offline form before play. Keep the bot profiles hidden. People can decline or discard.</p></div>
  <div><span class="kicker">02 / After play</span><h3>Record a choice</h3><p>Collect voluntary JSON responses. The form separates enjoyment, frustration, a free retry and future intent.</p></div>
  <div><span class="kicker">03 / After 7 days</span><h3>Check for a return</h3><p>Players can open their initial JSON in the same form and save a linked follow-up. Import both here in either order.</p></div></div>
  <div class="row wrap controls">${act('import-feedback', 'Load responses', 'plus', 'quiet')}<input type="file" id="answers" hidden multiple accept=".json">
  ${act('save-feedback', 'Save collection', 'download', 'quiet', rows.length ? '' : 'disabled')}${act('discard-feedback', 'Clear tab', 'trash', 'textbtn', rows.length ? '' : 'disabled')}</div>
  <p class="small">Responses stay in memory in this tab. Reloading clears them. Save an offline collection to resume later. Keep responses private and use only with informed volunteers. Clearing the tab leaves downloaded files alone.</p>
  ${
    rows.length
      ? `<details><summary>Remove a response by random code</summary><div class="row wrap"><select id="withdraw" aria-label="Response token">${options(
          rows.map((r) => [r.token, r.token]),
          rows[0].token
        )}</select>${act('withdraw', 'Remove', 'trash', 'quiet')}</div></details>`
      : ''
  }
 </section><h2>Voluntary responses</h2><div class="playerFilters">
 <label>Experience<select id="experienceFilter">${options([['all', 'All experience levels'], ...Object.entries(level)], 'all')}</select></label>
 <label>Starting goal<select id="responseGoal">${options([['all', 'All goals'], ...Object.entries(goals)], 'all')}</select></label>
 <label>Interest before play<select id="responseInterest">${options([['all', 'Any interests'], ...Object.entries(interests)], 'all')}</select></label>
 <label>How much it mattered<select id="responseStrength" disabled>${options(
   Object.entries(importance).filter(([k]) => k !== 'skip'),
   'high'
 )}</select></label>
 </div><p class="small" id="included" role="status"></p>
 <div id="feedbackBody" class="stack"></div></div>`;
  $('#answers').onchange = async (e) => {
    const files = Array.from(e.target.files);
    try {
      if (!files.length) return;
      if (files.length > 500 || files.reduce((n, f) => n + f.size, 0) > 32 * 1024 * 1024)
        throw Error('Import up to 500 files or 32 MB at once.');
      const loaded = await Promise.all(files.map((f) => openFile(f, 32 * 1024 * 1024)));
      const merged = combine(answers.get(m.id) || [], loaded, link);
      answers.set(m.id, merged);
      if (s.page === 'feedback' && subject(s)?.id === m.id) feedback(s);
      notify('Loaded ' + merged.length + ' distinct response tokens in this tab.');
    } catch (e) {
      notify(e.message, true);
    } finally {
      e.target.value = '';
    }
  };
  function filterReports() {
    const interest = $('#responseInterest').value;
    $('#responseStrength').disabled = interest === 'all';
    const subset = segment(rows, {
      goal: $('#responseGoal').value,
      experience: $('#experienceFilter').value,
      interest,
      strength: $('#responseStrength').value,
    });
    $('#included').textContent =
      `Showing ${subset.length} of ${rows.length} responses. Selecting an interest excludes unanswered items and older forms without interest questions. Bot forecasts stay fixed.`;
    showResults(s, subset);
  }
  for (const key of ['experienceFilter', 'responseGoal', 'responseInterest', 'responseStrength'])
    $('#' + key).onchange = filterReports;
  filterReports();
}
export function playerAction(s, cmd) {
  const m = subject(s);
  if (!m) return;
  if (cmd === 'sheet')
    saveBlob(
      'gauntlet-check-in-' + m.id.slice(0, 8) + '.html',
      sheet(linkStudy(m)),
      'text/html;charset=utf-8'
    );
  if (cmd === 'import-feedback') $('#answers').click();
  if (cmd === 'save-feedback')
    saveBlob(
      'gauntlet-responses-' + m.id + '.json',
      JSON.stringify({ schema: GROUP, responses: answers.get(m.id) })
    );
  if (
    cmd === 'discard-feedback' &&
    confirm('Clear this study from this tab? Unsaved responses will be lost.')
  ) {
    answers.delete(m.id);
    feedback(s);
  }
  if (cmd === 'withdraw') {
    answers.set(
      m.id,
      answers.get(m.id).filter((r) => r.token !== $('#withdraw').value)
    );
    feedback(s);
  }
}
