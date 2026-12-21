import { $, btn, icon, mark, num, pct, select, field, saveBlob } from './ui.mjs';
import { PROFILES, SKILLS, JOBS, CONTROLLERS, MOVE } from './engine/pilots.mjs';
import { defaultContrast } from './engine/profiles.mjs';

export function auditPanel(r) {
  const c = r.config,
    primary = c.profiles[0];
  const options = Object.fromEntries(
    Object.entries(PROFILES)
      .filter(([key]) => key !== primary)
      .map(([key, p]) => [key, p.title + (c.profiles.includes(key) ? '' : ' · template')])
  );
  return `<section class="panel section stack">
    <div class="panel-title"><h2>${icon('target')} Do these profiles play differently?</h2>${mark('Same game state')}</div>
    <p>Give each recorded decision to both profiles. Keep the game state, skill, controller, assignment and simulated input errors fixed.</p>
    <div class="control-row">
      ${field(PROFILES[primary].title + ' compared with', 'auditContrast', select('auditContrast', options, defaultContrast(c)), 'grow')}
      <button type="button" class="primary" id="auditButton" ${r.ticks ? '' : 'disabled'}>${icon('pulse')} Check profiles</button>
    </div>
    <div id="auditOutput" class="stack" aria-live="polite">${r.ticks ? '' : 'Start playback to collect decisions.'}</div>
  </section>`;
}

const share = (n, d) => (d ? `${pct(n / d)} <small>· ${num(n)} / ${num(d)}</small>` : '—');
function example(v) {
  if (!v) return '—';
  const pair =
    v.left !== v.right
      ? MOVE[v.left + 1] + ' vs ' + MOVE[v.right + 1]
      : v.leftRoute
        ? 'Detour vs gate'
        : 'Gate vs detour';
  return btn('event:' + v.event, v.event + ' · ' + pair, 'eye', 'small');
}

function report(a) {
  const t = a.total,
    p = PROFILES[a.primary],
    q = PROFILES[a.contrast];
  const summary =
    !t.intent && !t.routes
      ? 'No difference observed in intended controls or first route choices. These paths may never have tested the difference.'
      : !t.intent
        ? 'The first route choices differed, yet the intended controls matched on every sampled decision.'
        : 'The profiles act differently on at least one observed decision. This checks behavior only.';
  return `<div id="auditSummary" class="block stack">
    <div class="panel-title"><h3>${p.title} vs ${q.title}</h3>${btn('download-audit', 'Save check', 'download', 'small', 'id="auditDownload"')}</div>
    ${a.flown ? '' : '<p class="note">The comparison uses default preferences for a profile outside this run.</p>'}
    <div class="group three">
      ${[
        ['Intended controls changed', t.intent, t.n],
        ['Applied controls changed', t.applied, t.n],
        ['First route choices changed', t.routes, t.offers],
      ]
        .map(([label, n, d]) => `<div><small>${label}</small><h3>${share(n, d)}</h3></div>`)
        .join('')}
    </div>
    <p>${summary}</p>
    <p class="note">Only ${p.short} targeted the crystal on ${num(t.leftOnly)} openings. Only ${q.short} did on ${num(t.rightOnly)}. Of ${num(t.offers)} opening decisions, ${num(t.retries)} followed a crash.</p>
    <div class="table-wrap"><table><thead><tr><th>Ability and policy</th><th>Intention differs</th><th>Route differs</th><th>First difference</th></tr></thead>
    <tbody>${a.groups
      .map(
        (
          g
        ) => `<tr><td>${SKILLS[g.skill].title}<br><small>${CONTROLLERS[g.controller]} · ${JOBS[g.job]}</small></td>
      <td>${share(g.intent, g.n)}</td><td>${share(g.routes, g.offers)}</td><td>${example(g.example)}</td></tr>`
      )
      .join('')}</tbody></table></div>
    <details id="factorDetails"><summary>Change one preference at a time</summary>
      <p>Starting with ${p.short}, replace a single setting with the value from ${q.short}. Effects can interact. Social play and story have no control effect in this game.</p>
      <div class="table-wrap"><table><thead><tr><th>Setting</th><th>From → to</th><th>Intention differs</th><th>Route differs</th><th>First difference</th></tr></thead>
      <tbody>${a.dimensions.map((d) => `<tr><td>${d.name}</td><td>${d.from} → ${d.to}</td>${d.from === d.to ? '<td colspan="3">Unchanged</td>' : `<td>${share(d.intent, d.n)}</td><td>${share(d.routes, d.offers)}</td><td>${example(d.example)}</td>`}</tr>`).join('')}</tbody></table></div>
    </details>
    <p class="note">Route counts use the first decision with a crystal still available on each approach. Control counts include all decisions, even repeated states. The pairs are shown in the order above. An event opens the recorded path. It may have been flown by a third profile.</p>
  </div>`;
}

export function bindAudit(app, r) {
  let worker = null;
  const output = $('#auditOutput'),
    button = $('#auditButton'),
    selectProfile = $('#auditContrast');
  function reset() {
    worker?.terminate();
    worker = null;
    output.replaceChildren();
    button.disabled = !r.ticks;
  }
  app.pageCleanup = reset;
  selectProfile.onchange = reset;
  button.onclick = () => {
    reset();
    button.disabled = true;
    output.textContent = 'Replaying both profiles on the recorded paths…';
    const job = (worker = new Worker(new URL('./engine/worker.mjs', import.meta.url), { type: 'module' }));
    job.onerror = () => {
      if (worker === job) {
        reset();
        output.textContent = 'Could not run the profile check.';
      }
    };
    job.onmessage = ({ data }) => {
      if (worker !== job) return;
      reset();
      if (data.error) {
        output.textContent = data.error;
        return;
      }
      output.innerHTML = report(data.audit);
      $('#auditDownload').onclick = () =>
        saveBlob('profiles-' + r.id.slice(0, 8) + '.json', JSON.stringify(data.audit, null, 2));
    };
    job.postMessage({ audit: r, contrast: selectProfile.value });
  };
}
