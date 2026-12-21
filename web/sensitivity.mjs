import { $, icon, saveBlob, num, toast, select } from './ui.mjs';
import { TRAITS, SKILLS } from './engine/pilots.mjs';
import { PROBE_METRICS } from './engine/probes.mjs';
import { units } from './engine/hypothesis.mjs';
import { sensitivity } from './engine/sensitivity.mjs';
import { ARMS } from './engine/audiences.mjs';
import { matchingPanel, bindMatching } from './composition.mjs';

const title = { primary: 'Primary', contrast: 'Contrast' };
const colors = ['#93c4ff', '#526074', '#64e4c5'];
const caption = (r) => r?.pick ?? 'Tie';

export function sensitivityControls() {
  return `<button type="button" id="scanProfiles" class="small">${icon('pulse')} Check all profiles</button>`;
}
function bar({ counts, rows }) {
  const n = rows.length;
  if (!n) return '<small>No eligible settings</small>';
  let x = 0;
  return `<div class="vote-bar">
    <svg role="img" aria-label="${counts.A} picks for A, ${counts.tie} ties, ${counts.B} picks for B" viewBox="0 0 ${n} 1" preserveAspectRatio="none">
      ${[counts.A, counts.tie, counts.B]
        .map((v, i) => {
          const b = `<rect x="${x}" y="0" width="${v}" height="1" fill="${colors[i]}"/>`;
          x += v;
          return b;
        })
        .join('')}
    </svg>
    <span class="mono"><b>${counts.A} A</b> · ${counts.tie} tied · <b>${counts.B} B</b></span>
  </div>`;
}
function render(g) {
  const { membership: m, results } = g;
  return `<div class="stack">
    <div class="panel-title">
      <h3>Do profiles inside one audience disagree?</h3>
      <button type="button" class="small" id="exportGrid">${icon('download')} Save sensitivity data</button>
    </div>
    <p>We checked all 625 settings of the four interests. ${m.primary} fit only Primary, ${m.contrast} fit only Contrast, ${m.overlap} fit both and ${m.outside} fit neither. Each exclusive setting flies both versions once per skill. Counts describe possible configurations. Their real popularity is unknown.</p>
    <div class="group two">${ARMS.map(
      (arm) => `<section class="panel grid-results">
      <h3>${title[arm]} · ${m[arm]} settings</h3>
      ${results
        .map((r, i) =>
          r.arm === arm
            ? `<div class="grid-row">
        <div><b>${SKILLS[r.skill].title}</b><small>Example · ${r.example ? caption(r.example) : '—'}</small></div>
        ${bar(r)}
        <button type="button" class="small grid-inspect" data-row="${i}" ${r.rows.length ? '' : 'disabled'}>${r.nearest ? 'See split' : 'Inspect'}</button>
      </div>`
            : ''
        )
        .join('')}
    </section>`
    ).join('')}</div>
    <div id="gridDetail" class="stack"></div>
    </div>`;
}
function inspect(g, idx, show) {
  closePair();
  const r = g.results[idx];
  const h = g.plan.target.hypothesis;
  for (const b of document.querySelectorAll('.grid-inspect'))
    b.setAttribute('aria-pressed', String(Number(b.dataset.row) === idx));
  const output = $('#gridDetail');
  const options = {};
  if (r.nearest) options.closest = 'Closest opposite picks';
  r.edges.forEach((e, i) => {
    if (e.example) options[i + '-axis'] = TRAITS[i] + ' · one step';
  });
  output.innerHTML = `<h3>${title[r.arm]} · ${SKILLS[r.skill].title}</h3>
    <p>Change one answer by one step, keeping the other three fixed. Both settings must still belong to this group. Each pair counts once.</p>
    <div class="grid-factors">${r.edges
      .map(
        (e, j) => `<div class="panel"><b>${TRAITS[j]}</b>
      <span>${e.n ? e.opposite + ' / ' + e.n + ' opposite' : 'No adjacent settings'}</span>
      <small>${e.tieBoundary} changes into or out of a tie</small>
    </div>`
      )
      .join('')}</div>
    ${
      r.nearest
        ? `<div class="control-row">
      <label for="gridAxis">Compare settings</label>${select('gridAxis', options, 'closest')}
      <button type="button" class="small" id="watchEdge">${icon('wall')} Watch this pair</button>
    </div><div id="gridExplanation"></div>`
        : '<p>No pair of settings picked opposite versions. Check ties before concluding that predictions are consistent.</p>'
    }
    ${matchingPanel()}`;
  bindMatching(g.plan, r);
  if (!r.nearest) return;
  const choose = () =>
    $('#gridAxis').value === 'closest'
      ? r.nearest.example
      : r.edges[parseInt($('#gridAxis').value, 10)].example;
  function explain() {
    closePair();
    const [a, b] = choose();
    const changes = a.values.flatMap((x, i) =>
      x === b.values[i] ? [] : [TRAITS[i] + ' ' + x + ' → ' + b.values[i]]
    );
    const outcome = (r) => r.outcomes.map((v) => num(units(v, h.metric), 3)).join(' → ');
    $('#gridExplanation').innerHTML = `<p><b>${changes.join(' · ')}</b></p>
      <p>${PROBE_METRICS[h.metric]} from A to B · Setting 1 · ${outcome(a)} (pick ${a.pick}). Setting 2 · ${outcome(b)} (pick ${b.pick}).</p>`;
  }
  explain();
  $('#gridAxis').onchange = explain;
  $('#watchEdge').onclick = () => show(r.skill, { arm: r.arm, pair: choose().map((v) => v.values) });
}

function closePair() {
  const wall = $('#flightComparison');
  if (wall.querySelector('.flight-card.first')) {
    wall.hidden = true;
    wall.innerHTML = '';
  }
}

export function bindSensitivity(plan, show) {
  const button = $('#scanProfiles');
  const output = $('#sensitivityOutput');
  button.onclick = async () => {
    button.disabled = true;
    output.hidden = false;
    try {
      const g = await sensitivity(plan, async (done, total) => {
        if (!output.isConnected) return false;
        output.textContent = `Simulating ${done} of ${total} pairs…`;
        await new Promise((resolve) => setTimeout(resolve, 0));
        return output.isConnected;
      });
      if (!g || !output.isConnected) return;
      output.innerHTML = render(g);
      $('#exportGrid').onclick = () => saveBlob('profile-sensitivity.json', JSON.stringify(g, null, 2));
      for (const b of output.querySelectorAll('.grid-inspect'))
        b.onclick = () => inspect(g, Number(b.dataset.row), show);
      inspect(
        g,
        Math.max(
          0,
          g.results.findIndex((r) => r.nearest)
        ),
        show
      );
      output.scrollIntoView({ block: 'start' });
    } catch (e) {
      output.hidden = true;
      toast(e.message, true);
    } finally {
      button.disabled = false;
    }
  };
}
