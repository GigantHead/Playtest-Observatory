import { $, $$, field, select, icon, pct, num, delta, mark, toast, saveBlob } from './ui.mjs';
import { PROBE_METRICS } from './engine/probes.mjs';
import { CONTROLLERS, SKILLS, TRAITS } from './engine/pilots.mjs';
import { BUILDS } from './engine/course.mjs';
import { ARMS, TARGETS } from './engine/audiences.mjs';
import { bindFlights, flightControls } from './flight-preview.mjs';
import { PILOTS, DIRECTIONS, units } from './engine/hypothesis.mjs';
import { studyPlan, preview, readPlan, transferResults } from './engine/transfer.mjs';

const groupName = { primary: 'Primary', contrast: 'Contrast' };
const names = (builds) => builds.map((b) => BUILDS[b].title).join(' vs ');
const methods = Object.fromEntries(PILOTS.map((k) => [k, CONTROLLERS[k]]));
const sign = (key) => (key === 'higher' ? 'higher' : 'lower');
export const rule = (h) =>
  h
    ? `${CONTROLLERS[h.controller]} · ${PROBE_METRICS[h.metric]} · Primary ${sign(h.primary)} · Contrast ${sign(h.contrast)}`
    : 'No pilot prediction';
const pick = (v) => (v ? mark('Pick ' + v, 'vote-' + v) : '<span class="note">Abstain</span>');

export function forecastEditor(h) {
  return `<label class="control-row"><input type="checkbox" id="testPilot" ${h ? 'checked' : ''}> Test a pilot prediction before play</label>
  <div id="pilotFields" ${h ? '' : 'hidden'}>
    <div class="stack">
    <p>Choose one measure. Predict which direction each audience would prefer. The bot flies both versions with the player’s initial preferences and familiarity. Equal outcomes give no prediction.</p>
    <div class="group four">
      ${field('Local pilot', 'pilotMethod', select('pilotMethod', methods, h?.controller ?? 'search'))}
      ${field('Measure', 'pilotMetric', select('pilotMetric', PROBE_METRICS, h?.metric ?? 'crashes'))}
      ${ARMS.map((k) => field(groupName[k] + ' prefers', k + 'Sign', select(k + 'Sign', DIRECTIONS, h?.[k] ?? 'lower'))).join('')}
    </div>
    <p class="note">This is your design hypothesis. A tie, an overlapping profile or a player outside the ranges produces no pick. The person will not see the prediction.</p>
    </div>
  </div>
  <div class="control-row">
    <button type="button" id="previewPlan" class="small">${icon('lab')} Preview audiences</button>
    <button type="button" id="savePlan" class="small">${icon('download')} Save plan</button>
    <button type="button" id="loadPlan" class="small">Load plan</button>
    <input type="file" id="planFile" accept="application/json,.json" hidden>
  </div>
  <div id="pilotPreview" hidden></div>`;
}

export function readHypothesis() {
  if (!$('#testPilot')?.checked) return null;
  return {
    controller: $('#pilotMethod').value,
    metric: $('#pilotMetric').value,
    primary: $('#primarySign').value,
    contrast: $('#contrastSign').value,
  };
}

function renderPreview(plan) {
  const scenarios = preview(plan);
  const h = plan.target.hypothesis;
  const gap = scenarios.some((x) => !x.values);
  const opposed = (r) => r.prediction && r.control && r.prediction !== r.control;
  const differences = scenarios.flatMap(({ arm, flights }) =>
    flights.flatMap((r, i) => (opposed(r) ? [groupName[arm] + ' · ' + SKILLS[i].title] : []))
  );
  const describe = (pair) => pair.map((x) => num(units(x, h.metric), 3)).join(' → ');
  return `<div class="block stack forecast-preview">
    <div class="panel-title"><h3>${names(plan.builds)} · Seed ${plan.seed}</h3>${mark('Synthetic examples')}</div>
    ${gap ? '<p>At least one group has no exclusive profile. Adjust the ranges for a two-group comparison.</p>' : ''}
    <p>Examples near the center of each group’s ranges. Values follow the four interests above. No response is added.</p>
    ${h ? `<div class="panel-title"><b>${rule(h)}</b><span class="note">A → B for each pilot</span></div>` : ''}
    <div class="group two">
    ${scenarios
      .map(
        ({ arm, values, flights }) => `<section class="stack panel pilot-example">
      <div class="panel-title"><h3>${groupName[arm]}</h3><span class="mono">${values ? values.join(' / ') : 'No exclusive match'}</span></div>
      ${
        flights.length
          ? `<div class="table-wrap"><table>
      <thead><tr><th>Skill</th><th>Matched · A → B</th><th>Pick</th><th>Midpoint · A → B</th><th>Pick</th></tr></thead>
      <tbody>${flights
        .map(
          (
            r,
            i
          ) => `<tr class="${opposed(r) ? 'opposed' : ''}"><td>${SKILLS[i].title}</td><td>${describe(r.matched)}</td><td>${pick(r.prediction)}</td>
        <td>${describe(r.neutral)}</td><td>${pick(r.control)}</td></tr>`
        )
        .join('')}</tbody></table></div>`
          : ''
      }
    </section>`
      )
      .join('')}
    </div>
    ${h ? `<p class="opposition"><b>Opposite picks (${differences.length})</b> · ${differences.length ? differences.join(', ') : 'None for these examples'}</p>` : ''}
    <p class="note">${h ? 'The midpoint pilot uses 50 for every interest and the same skill. A tie gives no pick. These simulated outcomes test the proposed rule.' : 'Enable Test a pilot prediction to see both versions flown at each skill level.'}</p>
    ${h && !gap ? flightControls() : ''}
  </div>`;
}

function unusedSeed(records, old) {
  const used = new Set([old, ...records.map((r) => r.seed)]);
  let seed = crypto.getRandomValues(new Uint32Array(1))[0] % 2147483648;
  while (used.has(seed)) seed = (seed + 1) % 2147483648;
  return seed;
}

export function bindForecasts(records, getTarget, load, demo = false) {
  const all = transferResults(records);
  for (const b of $$('.fresh-course'))
    b.onclick = () => {
      const { builds, target, courses } = all[Number(b.dataset.transfer)];
      load(studyPlan({ builds, target, seed: unusedSeed(records, courses[0].seed) }));
    };
  for (const b of $$('.save-transfer'))
    b.onclick = () => {
      const result = all[Number(b.dataset.transfer)];
      saveBlob(
        'audience-check.json',
        JSON.stringify({ schema: 'playtest-observatory/transfer-v1', ...result }, null, 2)
      );
    };
  if (!$('#testPilot')) return;
  $('#flightExample').onclick = () =>
    load(
      studyPlan({
        builds: ['standard', 'rush'],
        seed: 127,
        target: {
          ...TARGETS.planning,
          hypothesis: { controller: 'search', metric: 'crystals', primary: 'higher', contrast: 'higher' },
        },
      }),
      true
    );
  const input = () =>
    studyPlan({
      target: getTarget(),
      builds: [$('#studyA').value, $('#studyB').value],
      seed: $('#humanSeed').valueAsNumber,
    });
  const output = $('#pilotPreview');
  for (const k of ['#studyA', '#studyB', '#humanSeed', '#audienceSetup']) {
    for (const type of ['input', 'change'])
      $(k).addEventListener(type, (e) => {
        if (output.contains(e.target)) return;
        output.hidden = true;
        output.innerHTML = '';
      });
  }
  $('#testPilot').onchange = (e) => {
    $('#pilotFields').hidden = !e.target.checked;
  };
  const showPreview = (watch = false) => {
    try {
      const plan = input();
      output.innerHTML = renderPreview(plan);
      output.hidden = false;
      bindFlights(plan, watch);
      if (!watch) output.scrollIntoView({ block: 'nearest' });
    } catch (e) {
      toast(e.message, true);
    }
  };
  $('#previewPlan').onclick = () => showPreview();
  if (demo) showPreview(true);
  $('#savePlan').onclick = () => {
    try {
      saveBlob('audience-plan.json', JSON.stringify(input(), null, 2));
    } catch (e) {
      toast(e.message, true);
    }
  };
  $('#loadPlan').onclick = () => $('#planFile').click();
  $('#planFile').onchange = async (e) => {
    const field = e.target,
      file = field.files?.[0];
    field.value = '';
    if (!file) return;
    try {
      if (file.size > 16384) throw Error('Choose a small audience plan.');
      const plan = readPlan(await file.text());
      if (field.isConnected) load(plan);
    } catch (e) {
      toast(e.message, true);
    }
  };
}

const ratio = (x) => (x.n ? x.correct + ' / ' + x.n : '—');
const diff = (x) => (x == null ? '—' : delta(x, 4));
const values = (results) =>
  ARMS.map(
    (k) =>
      `<p class="note"><b>${groupName[k]}</b> · ${results[k].map(([a, b], i) => TRAITS[i] + ' ' + a + '–' + b).join(' · ')}</p>`
  ).join('');
function pilotReport(groups, h) {
  if (!h) return '';
  return `<h3>Did the pilot predict the change?</h3>
    <p>${rule(h)}. Every first response with an exclusive profile counts here, including the first course.</p>
    <div class="table-wrap"><table><thead><tr><th>Audience</th><th>Direction correct</th><th>Bot ties</th><th>Player ties</th>
      <th>Matched pick correct</th><th>Midpoint pick correct</th><th>Actual result fits choice</th></tr></thead>
    <tbody>${ARMS.map((k) => {
      const p = groups[k].pilot;
      return `<tr><td>${groupName[k]}</td><td>${ratio(p.directions)}</td><td>${p.pilotTies}</td><td>${p.actualTies}</td>
    <td>${ratio(p.matched)}</td><td>${ratio(p.neutral)}</td><td>${ratio(p.achieved)}</td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="note">Direction includes unchanged outcomes. Picks require an A/B choice and a non-tie on that measure. The last column checks your hypothesis against the person’s measured behavior after play.</p>
    ${ARMS.map((k) => {
      const r = groups[k].pilot;
      return `<p><b>${groupName[k]}</b> · ${r.shared ? `On ${r.shared} choices where both pilots made a pick, matched got ${r.matchedWins} right and midpoint got ${r.neutralWins} right. ${r.split ? `They disagreed ${r.split} times. Matched was right on ${r.matchedWinsOnSplit}.` : 'No differing picks.'}` : 'No decisive choices covered by both pilots yet.'} ${r.skipped} responses without an A/B choice.</p>`;
    }).join('')}`;
}

function finding(g) {
  const sides = ARMS.map((k) => g.groups[k]);
  const points = sides.map((s) => s.gain);
  if (points.some((v) => v == null))
    return 'No comparison yet. Collect a decisive choice in both groups, then use a new course with new players in each group.';
  if (sides.some((s) => s.courseCount < 2))
    return 'At least one audience has scored choices on just one course. Check another seed before interpreting the pattern.';
  if (points.every((x) => x > 0) && sides.every((s) => s.own < s.even && s.own < s.other))
    return 'On these choices, both audiences improved over pooled, swapped and 50% forecasts. Test on more courses before relying on the result.';
  return 'The audience forecasts did not beat all three simpler checks in both groups. Inspect coverage and individual courses.';
}

function summary(g, i) {
  const { target, builds, skill, courses, groups } = g;
  return `<article class="block stack transfer">
    <div class="panel-title"><h3>${names(builds)} · ${SKILLS[skill].title}</h3>${mark(courses.length + ' course' + (courses.length === 1 ? '' : 's'))}</div>
    ${values(target)}
    <p>${g.first} first responses · ${g.extra} linked repeats excluded · ${g.overlap} in both groups · ${g.outside} in neither.</p>
    ${pilotReport(groups, target.hypothesis)}
    <h3>Does the audience help on other courses?</h3>
    <p class="transfer-status">${finding(g)}</p>
    <div class="table-wrap"><table><thead><tr><th>Audience</th><th>Scored / decisive</th><th>Own group</th><th>Pooled</th><th>Swapped</th><th>Gain vs pooled</th><th>Gain by course</th><th>Courses improved</th></tr></thead>
    <tbody>${ARMS.map((k) => {
      const a = groups[k];
      return `<tr><td>${groupName[k]}</td><td>${a.scored} / ${a.decisive}</td>
      <td>${num(a.own, 4)}</td><td>${num(a.pooled, 4)}</td><td>${num(a.other, 4)}</td>
      <td>${diff(a.gain)}</td><td>${diff(a.byCourse)}</td><td>${a.improved} / ${a.courseCount}</td></tr>`;
    }).join('')}</tbody>
    </table></div>
    <p class="note">Lower Brier error is better. A fixed 50% forecast gives 0.25. Positive gain favors the audience. Gain by course weights each scored seed equally.</p>
    <details><summary>Which answers could each forecast use?</summary>
      <div class="table-wrap"><table><thead><tr><th>Seed</th><th>Earlier primary / contrast</th><th>Primary B forecast</th><th>Contrast B forecast</th><th>Pooled B forecast</th><th>Primary B / votes</th><th>Contrast B / votes</th></tr></thead>
      <tbody>${courses
        .map(
          (c) => `<tr><td>${c.seed}</td><td>${c.prior.primary.n} / ${c.prior.contrast.n}</td>
        ${['primary', 'contrast', 'pooled'].map((k) => `<td>${pct(c.forecast?.[k])}</td>`).join('')}
        ${ARMS.map((k) => `<td>${c.observed[k].b} / ${c.observed[k].n}</td>`).join('')}</tr>`
        )
        .join('')}</tbody></table></div>
    </details>
    <div class="panel-title"><button type="button" class="small fresh-course" data-transfer="${i}">${icon('plus')} Use ranges on a fresh course</button>
      <button type="button" class="small save-transfer" data-transfer="${i}">${icon('download')} Export comparison</button></div>
  </article>`;
}

export function forecastReport(records) {
  const results = transferResults(records);
  if (!results.length) return '';
  return `<details id="transferReport" class="block">
    <summary>Check predictions across courses</summary>
    <div class="stack"><p>Each comparison holds ranges, pilot hypothesis, versions and familiarity fixed. A linked code contributes only its first response across seeds. The forecast of B uses earlier A/B choices from both exclusive groups before the first saved answer on a seed. Each option starts with one prior vote.</p>
    <small>These are reconstructed, descriptive checks. They change after erasure. Counts use local codes. Course selection, play order, sample size and distinct codes for the same person can affect them. Exports include counts by seed, which can be sensitive.</small>
    ${results.map(summary).join('')}</div></details>`;
}
