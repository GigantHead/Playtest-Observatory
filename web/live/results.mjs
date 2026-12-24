import {
  $,
  $$,
  esc,
  num,
  act,
  icon,
  picture,
  tag,
  pc,
  heading,
  fmtDate,
  saveBlob,
  avg,
  seconds,
  sign,
  modal,
  options,
  note,
  csv,
} from './kit.mjs';
import { axes, labels } from '../engine/population.mjs';
import { outcomes } from '../engine/motivation.mjs';
import { twin, matchReports, canRepeat } from '../engine/matched.mjs';
import { marker } from './room.mjs';
import { api } from '../ui.mjs';
import { agentResults } from './strategy-panel.mjs';
import { liveBrief } from '../engine/brief.mjs';
import { briefMarkup, wireBrief } from './brief-view.mjs';
import { retryCheck } from './retry-check.mjs';
const choiceNames = {
  unreached: 'No ending',
  stopped: 'Stopped',
  restarted: 'Restarted',
  pending: 'Pending',
};
const tint = (k) => (k === 'stopped' ? 'red' : k === 'restarted' ? 'aqua' : '');
const mean = (rows, k) => avg(rows.map((r) => r.metrics[k]).filter(Number.isFinite));
function report(s) {
  return {
    manifest: s.manifest,
    status: s.phase === 'recorded' ? s.status : s.phase,
    steps: s.history.length - 1,
    history: s.history,
    ...(s.planning ? { planning: s.planning } : {}),
  };
}
function measureTable(rows) {
  const keys = [...new Set(rows.flatMap((x) => Object.keys(x.metrics)))];
  return `<div class="table-scroll"><table><thead><tr><th>Player</th>${keys.map((k) => `<th>${esc(heading(k))}</th>`).join('')}</tr></thead>
 <tbody>${rows.map((l) => `<tr><td>${esc(l.name)} · ${l.id + 1}</td>${keys.map((k) => `<td>${num(l.metrics[k])}</td>`).join('')}</tr>`).join('')}
 <tr><th>Group mean</th>${keys.map((k) => `<th>${num(mean(rows, k), 2)}</th>`).join('')}</tr></tbody></table></div>`;
}
function summaryTile(v, title, about) {
  return `<div class="measure"><span>${esc(title)}</span><strong>${esc(v)}</strong><small>${esc(about)}</small></div>`;
}
function practiceRows(s) {
  const last = s.history.at(-1).lanes,
    techniques = last[0].mind.practice?.rows;
  if (!techniques) return '';
  return `<section class="panel stack"><h2>How did practice change the plan?</h2>
  <div class="table-scroll"><table><thead><tr><th>Player</th>${techniques.map((t) => `<th>${esc(t.name)}</th>`).join('')}<th>New recommendation</th><th>Priorities alone</th><th>First change</th></tr></thead>
  <tbody>${last
    .map((l) => {
      const p = l.mind.practice;
      const first = s.history.find((frame) => {
        const a = frame.lanes[l.id].mind.practice;
        return a.next !== a.prior;
      });
      return `<tr><td>${esc(l.name)} · ${l.id + 1}</td>${p.rows.map((t) => `<td>${t.success} / ${t.trials}</td>`).join('')}
    <td>${esc(p.rows[p.next].name)}</td><td>${esc(p.rows[p.prior].name)}</td>
    <td>${first ? act('jump:' + l.id + ':' + first.index, 'Step ' + first.index, 'eye', 'textbtn') : '—'}</td></tr>`;
    })
    .join(
      ''
    )}</tbody></table></div><p class="small">Successes per resolved attempt. Fresh players try each technique once when possible. Returning players include discounted prior successes and attempts. The first change marks when experience or exploration led to a different recommendation than the same priorities alone. A recommendation may have no opportunity to be used. Unequal opportunities prevent a fair ranking of techniques.</p></section>`;
}
export function resultPage(s) {
  const { manifest: m, history: h } = s;
  if (!m || !h.length) return;
  const a = outcomes(h),
    c = m.personas.config,
    r = a.rows;
  const switches = r.reduce((n, l) => n + l.switches, 0);
  const stage = report(s).status;
  const brief = liveBrief(m, h, a, stage);
  const more = c.offset + c.count < c.pool;
  const t = historyTime(h);
  const compatible = canRepeat(m, s.meta);
  const options =
    m.strategy || !compatible || s.blocked || s.processing || stage !== 'complete'
      ? ''
      : (more ? act('group', 'Next group', 'right', 'quiet') : '') +
        act('opposite', 'Run ' + (c.adapt ? 'fixed' : 'adaptive') + ' match', 'retry', 'primary');
  $('#desk').className = 'sheet';
  $('#desk').innerHTML =
    `<div class="sheet-head"><div><span class="kicker">${esc(m.title)} / ${esc(c.name)} · ${esc(m.mode)}</span><h1>Playtest brief</h1></div>
 <div class="row wrap">${options}</div></div>
 <div class="stack">
 ${['running', 'paused', 'closing', 'loading'].includes(stage) ? note('The test is still active. This view is a snapshot. Open Results again to refresh it.') : ''}
 ${!s.meta.archive && !compatible ? note(m.replayOf ? 'This is an input reproduction. Open the original run for a matched test.' : 'This recording uses a different controller, model or screen limit. You can inspect it and compare existing matches. Reopen the original setup to run another match.') : ''}
 ${briefMarkup(brief, { cards: s.cards, jump: true, remix: !s.meta.archive && s.meta.personas.unsupported.length < s.cards.length })}
 <details class="panel bf-deep" id="resultEvidence"><summary>Inspect evidence, recordings and exports</summary><div class="stack">
 <div class="row wrap"><p class="muted">${esc(stage)} · ${seconds(t)} observed · ${r.length} bots · seed ${c.seed} · simulation</p><div class="row wrap">${act('ledger', 'Decision log', 'log', 'quiet')}${act('csv', 'CSV', 'download', 'quiet')}${act('export', 'JSON', 'download', 'quiet')}</div></div>
 <div class="statline">
 ${summaryTile(a.confirmed + ' / ' + a.eligible, 'Started again', 'At first resolved ending')}
 ${summaryTile(a.stopped, 'Chose to stop', 'At the first ending')}
 ${summaryTile(a.unreached + a.pending, 'No resolved choice', a.unreached + ' without an ending · ' + a.pending + ' pending')}
 ${summaryTile(switches, 'Goal changes', 'Across ' + r.reduce((n, l) => n + l.visits, 0) + ' starts')}
 </div>
 ${note('These are choices made by simulated controllers. A restart requires a new start in the game. An early finish, missing opportunity or unconfirmed input never counts as a refusal.')}
 ${agentResults(s)}
 <section class="panel stack">
 <div class="row wrap"><div><span class="kicker">One row per profile</span><h2>First decision</h2></div>${act('calibrate', 'Plan player feedback', 'study', 'quiet')}</div>
 <div class="table-scroll"><table><thead><tr><th>Player</th><th>First ending</th><th>Choice</th><th>Strongest term</th><th>Skill Δ</th><th>Goals changed</th><th>Starts</th><th>Inspect</th></tr></thead>
 <tbody>${r
   .map((l) => {
     const q = l.decisions[0];
     return `<tr><td><div class="mini">${picture(s.cards[m.personas.lanes[l.id].card - 1], 36)}<span><b>${esc(l.name)} · ${l.id + 1}</b><small>${esc(l.variant)}</small></span></div></td>
    <td>${q ? seconds(q.ms) : '—'}</td>
    <td>${tag(choiceNames[l.first], tint(l.first))}</td><td>${q ? esc(q.reason) + ' · ' + sign(q.margin) : '—'}</td>
    <td>${sign(l.skillGain)}</td><td>${l.switches}</td><td>${l.visits}</td>
    <td>${act('jump:' + l.id + ':' + (q?.at ?? h.at(-1).lanes[l.id].step), 'Watch', 'eye', 'textbtn')}</td></tr>`;
   })
   .join('')}</tbody></table></div>
 <p class="small">The strongest term names the largest contribution in the chosen direction. The signed number is the full margin. Above zero requests a restart. Select Watch, then the margin, to see the calculation.</p>
 </section>
 <section class="panel" id="retryPanel" hidden></section>
 <section class="panel stack" id="compare" ${m.strategy ? 'hidden' : ''}><div><span class="kicker">Same starting conditions</span><h2>Adaptive vs. fixed</h2></div>
 <p>Keep the same game, seed, players, starting priorities and skill. In fixed mode the controller reacts to events but learned skill and updated preferences cannot alter its actions.</p><div id="pairedResults">${!s.meta.archive && !m.replayOf && stage === 'complete' ? act('find-match', 'Compare recordings', 'lab', 'quiet') : 'Complete both runs and open Results from a live server to compare.'}</div></section>
 ${practiceRows(s)}
 <section class="panel stack"><div><span class="kicker">Recorded by the game</span><h2>Measurements</h2></div>
 ${measureTable(r)}
 ${
   a.eligible + a.pending
     ? `<details><summary>At the first ending</summary><p class="small">Only bots that reached an ending. This snapshot protects scores and other game values that can reset on the next start.</p>
 ${measureTable(r.filter((l) => l.decisions.length).map((l) => ({ ...l, metrics: h[l.decisions[0].at].lanes[l.id].metrics })))}</details>`
     : ''
 }
 <p class="small">Last active sample per bot. Current-attempt measures can reset on a new start. Event totals span attempts. Compare attempts of similar length before interpreting totals.</p></section>
 <section class="panel stack"><h2>How did priorities change?</h2>
 <div class="table-scroll"><table><thead><tr><th>Player</th>${labels.map((k) => `<th>${k}</th>`).join('')}<th>Peak friction</th></tr></thead><tbody>${r
   .map(
     (l) => `<tr>
 <td>${esc(l.name)} · ${l.id + 1}</td>${axes.map((k) => `<td>${sign(l.values[k] - l.initial[k])}</td>`).join('')}<td>${num(l.peakStrain)}</td></tr>`
   )
   .join('')}</tbody></table></div>
 <p class="small">Final minus starting priority in model points. Peak friction is an absolute model value. All scales run from 0 to 100.</p></section>
 <details class="panel"><summary>Run identity and method</summary><div class="hashes">
 <p>${esc(m.personas.scope)}</p>Run · ${esc(m.id)}<br>Game · ${esc(m.gameHash)}<br>Pilot · ${esc(m.policyHash)}<br>Model · ${esc(m.personas.modelHash)}<br>Browser · ${esc(m.browser)}</div></details></div></details></div>`;
  wireBrief($('#desk .bf'));
  const votes = r.map((l) => ({
    name: l.name,
    number: l.id + 1,
    first: l.first,
    terms: l.decisions[0]?.terms,
    margin: l.decisions[0]?.margin,
  }));
  retryCheck($('#retryPanel'), votes, {
    study: m.id,
    mode: c.adapt ? 'adaptive' : 'fixed',
    link: (n) => 'jump:' + (n - 1) + ':' + r[n - 1].decisions[0].at,
  });
}
export async function findMatch(s) {
  const here = report(s),
    list = (await api('live/history')).filter(
      (x) =>
        x.mix &&
        x.id !== here.manifest.id &&
        x.status === 'complete' &&
        x.policy === here.manifest.policyHash &&
        x.adapt !== here.manifest.personas.config.adapt &&
        x.count === here.manifest.count &&
        x.seed === here.manifest.seed
    );
  const slot = $('#pairedResults');
  slot.textContent = 'Checking starting conditions…';
  for (const item of list) {
    const other = await api('live/report?recording=' + item.id);
    if (!twin(here.manifest, other.manifest)) continue;
    const pair = matchReports(here, other);
    slot.innerHTML = `<h3>${pair.changed} of ${pair.eligible} matched choices changed</h3><p>${pair.rows.length - pair.eligible} players lack a resolved first ending on both sides. Input differences count shared active steps. Goals and labels are excluded.</p>
    <div class="table-scroll"><table><thead><tr><th>Player</th><th>Adaptive</th><th>Fixed</th><th>First input difference</th><th>Different actions</th></tr></thead>
    <tbody>${pair.rows.map((l) => `<tr><td>${esc(l.name)} · ${l.id + 1}</td><td>${choiceNames[l.adaptive]}</td><td>${choiceNames[l.fixed]}</td><td>${l.firstInput ? act('jump:' + l.id + ':' + l.firstInput, 'Step ' + l.firstInput, 'eye', 'textbtn') : '—'}</td><td>${l.changed} / ${l.shared}</td></tr>`).join('')}</tbody></table></div>
    <p class="small">Adaptive ${esc(pair.adaptive)} / Fixed ${esc(pair.fixed)}. The difference includes both learning and preference updates. Which players reach an ending can itself depend on the mode.</p><div class="row wrap">${act('recording:' + item.id, 'Open other run', 'archive', 'quiet')}${act('compare-csv', 'Comparison CSV', 'download', 'quiet')}</div>`;
    s.pair = pair;
    return;
  }
  slot.innerHTML = note(
    canRepeat(here.manifest, s.meta)
      ? 'No completed match yet. Run the opposite mode with the same settings and wait for both tests to finish.'
      : 'No compatible comparison was found. Open the original controller and model to make a new match.'
  );
}
const historyTime = (h) => Math.max(...h.at(-1).lanes.map((l) => l.ms));
const keys = (p) =>
  p
    ? [
        ...p.tap,
        ...p.hold,
        p.button,
        p.point ? 'Move ' + num(p.point.x) + ' / ' + num(p.point.y) : '',
        ...(p.clicks || []).map((t) => 'Click ' + t.x + ' / ' + t.y),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
export function inspect(s) {
  const r = s.frame.lanes[s.focus];
  modal(
    r.name + ' · step ' + r.step,
    `<p>Input · ${esc(keys(r.plan) || 'None')}</p><pre>${esc(JSON.stringify({ game: r.state, events: r.events, observed: r.totals, controller: r.mind }, null, 2))}</pre>`
  );
}
export function ledger(s) {
  const h = s.history,
    all = h.flatMap((f) => f.lanes.filter((l) => !l.heldFrame)).reverse();
  modal(
    'Decision log',
    `<div class="stack">
 <div class="row wrap"><input type="search" id="terms" placeholder="Search plans, events, cues…" aria-label="Search decisions">
 <select id="filterBot" aria-label="Player">${options([['any', 'All players'], ...h[0].lanes.map((r, i) => [String(i), r.name + ' · ' + (i + 1)])], 'any')}</select>
 <select id="filterType" aria-label="Kind">${options([['all', 'All inputs'], ['event', 'Game events'], ['cue', 'Turning points'], ['change', 'Goal changes'], ['choice', 'Retry choices'], ...(s.manifest.strategy?.checks ? [['planner', 'Strategy checks']] : []), ...(s.manifest.personas.techniques ? [['practice', 'Technique trials']] : [])], 'cue')}</select>
 </div><div class="row"><p id="countRows" class="small"></p>${act('log-csv', 'Filtered CSV', 'download', 'textbtn')}</div><div id="lines"></div>${act('more', 'Show 80 more', 'plus', 'quiet fit', 'id="more"')}
 </div>`,
    'large'
  );
  let limit = 80,
    rows = [];
  const render = () => {
    const key = $('#terms').value.toLowerCase(),
      id = $('#filterBot').value,
      t = $('#filterType').value;
    rows = all.filter(
      (l) =>
        (id === 'any' || +id === l.id) &&
        (t === 'all' ||
          (t === 'cue' && marker(l)) ||
          (t === 'event' && l.events.length) ||
          (t === 'change' && l.mind.switched) ||
          (t === 'choice' && l.mind.choice) ||
          (t === 'planner' && l.mind.strategy?.decision) ||
          (t === 'practice' && l.mind.practice?.last)) &&
        (!key ||
          [
            l.name,
            l.plan?.goal,
            l.plan?.reason,
            keys(l.plan),
            l.mind.tactic,
            l.mind.practice?.rows[l.plan?.technique]?.name,
            JSON.stringify(l.events),
            JSON.stringify(l.mind.notes),
            JSON.stringify(l.mind.strategy?.decision),
          ]
            .join(' ')
            .toLowerCase()
            .includes(key))
    );
    $('#countRows').textContent = num(rows.length) + ' matches at step ' + (h.length - 1);
    $('#lines').innerHTML = rows
      .slice(0, limit)
      .map(
        (
          l
        ) => `<button class="entry" data-cmd="jump:${l.id}:${l.step}"><span>${seconds(l.ms)}<small>#${l.step}</small></span>
    <span><b>${esc(l.name)} · ${esc(marker(l)?.[0] || l.plan?.goal || 'Opening')}</b><small>${esc(l.plan?.reason || l.status)} · ${esc(keys(l.plan))}</small>
    <span class="small amber">${esc([l.mind.practice?.last ? l.mind.practice.rows[l.mind.practice.last.index].name + (l.mind.practice.last.success ? ' · success' : ' · miss') : '', ...l.events.map((e) => e.type)].filter(Boolean).join(' · '))}</span></span>${icon('right')}</button>`
      )
      .join('');
    $('#more').hidden = rows.length <= limit;
  };
  for (const id of ['terms', 'filterBot', 'filterType'])
    $('#' + id).oninput = () => {
      limit = 80;
      render();
    };
  $('#more').onclick = () => {
    limit += 80;
    render();
  };
  $('[data-cmd="log-csv"]').onclick = () => exportRows(s, rows);
  render();
}
export function exportRows(s, rows = s.history.flatMap((f) => f.lanes.filter((l) => !l.heldFrame))) {
  const data = rows.map((l) => ({
    run: s.manifest.id,
    source: 'simulated',
    game: s.manifest.gameHash,
    model: s.manifest.personas.model,
    modelHash: s.manifest.personas.modelHash,
    pilot: s.manifest.policyHash,
    mode: s.manifest.mode,
    planner: s.manifest.strategy?.id || 'native',
    providerModel: s.manifest.strategy?.model || '',
    boardOverride: s.manifest.strategy?.board ?? '',
    audience: s.manifest.personas.config.name,
    profile: s.manifest.personas.lanes[l.id].number,
    persona: l.name,
    approach: l.lens,
    step: l.step,
    ms: l.ms,
    seed: l.seed,
    controls: keys(l.plan),
    action: l.plan?.goal,
    reason: l.plan?.reason,
    goal: l.mind.tactic,
    priorVisits: l.mind.strategy?.visits ?? 0,
    nativeGoal: l.mind.strategy?.native,
    strategyGoal: l.mind.strategy?.decision?.goal,
    strategyCue: l.mind.strategy?.decision?.cue,
    strategyFailure: l.mind.strategy?.decision?.error,
    strategyMs: l.mind.strategy?.decision?.ms,
    change: l.mind.switched?.to,
    skill: l.mind.skill,
    friction: l.mind.strain,
    curiosity: l.mind.interest,
    technique: l.mind.practice?.rows[l.plan?.technique]?.name,
    techniqueSucceeded: l.mind.practice?.last?.success,
    learnedPick: l.mind.practice?.rows[l.mind.practice.next]?.name,
    retryMargin: l.mind.margin,
    retryChoice: l.mind.choice ? (l.mind.choice.again ? 'retry' : 'stop') : '',
    starts: l.mind.visits,
    events: JSON.stringify(l.events),
    ...l.mind.values,
    ...Object.fromEntries(Object.entries(l.metrics).map(([k, v]) => ['game.' + k, v])),
  }));
  saveBlob('gauntlet-steps-' + s.manifest.id + '.csv', csv(data), 'text/csv');
}
export function exportReport(s) {
  const data = report(s);
  saveBlob(
    'gauntlet-' + s.manifest.id + '.json',
    JSON.stringify({ ...data, source: 'simulation', summary: outcomes(data.history) })
  );
}
export async function recordings(s) {
  const list = (await api('live/history')).filter((r) => r.mix);
  modal(
    'Local recordings',
    `<div class="stack"><p class="small">Only this exact game build. Opening a recording leaves a live test running.</p>${s.recording ? act('home', 'Return to session', 'pulse', 'primary') : ''}
 <div>${
   list
     .map(
       (r) => `<button class="entry" data-cmd="recording:${esc(r.id)}">
  <span>${esc(r.mix)}<small>${esc(fmtDate(r.created))} · ${esc(r.id.slice(0, 8))}</small></span>
  <span>${esc(r.mode)} · ${r.count} bots<small>${esc(r.version)} · ${esc(r.status)} · seed ${r.seed} · ${r.steps} steps</small></span>${icon('right')}</button>`
     )
     .join('') || note('The first recording will appear when a test ends.')
 }</div></div>`
  );
}
