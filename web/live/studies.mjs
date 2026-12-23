import { api } from '../ui.mjs';
import {
  $,
  act,
  esc,
  fmtDate,
  num,
  heading,
  options,
  modal,
  close,
  notify,
  saveBlob,
  csv,
  tag,
  note,
  sign,
} from './kit.mjs';
import { tiers, validateMix } from '../engine/population.mjs';
import { byVisit, contrast, visitMetrics } from '../engine/visit-comparison.mjs';

const query = (action, rest = {}) => api('agents', { action: 'study-' + action, ...rest });
const stateName = {
  running: 'Running',
  stopping: 'Stopping',
  complete: 'Complete',
  stopped: 'Stopped',
  error: 'Interrupted',
};
const visitName = { practice: 'Practice', returning: 'Returning', fresh: 'Fresh' };
const pick = (id, title, pairs, current) =>
  `<label>${esc(title)}<select id="${id}">${options(pairs, current)}</select></label>`;
const sumTile = (value, label, caption) =>
  `<div class="measure"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(caption)}</small></div>`;
const nameOf = (study, key) => {
  const [i, suffix] = key.split('-');
  return study.planners[i].label + ' · ' + visitName[suffix];
};
const label = (x) => ({ stopped: 'Stop', restarted: 'Retry', pending: 'Pending', unreached: 'Open' })[x];
const measure = (r) => (r === null ? '—' : num(r, 2));
const all = (title, values) => [['', title], ...Array.from(new Set(values)).map((v) => [v, v])];
export function studyPage(s) {
  const desk = $('#desk');
  desk.className = 'sheet';
  desk.innerHTML = `<div class="sheet-head">
  <div><span class="kicker">${esc(s.meta.title)} &nbsp; / &nbsp; Matched sessions</span><h1>Agent studies</h1></div>
  <div class="row wrap">${act('agents', 'Agents & memory', 'target', 'quiet')}${act('study-prepare', 'New comparison', 'plus', 'primary')}</div></div>
 <div class="stack">
 <section id="visitProgress" class="panel stack" aria-live="polite" hidden></section>
 <section class="panel stack" id="visitSelector">Looking for completed local studies…</section>
 <div class="stack" id="studyBody"></div></div>`;
  const current = $('#visitSelector');
  Promise.all([query('list'), query('status')])
    .then(async ([list, status]) => {
      if (!current.isConnected) return;
      if (list.length) {
        const target = list.find((x) => x.id === s.visitId) || list[0];
        current.innerHTML = `<div class="agent-line">
    ${pick(
      'studyIndex',
      'Completed comparison',
      list.map((x) => [
        x.id,
        x.name +
          ' · ' +
          x.profiles +
          ' players · ' +
          x.models.length +
          ' controllers · ' +
          fmtDate(x.completed) +
          ' · ' +
          x.id.slice(0, 8),
      ]),
      target.id
    )}
    ${act('study-use', 'Use audience', 'study', 'quiet')}</div>
    <p class="small">Each player practices on one board, then plays a new board twice. Fresh starts ignore the practice visit. Returning starts recall it. The new board is identical within each comparison.</p>`;
        $('#studyIndex').onchange = () => {
          s.visitPair = null;
          loadStudy(s, $('#studyIndex').value);
        };
        if (s.visitId && s.visitId !== target.id)
          notify('Requested study is unavailable. Showing the latest one.', true);
        loadStudy(s, target.id);
      } else {
        current.innerHTML = `<h2>What changes on the next visit?</h2>
   <p>Compare Native and Scout for the audience you created. To include another local model, choose it under Agents first. Local studies save decisions and measurements without screenshots. They use an isolated memory bank.</p>
   <p class="small">No completed studies for this game and pilot yet.</p>`;
      }
      watch(s, current, status);
    })
    .catch((e) => {
      if (current.isConnected) current.textContent = e.message;
    });
}
async function watch(s, current, status) {
  if (!current.isConnected) return;
  const el = $('#visitProgress');
  if (status.phase === 'idle') return;
  const active = ['running', 'stopping'].includes(status.phase);
  if (active) {
    s.awaitVisit = true;
    el.hidden = false;
    el.innerHTML = `<div class="row wrap"><div><span class="kicker">${stateName[status.phase]} locally</span>
  <h3>${num(status.done)} / ${num(status.total)} sessions complete</h3></div>${status.phase === 'running' ? act('study-stop', 'Stop comparison', 'stop', 'quiet') : ''}</div>
  <progress max="${status.total}" value="${status.done}"></progress><p class="small">Each group runs in isolated games. No new memory is written for an interrupted group visit. The study continues if you leave this tab.</p>`;
    setTimeout(async () => {
      if (!current.isConnected) return;
      try {
        await watch(s, current, await query('status'));
      } catch (e) {
        if (current.isConnected) el.textContent = e.message;
      }
    }, 1300);
  } else if (status.phase === 'complete' && s.awaitVisit) {
    s.visitId = status.id;
    s.visitPair = null;
    s.awaitVisit = false;
    studyPage(s);
  } else if (['stopped', 'error'].includes(status.phase)) {
    s.awaitVisit = false;
    el.hidden = false;
    el.innerHTML = note(
      'Most recent study ' +
        stateName[status.phase].toLowerCase() +
        ' after ' +
        status.done +
        ' of ' +
        status.total +
        ' sessions. ' +
        (status.phase === 'error' ? status.problem : 'No partial result is listed.')
    );
  }
}
async function loadStudy(s, id) {
  const holder = $('#studyBody');
  s.visitId = id;
  s.visitData = null;
  holder.textContent = 'Checking the saved assignments…';
  try {
    const study = await query('read', { id });
    if (!holder.isConnected || s.visitId !== id) return;
    s.visitData = study;
    const measures = visitMetrics(study);
    if (!measures.length) throw Error('No numeric metric is available for every simulation.');
    const initial = study.comparisons.findIndex(
      (c) =>
        c.a === study.planners.length - 1 + '-returning' && c.b === study.planners.length - 1 + '-fresh'
    );
    const selected =
      Number.isInteger(s.visitPair) && study.comparisons[s.visitPair] ? s.visitPair : Math.max(0, initial);
    const ids = study.comparisons.map(({ a, b }, i) => [i, nameOf(study, a) + '  /  ' + nameOf(study, b)]);
    holder.innerHTML = `<section class="panel stack">
   <div class="row wrap"><div><span class="kicker">${study.profiles * study.planners.length * 3} simulated sessions</span><h2>What carried over?</h2></div>${tag(study.record ? 'Replay available' : 'Measurements only', 'aqua')}</div>
   <div class="study-options">
   ${pick(
     'visitMetric',
     'Game measurement',
     measures.map((k) => [k, heading(k)]),
     measures[0]
   )}
   ${pick('visitTier', 'Starting skill', all('All skill levels', tiers), '')}
   ${pick('visitPersona', 'Persona', all('All personas', study.visits['0-fresh'].map((p) => p.persona).sort()), '')}</div>
   <div id="visitTotals" class="stack"></div>
   <p class="small">First ending or last observed moment if the time limit was reached. Open attempts and unconfirmed starts have no retry decision. Model checks span the entire visit.</p>
   <details><summary>Study setup and model IDs</summary><div class="stack tight inset">
    <p>Roster seed ${study.config.seed} · comparison board seed ${study.board} · ${study.config.maps === 'varied' ? 'varied boards' : 'shared board'} · ${study.checks} possible checks per assisted visit · bank ${esc(study.bank)}</p>
    <p>${study.planners.map((p) => esc(p.label) + (p.model ? ' · ' + esc(p.model) : '')).join('<br>')}</p><code class="path">${esc(study.id)}</code>
   </div></details>
   </section>
   <section class="panel stack" id="visitDetails">
   <div class="row wrap"><h2>Compare the same players</h2>${act('study-csv', 'Comparison CSV', 'download', 'quiet')}</div>
   ${pick('visitContrast', 'A / B', ids, selected)}
   <div class="stack" id="visitAnalysis"></div></section>`;
    for (const k of ['visitMetric', 'visitContrast', 'visitTier', 'visitPersona'])
      $('#' + k).onchange = () => {
        s.visitPage = 0;
        paint(s);
      };
    s.visitPage = 0;
    paint(s);
  } catch (e) {
    if (holder.isConnected && s.visitId === id) holder.textContent = e.message;
  }
}
function paint(s) {
  const study = s.visitData,
    metric = $('#visitMetric').value,
    skill = $('#visitTier').value,
    persona = $('#visitPersona').value;
  const keep = (r) => (!skill || r.tier === skill) && (!persona || r.persona === persona);
  const overview = byVisit(study, metric, keep);
  const visible = overview.filter((x) => x.visit !== 'practice');
  const range = Math.max(0.0001, ...visible.map((x) => Math.abs(x.metric || 0)));
  const totals = $('#visitTotals');
  const read = (entry) => `<tr>
  <td>${esc(entry.planner)}</td><td>${visitName[entry.visit]}</td>
  <td><div class="visit-bar"><i style="width:${((100 * Math.abs(entry.metric || 0)) / range).toFixed(2)}%"></i><b>${measure(entry.metric)}</b></div></td>
  <td>${entry.restarted} / ${entry.eligible}</td><td>${entry.count - entry.eligible}</td><td>${measure(entry.skill)}</td>
  <td>${entry.checks ? entry.different + ' / ' + entry.checks : '—'}</td><td>${entry.delay ? num(entry.delay / 1000, 1) + ' s' : '—'}</td></tr>`;
  const table = (data) =>
    `<div class="table-scroll"><table><thead><tr><th>Planner</th><th>Visit</th><th>Mean ${esc(metric)}</th><th>Retries</th><th>Open</th><th>Start skill</th><th>Goal overrides</th><th>Planner time</th></tr></thead><tbody>${data.map(read).join('')}</tbody></table></div>`;
  totals.innerHTML =
    table(visible) +
    `<details><summary>Practice board</summary>${table(overview.filter((x) => x.visit === 'practice'))}</details>`;
  s.visitPair = Number($('#visitContrast').value);
  const c = study.comparisons[s.visitPair],
    out = contrast(study, c, metric, keep);
  s.visitRows = out.rows.map((r) => ({
    study: study.id,
    conditionA: nameOf(study, c.a),
    conditionB: nameOf(study, c.b),
    metric,
    ...r,
  }));
  const slot = $('#visitAnalysis');
  if (!out.count) {
    slot.innerHTML = note('No players match these filters.');
    return;
  }
  const from = s.visitPage * 32;
  slot.innerHTML = `<div class="statline">
 ${sumTile(out.different + ' / ' + out.count, 'Changed inputs', 'At least one different move')}
 ${sumTile(sign(out.mean), 'Mean difference', 'A minus B · ' + metric)}
 ${sumTile(out.higher + ' / ' + out.same + ' / ' + out.lower, 'Higher / same / lower', 'By player in A')}
 ${sumTile(out.paired + ' / ' + out.count, 'Paired retry choices', out.count - out.paired + ' without two resolved choices')}</div>
 <p>${out.both} restarted in both runs and ${out.neither} stopped in both. ${out.onlyA} restarted only in A and ${out.onlyB} only in B.</p>
 <div class="table-scroll"><table><thead><tr><th>Player</th><th>Starting skill</th><th>${esc(metric)} A</th><th>${esc(metric)} B</th><th>Difference</th><th>Retry A / B</th><th>Inputs changed</th><th>First change</th></tr></thead>
 <tbody>${out.rows
   .slice(from, from + 32)
   .map(
     (r) => `<tr><td>${r.number} · ${esc(r.name)}</td><td>${esc(r.tier)}</td>
 <td>${num(r.valueA, 2)}</td><td>${num(r.valueB, 2)}</td><td>${sign(r.delta)}</td><td>${label(r.firstA)} / ${label(r.firstB)}</td>
 <td>${r.changed} / ${r.shared}</td><td>${r.left ? `<a href="/live.html?recording=${esc(r.left)}&amp;view=results&amp;compare=${esc(r.right)}&amp;screen=${r.seat + 1}" target="_blank" rel="noopener">${r.first ? 'Step ' + r.first : 'Replay'} ↗</a>` : (r.first ?? '—')}</td></tr>`
   )
   .join('')}</tbody></table></div>
 ${out.count > 32 ? `<div class="row">${act('study-prev', 'Previous', 'back', 'quiet', from ? '' : 'disabled')}${from + 1}–${Math.min(out.count, from + 32)} of ${out.count}${act('study-next', 'Next', 'right', 'quiet', from + 32 >= out.count ? 'disabled' : '')}</div>` : ''}
 <p class="small">Inputs compare only shared first-attempt steps. Remembered practice can change starting skill, preference weights and which events feel new to the model. Results describe simulated choices. Human enjoyment and voluntary return require separate evidence.</p>`;
}
export async function handleStudy(s, cmd, go) {
  if (cmd === 'study-open') return go('studies');
  if (cmd === 'study-use' && s.visitData) {
    s.mix = validateMix(s.visitData.config, s.meta.personas.limit);
    return go('mixer');
  }
  if (cmd === 'study-prev' || cmd === 'study-next') {
    s.visitPage += cmd === 'study-next' ? 1 : -1;
    paint(s);
    return;
  }
  if (cmd === 'study-csv' && s.visitRows?.length)
    return saveBlob('gauntlet-visits-' + s.visitId + '.csv', csv(s.visitRows), 'text/csv');
  if (cmd === 'study-stop') {
    await query('stop');
    return;
  }
  if (cmd === 'study-prepare') {
    const mix = validateMix(s.mix, s.meta.personas.limit);
    const planner = s.agents.find((p) => p.id === s.plan.id);
    if (!mix.adapt) throw Error('Select Adaptive under Audience before comparing strategies.');
    if (s.blocked || s.processing) throw Error('Finish current play first.');
    if (planner.remote) throw Error('Select a local agent. Visit studies never call an online provider.');
    if (!planner.ready || (planner.needsModel && !s.plan.model))
      throw Error('Choose a configured local model under Agents.');
    const extra = !['native', 'scout'].includes(planner.id);
    const players = mix.pool || mix.count,
      total = players * (extra ? 9 : 6);
    const checks = s.plan.checks;
    const board = s.plan.board ?? (mix.seed + 1) % 2147483648;
    s.draftStudy = { mix, total, checks, id: planner.id, model: planner.model || s.plan.model };
    modal(
      'Compare across visits',
      `<div class="stack">
    <h3>${esc(mix.name)} · ${players} simulated players</h3>
    <p>Native, Scout${extra ? ' and ' + esc(planner.label) : ''} each get one practice visit per player, followed by a fresh and returning visit on a new board. This uses <b>${num(total)} local sessions</b> across your entire audience.</p>
    <label>Comparison board seed<input id="visitBoard" type="number" min="0" max="2147483647" value="${esc(board)}"></label>
    <p class="small">Keep this different from roster seed ${mix.seed}. The practice board uses the roster seed. ${extra ? 'The selected local model may receive up to ' + num(players * 3 * checks) + ' requests. Check that your server runs offline.' : ''}</p>
    ${note('Each study uses its own memory bank. Your other players stay unchanged. This saves measurements and decisions locally without screenshots. A large comparison can take hours.')}
    <div class="row">${act('close', 'Cancel', '', 'quiet')}${act('study-start', 'Start local study', 'play', 'primary')}</div></div>`
    );
  }
  if (cmd === 'study-start' && s.draftStudy && $('#visitBoard')) {
    const board = $('#visitBoard').valueAsNumber;
    if (!Number.isSafeInteger(board) || board < 0 || board > 2147483647 || board === s.draftStudy.mix.seed)
      throw Error('Choose a new board seed from 0 to 2147483647.');
    const draft = s.draftStudy;
    s.draftStudy = null;
    close();
    await query('start', { ...draft, board });
    s.awaitVisit = true;
    go('studies');
  }
}
