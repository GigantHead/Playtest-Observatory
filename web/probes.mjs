import { $, btn, field, select, mark, num, delta, saveBlob, icon, toast } from './ui.mjs';
import { PROBE_METRICS, PANEL_SIZE, PROBE_PANELS } from './engine/probes.mjs';
import { PROFILES, SKILLS, CONTROLLERS } from './engine/pilots.mjs';
import { BUILDS } from './engine/course.mjs';

let runner = null,
  data = null,
  config = null;
export function cancelProbes(clear = false) {
  runner?.terminate();
  runner = null;
  if (clear) {
    data = null;
    config = null;
  }
}
function example(mode) {
  const r = data[mode];
  const title = mode === 'control' ? 'Unranked comparison' : 'Selected case';
  return `<div class="block stack"><div class="panel-title">
    <h3>${title} · seed ${r.seed}</h3>${mark(r.split ? 'Opposite directions' : r.spread ? 'Different amounts' : 'Pilots agree', r.split ? 'warn' : '')}
    </div>
    <div class="table-wrap"><table><thead><tr><th>Controller</th><th>A</th><th>B</th><th>Change</th>
       <th>Crystals / offers A</th><th>Crystals / offers B</th></tr></thead><tbody>
       ${r.cases
         .map(
           (p) => `<tr><td>${CONTROLLERS[p.controller]}</td><td>${num(p.sides[0].value, 2)}</td>
       <td>${num(p.sides[1].value, 2)}</td><td>${delta(p.delta)}</td>${p.sides.map((o) => `<td>${o.crystals} / ${o.offers}</td>`).join('')}</tr>`
         )
         .join('')}
       </tbody></table></div>
     <div class="panel-title"><small>${mode === 'control' ? 'Reserved before ranking.' : 'Highest spread, prioritizing opposite directions.'}</small>
       ${btn('use-probe:' + mode, 'Use in player study', 'study', 'small')}</div>
     </div>`;
}
function refresh() {
  if (!data || !$('#probeResults')) return;
  const plan = data.plan;
  $('#probeResults').innerHTML = `<div class="stack">
    <div class="panel-title"><h3>${PROFILES[plan.profile].title} · ${SKILLS[plan.skill].title} · ${PROBE_METRICS[plan.metric]}</h3>
      ${btn('probe-export', 'All cases', 'download', 'small')}</div>
    <p>${data.opposite} of ${PANEL_SIZE} searched courses have changes in opposite directions. The extra course was held aside. A selected example is useful for diagnosing differences. It cannot estimate how often people will prefer a version.</p>
    ${example('selected')}${example('control')}</div>`;
}
export function probePanel(result) {
  const cfg = result.config;
  const code = JSON.stringify([cfg, result.builds]);
  if (config !== code) cancelProbes(true);
  config = code;
  if (result.builds.some((build) => BUILDS[build].fault)) return '';
  const profiles = Object.fromEntries(cfg.profiles.map((key) => [key, PROFILES[key]]));
  const plan = data?.plan;
  return `<section class="panel section stack">
    <div class="panel-title"><h2>${icon('study')} Find a case for a player</h2>${mark('Behavior only')}</div>
    <p>Compare the planner with a pair of neural pilots. Every course uses six gates, a 25-second limit and audience behavior. Choose a measure before searching.</p>
    <div class="group four">
      ${field('Neural pilots', 'probePanel', select('probePanel', PROBE_PANELS, plan?.panel ?? 'original'))}
      ${field('Audience', 'probeProfile', select('probeProfile', profiles, plan?.profile ?? cfg.profiles[0]))}
      ${field('Skill', 'probeSkill', select('probeSkill', SKILLS, plan?.skill ?? (cfg.skill === 'mixed' ? '1' : cfg.skill)))}
      ${field('Measure', 'probeMetric', select('probeMetric', PROBE_METRICS, plan?.metric ?? 'crystals'))}
    </div>
    <div class="panel-title"><small>Uses the same version pair and separate course seeds.</small>
      ${btn('scan', 'Find disagreements', 'lab', 'primary')}</div>
    <div id="probeResults"></div>
  </section>`;
}
export function bindProbes() {
  if (!$('#probeResults')) return;
  for (const id of ['#probeProfile', '#probeSkill', '#probeMetric', '#probePanel'])
    $(id).onchange = () => {
      cancelProbes();
      data = null;
      $('#probeResults').innerHTML = '';
      $('[data-do="scan"]').disabled = false;
    };
  refresh();
}
export async function probeAction(cmd, arg, el, app, A, result) {
  if (cmd === 'scan') {
    cancelProbes();
    el.disabled = true;
    const profile = $('#probeProfile').value,
      skill = $('#probeSkill').value,
      metric = $('#probeMetric').value;
    const probe = {
      panel: $('#probePanel').value,
      profile,
      skill,
      metric,
      seed: result.config.seed,
      builds: result.builds,
      traits: result.config.traits[profile],
    };
    $('#probeResults').textContent = 'Testing the short courses…';
    const job = (runner = new Worker(new URL('./engine/worker.mjs', import.meta.url), { type: 'module' }));
    const complete = (response) => {
      if (job !== runner) return;
      cancelProbes();
      el.disabled = false;
      $('#probeResults').textContent = '';
      if (response.error) toast(response.error, true);
      else {
        data = response.probes;
        refresh();
      }
    };
    job.onmessage = (event) => complete(event.data);
    job.onerror = () => complete({ error: 'Course search could not finish.' });
    job.postMessage({ probe });
  } else if (cmd === 'use-probe' && data) {
    app.probe = { mode: arg, plan: data.plan, seed: data[arg].seed };
    await A.go('study');
  } else if (cmd === 'probe-export' && data) {
    saveBlob('sky-relay-cases.json', JSON.stringify(data, null, 2));
  } else return false;
  return true;
}
