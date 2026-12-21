import { $, field, select, icon, pct, num, delta, mark } from './ui.mjs';
import { SCALE, ARMS, TARGETS, protocol, audienceResults } from './engine/audiences.mjs';
import { TRAITS, SKILLS } from './engine/pilots.mjs';
import { BUILDS } from './engine/course.mjs';
import { forecastEditor, readHypothesis, forecastReport, rule } from './forecasts.mjs';

const factors = TRAITS.slice(0, 4),
  levels = Object.fromEntries(SCALE.map((x) => [x, x]));
const titles = {
  primary: 'Primary only',
  contrast: 'Contrast only',
  overlap: 'Both groups',
  outside: 'Neither group',
};
const label = ([lo, hi]) => (lo === 0 && hi === 100 ? 'Any' : lo === hi ? String(lo) : lo + '–' + hi);
const interval = (v) => (v ? v.map((p) => pct(Math.max(0, Math.min(1, p)))).join(' to ') : '—');
const pp = (v) => delta(v * 100, 1) + ' pp';

export function editor(active) {
  return `<div class="block stack" id="audienceSetup">
    <div class="panel-title">
      <label class="control-row"><input type="checkbox" id="targetMode" ${active ? 'checked' : ''}> Compare two target audiences</label>
      <button type="button" id="flightExample" class="small">${icon('wall')} Load six-flight example</button>
    </div>
    <div id="targetFields" ${active ? '' : 'hidden'}><div class="stack">
      <p>Choose ranges before play. A player answers four questions without seeing the ranges. They can qualify for either group, both, or neither. Compare the two exclusive groups at the same familiarity level.</p>
      ${field('Load example ranges', 'targetPreset', select('targetPreset', { custom: 'Edit ranges', ...TARGETS }, active ? 'custom' : 'planning'))}
      <div id="ranges"></div>
      <p class="note">Zero means no interest and 100 means very high interest. Endpoints count. Saving a plan keeps versions, seed, ranges and any hypothesis, with no participant responses.</p>
      ${forecastEditor(active?.hypothesis)}
    </div></div>
  </div>`;
}

export function bindTarget(saved) {
  function show() {
    const on = $('#targetMode').checked;
    $('#targetFields').hidden = !on;
    $('#regularStudy').hidden = on;
    $('#regularHint').hidden = on;
  }
  function render(plan) {
    $('#ranges').innerHTML = `<div class="table-wrap"><table class="ranges">
    <thead><tr><th>Interest</th><th>Primary min</th><th>Primary max</th><th>Contrast min</th><th>Contrast max</th></tr></thead>
    <tbody>${factors
      .map(
        (name, i) =>
          `<tr><td>${name}</td>${ARMS.map((arm) =>
            [0, 1]
              .map(
                (j) =>
                  `<td data-bound="${arm} ${j ? 'max' : 'min'}">${select(arm + i + j, levels, plan[arm][i][j]).replace('<select ', `<select aria-label="${arm} ${name} ${j ? 'maximum' : 'minimum'}" `)}</td>`
              )
              .join('')
          ).join('')}</tr>`
      )
      .join('')}</tbody></table></div>`;
  }
  $('#targetMode').onchange = show;
  $('#targetPreset').onchange = (e) => {
    if (e.target.value !== 'custom') render(TARGETS[e.target.value]);
  };
  $('#ranges').onchange = () => {
    $('#targetPreset').value = 'custom';
  };
  render(saved ?? TARGETS.planning);
  show();
}
export function readTarget() {
  if (!$('#targetMode')?.checked) return null;
  return protocol({
    hypothesis: readHypothesis(),
    ...Object.fromEntries(
      ARMS.map((k) => [k, factors.map((_, i) => [0, 1].map((j) => Number($('#' + k + i + j).value)))])
    ),
  });
}
export function preferenceQuestions() {
  const prompts = [
    'Practicing precise timing',
    'Planning several moves ahead',
    'Looking for optional rewards',
    'Trying again after a setback',
  ];
  const scale = {
    none: 'Choose interest',
    0: 'None',
    25: 'A little',
    50: 'Moderate',
    75: 'High',
    100: 'Very high',
  };
  return `<div class="block stack">
  <h3>How much would you enjoy each activity today?</h3>
  <div class="group two">${prompts.map((p, i) => field(p, 'interest' + i, select('interest' + i, scale, 'none'))).join('')}</div>
  <small>These four choices set the play profile for this test. If you would prefer to skip them, choose Leave.</small></div>`;
}

function one(g, index) {
  const { groups, skill, builds, seed, target, first, extra } = g;
  const name = (k) => BUILDS[k].title;
  return `<article class="block stack target-result">
    <div class="panel-title"><h3>${name(builds[0])} vs ${name(builds[1])} · ${SKILLS[skill].title} · Seed ${seed}</h3>
      <button type="button" data-plan="${index}" class="small reuse-plan">Use these ranges and course</button></div>
    <p>${first} first responses · ${extra} more from linked codes. This table counts only the earliest saved response per code, including nondecisive responses.</p>
    ${target.hypothesis ? `<p class="note">${rule(target.hypothesis)} · See Check predictions across courses.</p>` : ''}
    ${ARMS.map((arm) => `<p class="note"><b>${arm === 'primary' ? 'Primary' : 'Contrast'}</b> · ${target[arm].map((range, i) => factors[i] + ' ' + label(range)).join(' · ')}</p>`).join('')}
    <div class="table-wrap"><table>
    <thead><tr><th>Audience</th><th>Codes</th><th>AB / BA</th><th>A</th><th>B</th><th>Both</th><th>Neither</th><th>Unsure</th><th>Skip</th><th>Enjoyment A / tie / B</th><th>B among decisive · 95%</th></tr></thead>
    <tbody>${Object.entries(groups)
      .map(
        ([key, r]) => `<tr><td>${titles[key]}</td><td>${r.codes}</td><td>${r.ab} / ${r.ba}</td>
      ${Object.values(r.choices)
        .map((n) => '<td>' + n + '</td>')
        .join('')}<td>${r.moreA} / ${r.equal} / ${r.moreB}</td>
      <td>${r.n && r.interval ? pct(r.b / r.n) + ' · ' + interval(r.interval) : '—'}</td></tr>`
      )
      .join('')}</tbody>
    </table></div>
    <p>${g.interval ? 'Difference in B share, primary minus contrast · ' + pp(g.interval.delta) + ' · approximate 95% range ' + g.interval.limits.map(pp).join(' to ') : 'A comparison needs at least one decisive choice in each exclusive group.'}</p>
    <details><summary>Did the profile improve predictions?</summary>
    <div class="stack"><p>For each new code, estimate the share choosing B from earlier decisive choices. Score the forecast only after both groups have earlier choices. Lower Brier error is better. A fixed 50% forecast scores 0.25.</p>
    <div class="table-wrap"><table><thead><tr><th>Audience</th><th>Scored / decisive</th><th>Own group</th><th>Other group</th><th>Both pooled</th><th>Next B estimate</th></tr></thead>
    <tbody>${ARMS.map((k) => {
      const r = groups[k];
      return `<tr><td>${titles[k]}</td><td>${r.scored} / ${r.n}</td>
        ${['group', 'other', 'pooled'].map((m) => '<td>' + num(r.brier[m], 4) + '</td>').join('')}<td>${pct(r.forecast)}</td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="note">Next estimates add one prior vote per option. They apply only to future decisive responses under the same conditions. No previous answer means no estimate. Recomputing after deletion changes the sequence. Numeric forecasts here are exploratory.</p></div></details>
  </article>`;
}

export function audienceReport(records) {
  const items = audienceResults(records);
  if (!items.length) return '';
  return `<section id="audienceReport" class="stack">
   <div class="panel-title"><h2>${icon('target')} Target audience comparisons</h2>${mark('Voluntary responses')}</div>
   <p>Replay choice is the main outcome. Enjoyment counts use paired answers only. Ranges assume independent codes. A small convenience sample, a reused route or order effects can limit what the numbers tell you.</p>
   ${forecastReport(records)}
   ${items.map(one).join('')}<h3>All responses by exact preference</h3></section>`;
}
