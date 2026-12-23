import { api } from '../ui.mjs';
import { pairedView } from './paired-view.mjs';
import {
  $,
  act,
  esc,
  tag,
  options,
  modal,
  saveBlob,
  csv,
  num,
  fmtDate,
  note,
  seconds,
  notify,
} from './kit.mjs';
import { cueLabel } from './agents.mjs';
import { goals } from '../engine/strategy.mjs';
import { labels } from '../engine/population.mjs';
import { strategyName, countPlans, matchStrategies, visitType } from '../engine/strategy-match.mjs';
import { canRepeat } from '../engine/matched.mjs';
const goalLabel = (v) => labels[goals.indexOf(v)] || v;
const memoryState = {
  pending: 'Visit in progress',
  saved: 'Visit saved',
  unchanged: 'Visit not saved',
  conflict: 'Save failed · check bank or permissions',
  off: 'Memory off',
  read: 'Read only',
  replay: 'Recorded decisions',
  unverified: 'Save unverified',
};
function cue(spec, choice) {
  return spec.protocol === 'weights' ? 'Policy weights' : cueLabel(choice.cue);
}
export function planMarker(l) {
  const d = l.mind.strategy?.decision;
  if (!d) return null;
  return d.error
    ? ['Native fallback', d.error]
    : [
        'Planner · ' + goalLabel(d.goal),
        l.mind.strategy.native === d.goal
          ? 'Same goal as native'
          : 'Native goal was ' + goalLabel(l.mind.strategy.native),
      ];
}
export function planTile(s, l, seq) {
  const spec = s.manifest.strategy;
  if (!spec) return '';
  const row = seq.findLast((x) => x.mind.strategy?.decision);
  const prior = spec.prior[l.id],
    decision = row?.mind.strategy.decision;
  const active = l.mind.strategy?.until;
  const message = decision?.error
    ? 'Using native goals · ' + decision.error
    : decision
      ? (active ? 'Active' : 'Last') + ' · ' + goalLabel(decision.goal) + ' · ' + cue(spec, decision)
      : prior
        ? 'Last visit · ' + goalLabel(prior.favorite)
        : spec.checks
          ? 'Awaiting first choice'
          : 'No planner calls';
  return `<button class="plan-tile" data-cmd="plan-view:${l.id}:${row?.step ?? 0}"><span><b>${esc(spec.label)}</b> · ${prior ? prior.visits + ' prior visit' + (prior.visits === 1 ? '' : 's') : 'Fresh'}<small>${esc(message)}</small></span><span>↗</span></button>`;
}
export function planWarning(s) {
  const p = s.planning;
  if (!p) return '';
  if (p.memory === 'conflict')
    return 'The memory bank could not be updated. The recording is still available.';
  if (p.failed || p.skipped)
    return 'Model requests stopped. Native control continues. This test cannot update memory or serve as a matched result.';
  return '';
}
export function statusLine(s) {
  const p = s.planning;
  const spec = s.manifest?.strategy;
  if (!spec) return '';
  if (p?.busy != null && s.pos === null)
    return spec.label + ' · choosing for ' + s.manifest.personas.lanes[p.busy].name + ' · clock held';
  return (
    spec.label +
    (spec.board === null ? '' : ' · board ' + spec.board) +
    ' · ' +
    (memoryState[p?.memory] || visitType(spec))
  );
}
function starting(spec, lane) {
  const r = spec?.prior[lane];
  if (!r) return '<p>This player started without a prior visit.</p>';
  return `<p>${r.visits} prior visit${r.visits === 1 ? '' : 's'} · previous skill ${r.skill} · ${r.seen.length} known discoveries · most used goal ${esc(goalLabel(r.favorite))} · first retry outcome ${esc(r.first)}.</p>
 <p>At the beginning of a visit, the player retains 70% of skill change and 55% of preference shifts. Practice evidence fades. A familiar discovery does not count as new.</p>`;
}
function viewPlan(s, lane, step) {
  const spec = s.manifest?.strategy;
  if (!spec) return;
  const l = s.history[step]?.lanes[lane];
  if (!l) return;
  const m = l.mind,
    decision = m.strategy.decision,
    p = m.strategy.context;
  modal(
    l.name + ' · ' + spec.label,
    `<div class="stack">
 <p class="path">${esc(spec.model || spec.protocol)} · ${esc(spec.remote ? 'Online' : 'Local')} · ${esc(spec.bank)} · ${esc(visitType(spec))} group</p>
 ${starting(spec, lane)}
 ${
   decision
     ? decision.error
       ? note('This check failed or was skipped (' + decision.error + '). No further requests were made.')
       : `<h3>${esc(goalLabel(decision.goal))} · ${esc(cue(spec, decision))}</h3>
 <p>At ${seconds(l.ms)} the native controller favored <b>${esc(goalLabel(m.strategy.native))}</b>. ${m.tactic === m.strategy.native ? 'Both agreed on the focus.' : 'The planner selected a different focus.'} The pilot still decides each movement. The recorded cue is a label, not a verified cause.</p>
 <p class="small">Step ${step} · ${decision.ms} ms to choose · ${decision.usage?.input ?? '—'} input tokens / ${decision.usage?.output ?? '—'} output tokens</p>
 <div class="table-scroll"><table><thead><tr><th>Goal</th><th>Priority</th><th>Favorable</th><th>Difficult</th></tr></thead><tbody>
 ${goals.map((k) => `<tr><td>${esc(goalLabel(k))}</td><td>${num(p.priorities[k], 1)}</td><td>${num(p.evidence[k][0])}</td><td>${num(p.evidence[k][1])}</td></tr>`).join('')}</tbody></table></div>
 <details><summary>Player summary at this check</summary><pre class="path">${esc(JSON.stringify(p, null, 2))}</pre></details>
 ${act('jump:' + lane + ':' + step, 'Replay from this choice', 'eye', 'primary fit')}`
     : ''
 }</div>`
  );
}
function localReport(s) {
  return {
    manifest: s.manifest,
    status: s.phase === 'recorded' ? s.status : s.phase,
    steps: s.history.length - 1,
    history: s.history,
  };
}
export function agentResults(s) {
  const r = localReport(s),
    m = r.manifest,
    spec = m.strategy;
  if (!m.personas.config.adapt || m.replayOf) return '';
  const c = countPlans(r),
    warn = planWarning(s),
    fresh = spec?.prior.filter(Boolean).length || 0;
  const checks = spec
    ? r.history.flatMap((f) => f.lanes.filter((l) => !l.heldFrame && l.mind.strategy?.decision))
    : [];
  const canMatch =
    !s.meta.archive &&
    r.status === 'complete' &&
    !c.missed &&
    (!spec?.checks || r.history.at(-1).lanes.every((l) => l.mind.strategy?.calls > 0));
  const buttons = canMatch
    ? `<div class="row wrap">${act('plan-list', 'Compare strategies', 'lab', 'quiet')}${spec && (spec.id !== 'native' || fresh) && canRepeat(m, s.meta) && !s.blocked && !s.processing ? act('plan-native', 'Run native baseline', 'play', 'quiet') : ''}${spec && s.agents.some((p) => p.id === spec.id) && canRepeat(m, s.meta) ? act('plan-setup', 'Use these players', 'target', 'textbtn') : ''}</div>`
    : '';
  if (!spec && !buttons) return '';
  return `<section class="panel stack" id="strategyResults">
 <div class="row wrap"><div><span class="kicker">Strategy & visits</span><h2>${esc(strategyName(m))}</h2></div>${spec ? tag(memoryState[s.planning?.memory] || 'Visit status unknown', warn ? 'red' : 'aqua') : ''}</div>
 ${
   spec
     ? `<p class="path">${esc(spec.model || spec.protocol)} · ${esc(spec.bank)} · board seed ${spec.board ?? m.seed} · ${fresh} of ${m.count} with prior practice</p>
 ${warn ? note(warn) : ''}
 ${
   spec.checks
     ? `<div class="plan-metrics">
 <div><b>${c.accepted} / ${c.scheduled}</b>choices used</div><div><b>${c.changed}</b>different from native</div><div><b>${num(c.ms / 1000, 2)} s</b>total decision time</div>
 </div><p class="small">Each choice sets a goal for up to 10 seconds. A different goal can produce the same inputs. Changing the planner can also change the game events the player experiences.</p>`
     : ''
 }
 <details><summary>Prior visits by player</summary><div class="table-scroll"><table><thead><tr><th>Player</th><th>Prior visits</th><th>Starting skill</th><th>Known</th><th>Previous focus</th><th>Previous retry</th></tr></thead>
 <tbody>${m.personas.lanes
   .map((p, i) => {
     const v = spec.prior[i];
     return `<tr><td>${act('plan-view:' + i + ':0', p.name + ' · ' + (i + 1), '', 'textbtn')}</td><td>${v?.visits || 0}</td><td>${r.history[0].lanes[i].mind.skill}</td><td>${v?.seen.length ?? 0}</td><td>${esc(v?.favorite || '—')}</td><td>${esc(v?.first || '—')}</td></tr>`;
   })
   .join('')}</tbody></table></div></details>
 ${
   checks.length
     ? `<details id="planLog"><summary>Inspect ${checks.length} strategy checks</summary>
 <div class="table-scroll"><table><thead><tr><th>Player</th><th>Time</th><th>Native</th><th>Planner</th><th>Cue</th><th>Latency</th><th>Inspect</th></tr></thead>
 <tbody>${checks
   .map((l) => {
     const d = l.mind.strategy.decision;
     return `<tr><td>${esc(l.name)} · ${l.id + 1}</td><td>${seconds(l.ms)}</td><td>${esc(goalLabel(l.mind.strategy.native))}</td><td>${esc(d.error || goalLabel(d.goal))}</td><td>${esc(d.error ? '—' : cue(spec, d))}</td><td>${num(d.ms)} ms</td><td>${act('plan-view:' + l.id + ':' + l.step, 'Inspect', 'eye', 'textbtn')}</td></tr>`;
   })
   .join('')}</tbody></table></div></details>`
     : ''
 }`
     : ''
 }
 ${buttons}<div id="strategyComparison" class="stack" hidden></div></section>`;
}
export function strategyChoices(m, list) {
  return list.filter(
    (r) =>
      r.id !== m.id &&
      r.status === 'complete' &&
      r.adapt &&
      r.policy === m.policyHash &&
      r.seed === m.seed &&
      r.count === m.count &&
      (r.board ?? r.seed) === (m.strategy?.board ?? m.seed) &&
      !r.replayOf
  );
}
function printPair(p) {
  const { rows, paired, excluded, changed, measures, left, right } = p;
  return `<h3>${esc(left.label)} vs. ${esc(right.label)}</h3>
 <p>${changed} of ${rows.length} players changed a game input. Comparing the first attempt through its ending or the last observed moment. Only shared active steps count toward input differences.</p>
 <div class="table-scroll"><table><thead><tr><th>Mean</th><th>This run</th><th>Other run</th><th>Higher / same / lower here</th></tr></thead>
 <tbody>${measures.map((v) => `<tr><td>${esc(v.key)}</td><td>${num(v.left, 2)}</td><td>${num(v.right, 2)}</td><td>${v.higher} / ${v.tied} / ${v.lower}</td></tr>`).join('')}</tbody></table></div>
 <p>${paired} paired retry choices, ${excluded} unresolved on at least one side. ${p.bothRetry} restarted both times and ${p.bothStop} stopped both times. ${p.leftOnly} restarted only here and ${p.rightOnly} only in the other run.</p>
 <div class="table-scroll"><table><thead><tr><th>Player</th><th>This run</th><th>Other run</th><th>Different inputs</th><th>See both runs</th></tr></thead>
 <tbody>${rows.map((r, i) => `<tr><td>${esc(r.name)} · ${r.number}</td><td>${esc(r.left)}</td><td>${esc(r.right)}</td><td>${r.changed} / ${r.shared}</td><td>${act('plan-duel:' + i, r.first ? 'Step ' + r.first : 'See both', 'eye', 'textbtn')}</td></tr>`).join('')}</tbody></table></div>
 <p class="small">Matched on game, pilot, browser, starting roster, board seeds and time budget. Planner and previous visits may both differ. Inspect what changed before drawing conclusions.</p>
 <div class="row wrap">${act('recording:' + right.id, 'Open other run', 'archive', 'quiet')}${act('plan-csv', 'Download comparison', 'download', 'quiet')}</div>`;
}
export async function comparisonAction(s, cmd, id, step, control, go) {
  if (cmd === 'plan-view') return viewPlan(s, id, step);
  if (s.page !== 'results' || !s.manifest) return;
  const m = s.manifest;
  if (cmd === 'plan-duel' && s.compared?.rows[id])
    return pairedView(s.compared, id, m.stepMs, Number.isSafeInteger(step) ? step : undefined);
  if (cmd === 'plan-list') {
    const spot = $('#strategyComparison');
    if (!spot) return;
    spot.hidden = false;
    spot.textContent = 'Looking for matching local recordings…';
    const list = strategyChoices(m, await api('live/history'));
    spot.innerHTML = list.length
      ? `<div class="agent-line"><label>Candidate recording<select id="otherStrategy">${options(
          list.map((q) => [q.id, q.mode + ' · ' + fmtDate(q.created) + ' · ' + q.id.slice(0, 8)]),
          list[0].id
        )}</select></label>
    ${act('plan-match', 'Compare', 'lab', 'primary')}</div><div class="stack" id="agentPair"></div>`
      : `<p>No other completed adaptive recording with this board seed yet. Start a new test with the same audience, board and time budget.</p>`;
  } else if (cmd === 'plan-match') {
    const dest = $('#agentPair'),
      other = $('#otherStrategy').value;
    if (!dest || !other) return;
    s.compared = null;
    dest.textContent = 'Checking roster, board and time limits…';
    try {
      const source = await api('live/report?recording=' + encodeURIComponent(other));
      if (!dest.isConnected || m.id !== s.manifest?.id || $('#otherStrategy').value !== other) return;
      const pair = matchStrategies(localReport(s), source);
      s.compared = pair;
      dest.innerHTML = printPair(pair);
    } catch (e) {
      dest.textContent = e.message;
    }
  } else if (cmd === 'plan-csv' && s.compared) {
    const { left, right, rows } = s.compared;
    const data = rows.map((r, i) => ({
      ...r,
      here: left.id,
      other: right.id,
      hereVisits: left.rows[i].visits,
      otherVisits: right.rows[i].visits,
      ...Object.fromEntries(
        s.compared.measures.flatMap(({ key }) => [
          ['here_' + key, left.rows[i].metrics[key]],
          ['other_' + key, right.rows[i].metrics[key]],
        ])
      ),
    }));
    return saveBlob('gauntlet-strategies.csv', csv(data), 'text/csv');
  } else if (cmd === 'plan-native' && m.strategy && canRepeat(m, s.meta)) {
    return control(
      'start',
      structuredClone(m.personas.config),
      0,
      m.strategy.board === null ? null : { id: 'native', board: m.strategy.board, memory: 'off' }
    );
  } else if (cmd === 'plan-setup' && m.strategy && canRepeat(m, s.meta)) {
    const { id, model, checks, bank, board, memory } = m.strategy;
    const p = s.agents.find((v) => v.id === id);
    if (!p) return;
    s.mix = structuredClone(m.personas.config);
    s.plan = {
      id,
      model: p.model ? '' : model,
      checks: checks || 4,
      bank,
      board,
      memory: memory === 'off' ? 'off' : 'read',
    };
    go('agents');
    notify('Setup copied. Check the current model and stored visits before starting.');
  }
}
