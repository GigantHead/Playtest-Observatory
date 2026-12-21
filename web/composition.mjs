import { $, icon, num, select, toast, saveBlob } from './ui.mjs';
import { matchedCases, retest, RETEST_SEEDS } from './engine/composition.mjs';
import { SKILLS } from './engine/pilots.mjs';
import { units } from './engine/hypothesis.mjs';
import { PROBE_METRICS } from './engine/probes.mjs';

const cuts = { 2: 'Each interest', 3: 'Every pair of interests', 4: 'Every triple of interests' };
const verdict = {
  same: 'Same reversal',
  flipped: 'Reversed roles',
  agree: 'Same pick',
  tie: 'At least one tie',
};
const choice = (n) => (n > 0 ? 'B' : n < 0 ? 'A' : 'Tie');
export const matchingPanel = () => `<details class="matched-panel">
  <summary>Can identical audience summaries favor opposite versions?</summary>
  <div class="stack" id="matchedContent"></div></details>`;

export function bindMatching(plan, r) {
  const { metric } = plan.target.hypothesis;
  const label = (r.arm === 'primary' ? 'Primary' : 'Contrast') + ' · ' + SKILLS[r.skill].title;
  const root = $('#matchedContent');
  const details = root.parentElement;
  details.ontoggle = () => {
    if (!details.open || root.children.length || !root.isConnected) return;
    const cases = matchedCases(r.rows);
    const which = cases[1].example ? 3 : (cases.find((c) => c.example)?.k ?? 3);
    root.innerHTML = `<p>Inside ${label}, form two small groups of settings with identical counts for the selected interests. Change how those interests occur together. Give each member one vote by your rule, with zero for a tie.</p>
    <div class="control-row">
      <label for="matchSize">Match counts for</label>${select('matchSize', cuts, which)}
    </div>
    <div class="stack" id="matchedCase"></div>`;
    const render = () => {
      const test = cases.find((c) => c.k === Number($('#matchSize').value));
      const { count, reversed, unanimous, example } = test;
      const node = $('#matchedCase');
      if (!count) {
        node.innerHTML =
          '<p>No complete comparison fits these ranges. Try fewer matched interests or a wider audience.</p>';
        return;
      }
      node.innerHTML = `<p><b>${num(reversed, 0)} of ${num(count, 0)}</b> group pairs favored opposite versions. Both groups were unanimous in ${num(unanimous, 0)} of those reversals.</p>
        <p class="note">The groups reuse settings. Searching many combinations can surface rare cases. These are synthetic examples, with no estimate of how common they are among people.</p>`;
      if (!example) return;
      const { groups, sums } = example;
      node.insertAdjacentHTML(
        'beforeend',
        `<h3>First reversal · Seed ${plan.seed}</h3>
        <p>Interest scores are precision, planning, discovery and retry tolerance, in that order. The values on the right show ${PROBE_METRICS[metric].toLowerCase()} on A → B.</p>
        <div class="group two">
        ${groups
          .map(
            (side, i) => `<section class="panel matched-side">
          <div class="panel-title"><b>Group ${i + 1} · Favors ${choice(sums[i])}</b><small>${side.filter((x) => x.pick === 'A').length} A · ${side.filter((x) => !x.pick).length} tied · ${side.filter((x) => x.pick === 'B').length} B</small></div>
          ${side.map((row) => `<div class="matched-member"><span class="mono">${row.values.join(' / ')}</span><span>${row.outcomes.map((v) => num(units(v, metric), 3)).join(' → ')}</span><b>${row.pick ?? 'Tie'}</b></div>`).join('')}
        </section>`
          )
          .join('')}
        </div>
        <div class="control-row">
          <button type="button" id="rerunMatched" class="small">${icon('retry')} Test these groups on ${RETEST_SEEDS} more courses</button>
          <span class="note">Same settings, skill and rule. No new search.</span>
        </div>
        <div id="matchedTransfer"></div>`
      );
      const button = $('#rerunMatched'),
        out = $('#matchedTransfer');
      button.onclick = async () => {
        button.disabled = true;
        try {
          const check = await retest(plan, r, test, async (i, total) => {
            out.textContent = `Course ${i} of ${total}…`;
            await new Promise((resolve) => setTimeout(resolve, 0));
            return out.isConnected;
          });
          if (!check || !out.isConnected) return;
          const c = check.counts;
          out.innerHTML = `<div class="stack">
            <p><b>${c.same} of ${check.courses.length}</b> reproduced this reversal. The groups switched sides on ${c.flipped}, favored the same version on ${c.agree} and had at least one tied group on ${c.tie}.</p>
            <details><summary>See every course</summary><div class="table-wrap"><table>
              <thead><tr><th>Seed</th><th>Group 1</th><th>Group 2</th><th>Result</th></tr></thead>
              <tbody>${check.courses.map((c) => `<tr><td>${c.seed}</td><td>${choice(c.sums[0])}</td><td>${choice(c.sums[1])}</td><td>${verdict[c.result]}</td></tr>`).join('')}</tbody>
            </table></div></details>
            <div><button type="button" class="small" id="saveMatched">${icon('download')} Save settings and outcomes</button></div>
          </div>`;
          $('#saveMatched').onclick = () =>
            saveBlob('matched-audiences.json', JSON.stringify(check, null, 2));
        } catch (e) {
          out.textContent = '';
          toast(e.message, true);
        } finally {
          button.disabled = false;
        }
      };
    };
    $('#matchSize').onchange = render;
    render();
  };
}
