import { $, btn, empty, field, select, esc, icon, mark, num, delta, saveBlob, toast } from './ui.mjs';
import { BUILDS } from './engine/course.mjs';
import { PROFILES, CONTROLLERS, SKILLS } from './engine/pilots.mjs';
import { probePanel, bindProbes, cancelProbes, probeAction } from './probes.mjs';
import { mixed, describePanel } from './engine/roster.mjs';
import { ENDPOINTS } from './engine/analysis.mjs';
import { trialCSV } from './engine/outputs.mjs';

let worker = null,
  result = null,
  fingerprint = null,
  choice = 'completion';
const labels = Object.fromEntries(Object.entries(ENDPOINTS).map(([k, v]) => [k, v.title]));
const value = (v, m) => num(v, 2) + (ENDPOINTS[m].unit === 'pp' ? '%' : ENDPOINTS[m].unit);
const signed = (v, m) => delta(v, 2) + (ENDPOINTS[m].unit === 'pp' ? ' pp' : ENDPOINTS[m].unit);
function clean() {
  worker?.terminate();
  worker = null;
  cancelProbes();
}
function strata(result, metric) {
  return `<h3>Check each skill level</h3>
    <p class="note">Each row uses the same pilots on both versions. Compare pickups with opportunities reached. A faster flight can raise the count while fewer offers turn into pickups.</p>
    <div class="table-wrap"><table><thead><tr><th>Audience</th><th>Skill</th><th>Pairs</th><th>A</th><th>B</th><th>Change</th><th>95% range</th><th>Offers A → B</th><th>First approach A → B</th></tr></thead>
      <tbody>${result.config.profiles
        .flatMap((k) =>
          Object.entries(result.strata[k]).map(([skill, row]) => {
            const v = row[metric];
            return `<tr><td>${PROFILES[k].short}</td><td>${SKILLS[skill].title}</td><td>${row.n}</td>
          <td>${value(v.before, metric)}</td><td>${value(v.after, metric)}</td><td>${signed(v.delta, metric)}</td>
          <td>${signed(v.lo, metric)} to ${signed(v.hi, metric)}</td>
          <td>${num(row.offers.before, 2)} → ${num(row.offers.after, 2)}</td>
          <td>${num(row.firstRate.before)}% → ${num(row.firstRate.after)}%</td></tr>`;
          })
        )
        .join('')}</tbody></table></div>
    <p class="note">Offers count distinct crystals reached per pilot. First approach is the mean percentage collected without a retry. The ranges are exploratory and unadjusted for multiple comparisons.</p>`;
}
function graph(r, metric) {
  const groups = r.config.profiles;
  const bound =
    Math.max(
      0.01,
      ...groups.flatMap((k) => {
        const v = r.stats[k][metric];
        return [Math.abs(v.lo), Math.abs(v.hi)];
      })
    ) * 1.12;
  const x = (v) => 50 + (v / bound) * 50;
  return `<div class="effect-plot">
    ${groups
      .map((k) => {
        const v = r.stats[k][metric],
          profile = PROFILES[k];
        const a = x(v.lo),
          b = x(v.hi),
          d = x(v.delta);
        return `<div class="effect" style="--ink:${profile.color}">
         <strong>${profile.title}</strong>
         <div class="interval" role="img" aria-label="Change ${signed(v.delta, metric)}, range ${signed(v.lo, metric)} to ${signed(v.hi, metric)}">
           <span class="whisker" style="left:${a}%;width:${b - a}%"></span>
           <span class="estimate" style="left:${d}%"></span></div>
         <b>${signed(v.delta, metric)}</b></div>`;
      })
      .join('')}
    <div class="effect axis"><span>B minus A</span><div class="panel-title"><span>${signed(-bound, metric)}</span><span>0</span><span>${signed(bound, metric)}</span></div><span></span></div>
  </div>`;
}
function draw() {
  const node = $('#trialResult');
  if (!node || !result) return;
  const r = result,
    c = r.config,
    m = choice;
  const common = c.count % c.profiles.length === 0 && !mixed(c);
  const idx = r.config.profiles[0];
  const label = PROFILES[idx].title;
  const count = r.config.count * r.repetitions * 2;
  node.innerHTML = `<div class="panel section stack">
    <div class="panel-title"><h2>${icon('bars')} Effect by audience</h2>
      <div class="control-row"><label for="endpoint">Measure</label>${select('endpoint', labels, m)}</div></div>
    <p>${BUILDS[r.builds[0]].title} (A) to ${BUILDS[r.builds[1]].title} (B) · ${num(count)} simulated flights · ${r.repetitions} matched seed blocks</p>
    ${graph(r, m)}
    <div class="table-wrap"><table><thead><tr><th>Audience</th><th>A</th><th>B</th><th>Change</th><th>95% range</th><th>Higher</th><th>Tied</th><th>Lower</th></tr></thead>
     <tbody>${c.profiles
       .map((k) => {
         const v = r.stats[k][m];
         return `<tr><td>${PROFILES[k].title}</td><td>${value(v.before, m)}</td><td>${value(v.after, m)}</td><td>${signed(v.delta, m)}</td>
        <td>${signed(v.lo, m)} to ${signed(v.hi, m)}</td><td>${v.up}</td><td>${v.same}</td><td>${v.down}</td></tr>`;
       })
       .join('')}</tbody></table></div>
     <p class="note">Dots show mean change. Lines span the middle 95% of 1,000 resampled sets of seed blocks. Higher and lower count blocks by metric direction. ${ENDPOINTS[m].unit === 'pp' ? 'Changes use percentage points (pp).' : ''} The ranges describe scenario variability under these policies. Human preference remains unknown.</p>
     ${strata(r, m)}
     ${r.repetitions < 16 ? '<p class="warn">Few blocks. Treat these ranges as a pilot estimate.</p>' : ''}
     ${
       c.profiles.length > 1 && common
         ? `<div class="block stack"><h3>Does the primary group change differently?</h3>
       ${c.profiles
         .slice(1)
         .map((k) => {
           const v = r.interactions[k][m];
           return `<p>${label} minus ${PROFILES[k].title} · <b>${signed(v.delta, m)}</b> (${signed(v.lo, m)} to ${signed(v.hi, m)}).
           ${v.lo <= 0 && v.hi >= 0 ? 'The range includes zero.' : 'The simulated changes separate over these seeds.'}</p>`;
         })
         .join('')}</div>`
         : ''
     }
     ${common ? '' : '<p class="warn">Only within-audience effects shown. Use the same roles, controllers and number of pilots in each group for a cleaner comparison.</p>'}
     <div class="panel-title"><small>Full per-pilot measurements are included in both exports.</small>
       <div class="btn-row">${btn('pairs-csv', 'CSV', 'download', 'small') + btn('pairs-json', 'JSON', 'download', 'small')}</div></div>
    </div>
    <div class="panel section stack">
      <h2>${icon('eye')} Inspect a matched setting</h2>
      <p>Start either side using its original pilot settings. The comparison remains here while the page stays open.</p>
      <div class="control-row">
       <label for="block">Seed block</label>
       ${select('block', Object.fromEntries(r.pairRecords.map((b, i) => [i, '#' + (i + 1) + ' · seed ' + b.seed])), 0)}
       ${btn('watch:0', 'Run A', 'play') + btn('watch:1', 'Run B', 'play')}</div>
    </div>${probePanel(r)}`;
  bindProbes();
  $('#endpoint').onchange = (e) => {
    cancelProbes();
    choice = e.target.value;
    draw();
    $('#endpoint').focus({ preventScroll: true });
  };
}
export function render(app) {
  const c = app.s.config;
  app.pageCleanup = clean;
  const key = JSON.stringify(c);
  if (fingerprint !== key) result = null;
  fingerprint = key;
  $('#main').innerHTML = `<header class="page-head"><div><h1>Compare versions</h1>
    <p>Replay the same pilot assignments across multiple course seeds.</p></div>
    ${btn('design', 'Edit test', 'sliders')}</header>
    <div class="stack">
    <div class="panel section stack">
      <div class="panel-title"><h2>${icon('target')} ${esc(c.question)}</h2>${mark('Simulation only')}</div>
      <p>${c.profiles.map((k) => PROFILES[k].title).join(' · ')} · ${c.count} pilots per version · ${describePanel(c)} · ${c.seconds}s limit</p>
      ${mixed(c) ? '<p class="warn">These pilots have different jobs or controllers. Each pilot will keep its assignment on both versions. Comparisons between audiences are disabled.</p>' : ''}
      <div class="group three">
        ${field('A · Reference', 'buildA', select('buildA', BUILDS, result?.builds[0] ?? c.build))}
        ${field('B · Candidate', 'buildB', select('buildB', BUILDS, result?.builds[1] ?? (c.build === 'precise' ? 'standard' : 'precise')))}
        ${field('Matched seed blocks', 'blocks', select('blocks', { 4: '4 · quick check', 16: '16', 32: '32', 64: '64', 128: '128', 256: '256' }, result?.repetitions ?? 32))}
      </div>
      <div class="panel-title">
        <p id="trialNote" class="note"></p>
        <div class="btn-row">${btn('cancel-trial', 'Stop', '', 'ghost', 'hidden') + btn('compare', 'Run comparison', 'lab', 'primary')}</div>
      </div>
      <progress hidden id="progress" max="1" value="0" aria-label="Comparison progress"></progress>
    </div>
    <div id="trialResult" class="stack">
     ${empty('Which change matters to this audience?', 'Compare the original course with a single change. Try the same version twice as a control.')}
    </div></div>`;
  function note() {
    $('#trialNote').textContent =
      $('#buildA').value === $('#buildB').value
        ? 'Sham comparison. All differences should be zero.'
        : 'B · ' + BUILDS[$('#buildB').value].note;
  }
  function changed() {
    cancelProbes(true);
    note();
    result = null;
    $('#trialResult').innerHTML = empty('Settings changed', 'Run the comparison to update the results.');
  }
  for (const id of ['#buildA', '#buildB', '#blocks']) $(id).onchange = changed;
  note();
  draw();
}
function running(yes) {
  for (const id of ['#buildA', '#buildB', '#blocks', '[data-do="compare"]']) $(id).disabled = yes;
  $('#progress').hidden = !yes;
  $('[data-do="cancel-trial"]').hidden = !yes;
}
export async function act(cmd, arg, el, app, A) {
  if (await probeAction(cmd, arg, el, app, A, result)) return true;
  if (cmd === 'compare') {
    clean();
    running(true);
    result = null;
    const config = { ...app.s.config, build: $('#buildA').value };
    const alternate = $('#buildB').value,
      n = Number($('#blocks').value);
    $('#progress').value = 0;
    $('#trialResult').innerHTML = empty(
      'Testing both versions',
      'Keep this comparison open while the worker runs.'
    );
    const job = (worker = new Worker(new URL('./engine/worker.mjs', import.meta.url), { type: 'module' }));
    job.onmessage = ({ data }) => {
      if (job !== worker) return;
      if (data.result) {
        result = data.result;
        running(false);
        draw();
        clean();
      } else if (data.error) {
        running(false);
        clean();
        toast(data.error, true);
      } else $('#progress').value = data.done / data.total;
    };
    job.onerror = () => {
      running(false);
      clean();
      toast('The comparison worker stopped unexpectedly.', true);
    };
    job.postMessage({ config, alternate, n });
    return true;
  }
  if (cmd === 'cancel-trial') {
    clean();
    running(false);
    render(app);
    return true;
  }
  if (cmd === 'pairs-csv') {
    saveBlob('sky-relay-pairs.csv', trialCSV(result), 'text/csv');
    return true;
  }
  if (cmd === 'pairs-json') {
    saveBlob('sky-relay-pairs.json', JSON.stringify(result));
    return true;
  }
  if (cmd === 'watch') {
    const c = {
      ...result.config,
      seed: result.pairRecords[Number($('#block').value)].seed,
      build: result.builds[Number(arg)],
    };
    if (app.s.t) await A.save(A.recording(), true);
    fingerprint = JSON.stringify(c);
    A.begin(c);
    return true;
  }
  return false;
}
