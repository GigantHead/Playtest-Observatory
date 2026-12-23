import {
  $,
  $$,
  btn,
  ib,
  icon,
  mark,
  empty,
  esc,
  api,
  info,
  saveBlob,
  when,
  dialog,
  close,
  num,
  toast,
} from './ui.mjs';
import { csv } from './engine/outputs.mjs';
import { mean } from './engine/analysis.mjs';
import { reviewBrowser } from './browser-review.mjs';

let model = null,
  active = false,
  timer = null,
  focus = null,
  frozen = null,
  serial = 0,
  moving = false;
let recording = null;
function endpoint(route, q = '') {
  if (!recording) return route + q;
  return route + q + (q ? '&' : '?') + 'recording=' + encodeURIComponent(recording);
}
const busy = (p) => p === 'running' || p === 'loading';
const known = (p) => ['complete', 'recorded', 'stopped', 'paused'].includes(p);
const words = {
  idle: 'Ready',
  loading: 'Launching',
  running: 'Live',
  paused: 'Paused',
  closing: 'Saving',
  error: 'Error',
  stopped: 'Stopped',
  complete: 'Complete',
  recorded: 'Recorded',
};
const numberKeys = (rows) => [...new Set(rows.flatMap((l) => Object.keys(l.metrics)))];
const controls = (phase) => {
  if (phase === 'recorded')
    return btn('game-play', moving ? 'Pause' : 'Play recording', moving ? 'pause' : 'play', 'primary');
  if (phase === 'running')
    return btn('bridge:pause', 'Pause', 'pause') + btn('bridge:stop', 'Finish', 'stop');
  if (phase === 'paused')
    return (
      btn('bridge:step', 'Step', 'jump') +
      btn('bridge:resume', 'Resume', 'play', 'primary') +
      btn('bridge:stop', 'Finish', 'stop')
    );
  if (phase === 'closing' || phase === 'loading') return mark(words[phase]);
  return btn('bridge:start', phase === 'idle' ? 'Start live test' : 'New live test', 'play', 'primary');
};

function tile(row) {
  const m = Object.entries(row.metrics).slice(0, 3);
  const name = esc(row.name),
    initial = row.terminal ? 'Finished' : (row.plan?.goal ?? 'At start');
  return `<button type="button" class="lane browser-lane" data-do="game-focus:${row.id}" aria-label="Expand ${name}">
    <span class="lane-head"><b>${name}</b><span class="quiet">${esc(row.audience || row.lens)}</span><span class="spacer"></span>
     ${mark(row.status, row.alerts.length ? 'bad' : row.terminal ? 'ok' : '')}${icon('expand', 13)}</span>
     <img src="data:image/jpeg;base64,${row.jpeg}" alt="Browser frame for ${name}">
     <span class="lane-foot"><span class="decision">${esc(initial)}</span>
       <span class="quiet">${m
         .slice(0, 2)
         .map(([k, v]) => esc(k) + ' ' + num(v))
         .join(' · ')}</span></span>
    </button>`;
}
function full(row) {
  return `<section class="panel zoom browser-lane">
   <div class="lane-head">${ib('game-back', 'All pilots', 'back', 'ghost small')}<b>${esc(row.name)}</b>
    <span class="quiet">${esc(row.audience)} · ${esc(row.lens)}</span>
    <span class="spacer"></span>${mark(row.status)}${ib('game-state', 'Recorded state', 'book', 'ghost small')}</div>
   <img src="data:image/jpeg;base64,${row.jpeg}" alt="Expanded browser capture">
   <div class="telemetry"><div class="panel-title"><h3>${esc(row.plan?.goal || 'Opening state')}</h3>
    <span class="note">Step ${row.step} · ${num(row.ms / 1000, 3)}s · Seed ${row.seed}</span></div>
    <p>${esc(row.plan?.reason || 'Waiting for input.')}</p>
    <div class="control-row">${Object.entries(row.metrics)
      .map(([k, v]) => mark(k + ' ' + num(v)))
      .join('')}</div>
    <p class="note mono">${
      row.plan
        ? esc(
            [
              'Hold ' + (row.plan.hold.join('+') || '—'),
              'Tap ' + (row.plan.tap.join('+') || '—'),
              row.plan.clicks.length + ' clicks',
              ...(row.plan.point
                ? ['Pointer ' + Math.round(row.plan.point.x) + ' / ' + Math.round(row.plan.point.y)]
                : []),
              ...(row.plan.button ? ['Button ' + row.plan.button] : []),
              num(row.plan.ms, 2) + ' ms',
            ].join(' · ')
          )
        : ''
    }</p></div>
  </section>`;
}

function paint() {
  if (!active || !model) return;
  const { phase, frame, latest, manifest, problem } = model;
  const meta = manifest || info.game;
  $('#gameTitle').textContent = meta.title;
  const rows = frame?.lanes ?? [],
    n = rows.length;
  const status = frozen != null && phase !== 'recorded' ? 'Reviewing' : (words[phase] ?? phase);
  $('#browserState').innerHTML = mark(status, status === 'Live' ? 'live' : phase === 'error' ? 'bad' : '');
  const controlKey = phase + moving + Boolean(frame);
  if ($('#browserControls').dataset.key !== controlKey) {
    $('#browserControls').innerHTML =
      (recording ? btn('game-live', 'Return to live', 'back') : '') +
      controls(phase) +
      (model.frame
        ? btn('game-results', 'Results', 'bars') +
          btn('game-review', 'Review', 'review') +
          ib('game-export', 'Download run log', 'download')
        : '');
    $('#browserControls').dataset.key = controlKey;
  }
  if (!frame) {
    $('#browserActivity').replaceChildren();
    $('#browserPosition').textContent = '0 / 0';
    $('#gameSeek').max = 1;
    $('#gameSeek').value = 0;
    $('#gameSeek').disabled = true;
    $('#browserID').textContent = meta.mode + ' · SHA-256 ' + meta.gameHash.slice(0, 12);
    $('#browserStage').innerHTML = empty(
      problem
        ? 'The live test stopped'
        : phase === 'idle'
          ? 'Ready for ' + meta.count + ' browser sessions'
          : 'Opening browser sessions',
      problem || meta.question
    );
    $('#browserSummary').innerHTML = `<p>${esc(meta.mode)} · Isolated browser sessions.</p>
      <p>Only the selected standalone file loads. Local evidence includes browser captures, state, observed events and real keyboard or pointer inputs.</p>`;
    return;
  }
  if (problem) $('#browserError').textContent = problem;
  if (focus != null && !rows[focus]) focus = null;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const signature = n + '-' + focus + '-' + manifest.id;
  const el = $('#browserStage');
  if (el.dataset.signature !== signature || !el.querySelector('img')) {
    el.dataset.signature = signature;
    el.innerHTML =
      focus == null
        ? `<section class="wall" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">${rows.map(tile).join('')}</section>`
        : full(rows[focus]);
  } else if (focus == null) {
    $$('.browser-lane').forEach((node, i) => {
      const r = rows[i];
      node.querySelector('img').src = 'data:image/jpeg;base64,' + r.jpeg;
      node.querySelector('.tag').textContent = r.status;
      node.querySelector('.tag').className = 'tag ' + (r.alerts.length ? 'bad' : r.terminal ? 'ok' : '');
      node.querySelector('.decision').textContent = r.terminal ? 'Finished' : (r.plan?.goal ?? 'At start');
      node.querySelector('.lane-foot .quiet').textContent = Object.entries(r.metrics)
        .slice(0, 2)
        .map(([k, v]) => k + ' ' + num(v))
        .join(' · ');
    });
  } else {
    const r = rows[focus];
    const shadow = document.createElement('template');
    shadow.innerHTML = full(r);
    el.querySelector('img').src = 'data:image/jpeg;base64,' + r.jpeg;
    el.querySelector('.telemetry').innerHTML = shadow.content.querySelector('.telemetry').innerHTML;
    el.querySelector('.tag').textContent = r.status;
  }
  const watched = focus == null ? rows : [rows[focus]];
  const fields = numberKeys(watched);
  $('#browserSummary').innerHTML =
    `<div class="panel-title"><h2>${icon('pulse')} ${focus == null ? 'Pilot means' : 'Pilot metrics'}</h2>
    <small>${rows.filter((r) => r.terminal).length} / ${n} ended</small></div>
    <div class="browser-stats">${fields
      .map((k) => {
        const vs = watched.map((l) => l.metrics[k]).filter(Number.isFinite);
        return `<div><small>${esc(k)}</small><b>${num(mean(vs), 2)}</b></div>`;
      })
      .join('')}</div>`;
  $('#browserActivity').innerHTML = watched
    .map(
      (l) => `<button class="event" data-do="game-focus:${l.id}"><span class="ev-copy">
    <strong>${esc(l.name)}</strong> ${esc(l.plan?.goal || 'Ready')}<small>${esc(l.plan?.reason || l.status)}</small>
    ${l.alerts.length ? `<small class="bad">${esc(l.alerts.join(' · '))}</small>` : ''}
    ${l.events.length ? `<small class="good">${esc(l.events.map((e) => e.type ?? e.kind ?? 'event').join(' · '))}</small>` : ''}
    </span></button>`
    )
    .join('');
  $('#browserPosition').textContent = frame.index + ' / ' + latest;
  $('#gameSeek').max = latest;
  $('#gameSeek').value = frame.index;
  $('#gameSeek').disabled = latest < 1;
  $('#browserID').textContent =
    'Run ' +
    manifest.id.slice(0, 8) +
    ' · Chrome ' +
    manifest.browser +
    ' · ' +
    meta.viewport.width +
    '×' +
    meta.viewport.height;
}

async function sync(A, at = frozen) {
  if (!active) return;
  const seq = ++serial;
  clearTimeout(timer);
  let repeat = false;
  try {
    const q =
      at != null
        ? '?at=' + at
        : model?.frame
          ? '?since=' + model.frame.index + '&run=' + model.manifest.id
          : '';
    const data = await api(endpoint('live', q));
    if (!active || seq !== serial) return;
    const changed =
      data.frame !== undefined || data.phase !== model?.phase || data.latest !== model?.latest;
    model = { ...model, ...data };
    if (changed) paint();
    repeat = busy(data.phase) || data.phase === 'closing' || moving;
    if (moving) {
      if (model.frame.index >= model.latest) {
        moving = false;
        paint();
        repeat = false;
      } else frozen = model.frame.index + 1;
    }
  } catch (e) {
    if (active && seq === serial) toast(e.message, true);
  } finally {
    if (repeat && active && seq === serial)
      timer = setTimeout(() => sync(A), moving ? Math.max(24, model.manifest.stepMs) : 112);
  }
}

export async function render(app, A) {
  const meta = info.game;
  if (meta.paired) {
    const paired = await import('./game-pair.mjs');
    if (app.view === 'external') return paired.render(app, A);
    return;
  }
  active = true;
  recording = null;
  model = null;
  moving = false;
  focus = null;
  frozen = meta.archive ? 0 : null;
  app.pageCleanup = () => {
    active = false;
    serial++;
    clearTimeout(timer);
  };
  $('#main').className = 'room external-room';
  $('#main').innerHTML = `<div class="room-tools">
      <div class="title-block"><div class="hstack"><h1 id="gameTitle">${esc(meta.title)}</h1><span id="browserState"></span></div>
        <span id="browserID" class="note">${esc(meta.mode)} · SHA-256 ${esc(meta.gameHash.slice(0, 12))}</span></div>
      <div class="actions" id="browserControls"></div>
    </div><p class="inline-error" id="browserError"></p>
    <div class="body-grid">
      <div class="stage"><div id="browserStage" class="stage"></div>
        <div class="timeline">${ib('game-prev', 'Previous captured step', 'step', 'ghost small')}
          <span id="browserPosition" class="time">0 / 0</span>
          <input id="gameSeek" aria-label="Recorded browser step" type="range" min="0" max="1" value="0" disabled>
          ${ib('game-next', 'Next captured step', 'jump', 'ghost small') + btn('game-last', 'Latest', 'pulse', 'small ghost')}</div>
      </div>
      <aside class="rail">
        <section class="panel section stack" id="browserSummary"></section>
        <section class="panel stream">
          <div class="panel-head"><h2>${icon('log')} Pilot activity</h2>${btn('game-report', 'Log', 'book', 'small ghost')}</div>
          <div id="browserActivity"></div>
        </section>
      </aside>
   </div>`;
  $('#gameSeek').oninput = (e) => {
    frozen = Number(e.target.value);
    moving = false;
    sync(A);
  };
  await sync(A);
}

function openReport(report) {
  if (!report.manifest)
    return dialog(
      'Game log',
      empty('No run yet', 'Start a live test to record the browser sessions.'),
      btn('cancel', 'Close')
    );
  const rows = report.history
    .flatMap((f) => f.lanes.filter((l) => !l.heldFrame).map((l) => ({ index: f.index, ...l })))
    .reverse();
  dialog(
    'Browser game log',
    `<div class="stack"><p>${esc(report.manifest.question)}</p>
    <div class="block stack"><span class="note">Run ${esc(report.manifest.id)} · ${esc(report.manifest.mode)}</span>
      <p>${esc(report.manifest.browser)} · ${report.steps} steps recorded</p>
      <details><summary>Build and capture details</summary><pre>${esc(JSON.stringify(report.manifest, null, 2))}</pre></details></div>
     <div class="control-row"><input type="search" id="gameQuery" placeholder="Pilot, decision or game event" class="grow" aria-label="Search browser log">
     <label class="control-row"><input type="checkbox" id="eventsOnly">Events only</label></div>
     <span class="note" id="recordCount"></span><div id="browserLog"></div>
   </div>`,
    btn('game-csv', 'CSV', 'download') +
      btn('game-export', 'Run JSON', 'download') +
      btn('cancel', 'Close'),
    'wide'
  );
  let max = 70;
  function refresh() {
    const q = $('#gameQuery').value.toLowerCase();
    const matches = rows.filter(
      (l) =>
        (!$('#eventsOnly').checked || l.events.length || l.alerts.length) &&
        (!q || JSON.stringify(l).toLowerCase().includes(q))
    );
    $('#recordCount').textContent =
      matches.length + ' matching records. Select one to view the captured step.';
    $('#browserLog').innerHTML =
      matches
        .slice(0, max)
        .map(
          (l) => `<button class="event" data-do="game-jump:${l.index}-${l.id}">
      <span class="ev-copy"><strong>${esc(l.name)}</strong> · ${esc(l.plan?.goal || 'Start')}
      <small>${esc(l.plan?.reason || l.status)}</small><small>${esc(JSON.stringify(l.metrics))}</small>
      ${l.events.length ? `<small class="good">${esc(JSON.stringify(l.events))}</small>` : ''}
      ${l.alerts.length ? `<small class="bad">${esc(l.alerts.join(' '))}</small>` : ''}</span><time>#${l.index}</time></button>`
        )
        .join('') + (matches.length > max ? '<button id="gameMore">Show 70 more</button>' : '');
    if ($('#gameMore'))
      $('#gameMore').onclick = () => {
        max += 70;
        refresh();
      };
  }
  $('#gameQuery').oninput = refresh;
  $('#eventsOnly').onchange = refresh;
  refresh();
}
export async function act(cmd, arg, el, app, A) {
  if (info.game.paired) return (await import('./game-pair.mjs')).act(cmd, arg, el, app, A);
  if (cmd === 'game-history') {
    const items = await api('live/history');
    if (!active) return true;
    dialog(
      'Game recordings',
      `<div class="stack"><p>Runs saved on this computer for this exact game build. A live test continues in the background. Opening a recording reads the captured steps.</p>
      ${
        items.length
          ? items
              .map(
                (x) => `<div class="block stack">
        <div class="panel-title"><h3>${esc(when(x.created))} · ${esc(x.id.slice(0, 8))}</h3>${mark(x.status)}</div>
        <p>${esc(x.mode)} · ${esc(x.version)} · Seed ${num(x.seed)} · ${num(x.steps)} steps · ${num(x.ended)} / ${num(x.count)} ended</p>
        <div class="panel-title"><small>Policy SHA-256 ${esc(x.policy.slice(0, 12))}</small>${btn('game-open:' + x.id, 'Open recording', 'play', 'small')}</div>
      </div>`
              )
              .join('')
          : empty('No saved games yet', 'Finish a test to see it here.')
      }</div>`,
      btn('cancel', 'Close')
    );
    return true;
  }
  if (cmd === 'game-open' || cmd === 'game-live') {
    const next = cmd === 'game-open' ? arg : null;
    const data = await api(next ? 'live?at=0&recording=' + encodeURIComponent(next) : 'live');
    if (!active) return true;
    clearTimeout(timer);
    serial++;
    close();
    recording = next;
    frozen = next ? 0 : null;
    moving = false;
    focus = null;
    model = data;
    $('#browserControls').dataset.key = '';
    $('#browserError').textContent = '';
    paint();
    if (!next) await sync(A);
    return true;
  }
  if (cmd === 'bridge') {
    el.disabled = true;
    try {
      await api('live', { action: arg });
      if (arg === 'start') {
        model = null;
        focus = null;
        $('#browserError').textContent = '';
        $('#browserStage').dataset.signature = '';
      }
      frozen = null;
      moving = false;
      await sync(A);
    } finally {
      el.disabled = false;
    }
    return true;
  }
  if (!cmd.startsWith('game-')) return false;
  if (cmd === 'game-review' && model?.frame) {
    const run = model.manifest.id,
      at = model.frame.index,
      pilot = focus;
    const report = await api(endpoint('live/report'));
    if (!active || report.manifest?.id !== run || model?.manifest?.id !== run)
      throw Error('The displayed game changed. Reopen the recording.');
    reviewBrowser(report, at, pilot);
    return true;
  }
  if (['game-report', 'game-export', 'game-csv', 'game-results'].includes(cmd)) {
    const report = await api(endpoint('live/report'));
    if (cmd === 'game-report') openReport(report);
    else if (cmd === 'game-results') showResults(report);
    else if (!report.manifest) throw Error('No browser recording yet.');
    else {
      const name = 'game-' + report.manifest.id.slice(0, 8);
      if (cmd === 'game-csv') {
        const rows = report.history.flatMap((f) =>
          f.lanes
            .filter((l) => !l.heldFrame)
            .map((l) => ({
              step: f.index,
              agent: l.id,
              seed: l.seed,
              name: l.name,
              ms: l.ms,
              goal: l.plan?.goal,
              reason: l.plan?.reason,
              input: l.plan,
              metrics: l.metrics,
              events: l.events,
              alerts: l.alerts,
              terminal: l.terminal,
            }))
        );
        saveBlob(name + '.csv', csv(rows), 'text/csv');
      } else saveBlob(name + '.json', JSON.stringify(report));
    }
    return true;
  }
  if (!model?.frame) return true;
  if (cmd === 'game-focus' || cmd === 'game-back') {
    focus = cmd === 'game-focus' ? Number(arg) : null;
    paint();
    return true;
  }
  if (cmd === 'game-state') {
    const { jpeg, ...evidence } = model.frame.lanes[focus];
    dialog(
      'Captured state · step ' + evidence.step,
      `<pre style="max-height:65vh">${esc(JSON.stringify(evidence, null, 2))}</pre>`,
      btn('cancel', 'Done'),
      'wide'
    );
    return true;
  }
  if (cmd === 'game-play') {
    moving = !moving;
    if (!moving) {
      serial++;
      clearTimeout(timer);
      frozen = model.frame.index;
      paint();
      return true;
    }
    frozen = model.frame.index >= model.latest ? 0 : model.frame.index + 1;
  } else moving = false;
  if (cmd === 'game-prev') frozen = Math.max(0, model.frame.index - 1);
  if (cmd === 'game-next') frozen = Math.min(model.latest, model.frame.index + 1);
  if (cmd === 'game-last') frozen = null;
  if (cmd === 'game-jump') {
    const [step, id] = arg.split('-').map(Number);
    frozen = step;
    focus = id;
    close();
  }
  await sync(A);
  paint();
  return true;
}

function showResults(report) {
  const final = report.history.at(-1);
  if (!final)
    return dialog(
      'Browser results',
      empty('No frames recorded', 'Start a test to see results.'),
      btn('cancel', 'Close')
    );
  const lanes = final.lanes,
    fields = numberKeys(lanes);
  const observations = report.history.flatMap((frame) => frame.lanes.filter((l) => !l.heldFrame));
  const alerts = observations.flatMap((l) => l.alerts.map((message) => ({ l, message })));
  const samples = report.history
    .slice(1)
    .map((x) => x.wallMs)
    .sort((a, b) => a - b);
  const percentile = (q) =>
    samples.length ? num(samples[Math.ceil(samples.length * q) - 1], 0) + ' ms' : '—';
  const cohorts = [...new Set(lanes.map((l) => l.audience || l.lens || 'Unassigned'))];
  const aggregate = cohorts.map((key) => {
    const selected = lanes.filter((l) => (l.audience || l.lens || 'Unassigned') === key);
    return {
      key,
      count: selected.length,
      values: fields.map((k) => mean(selected.map((l) => l.metrics[k]).filter(Number.isFinite))),
    };
  });
  const headers = fields.map((k) => '<th>' + esc(k) + '</th>').join('');
  const cell = (v) => '<td>' + num(v, 2) + '</td>';
  dialog(
    'Browser results',
    `<div class="stack">
   <h3>${esc(report.manifest.title)} · ${esc(report.status)}</h3>
   <p>${esc(report.manifest.question)}</p>
   <div class="group three">
     ${[
       ['Active samples', num(observations.length, 0)],
       ['Pilots ended', lanes.filter((l) => l.terminal).length + ' / ' + lanes.length],
       ['Alert instances', alerts.length],
     ]
       .map(([title, v]) => `<div class="block"><small>${title}</small><h2>${v}</h2></div>`)
       .join('')}
   </div>
   <h3>Per pilot</h3>
   <div class="table-wrap"><table><thead><tr><th>Open step</th><th>State</th><th>Seed</th><th>Simulated</th>${headers}</tr></thead>
     <tbody>${lanes
       .map(
         (
           l
         ) => `<tr><td>${btn('game-jump:' + l.step + '-' + l.id, l.name + ' #' + l.step, 'eye', 'small')}</td>
       <td>${esc(l.status)}</td>${cell(l.seed)}<td>${num(l.ms / 1000, 2)}s</td>${fields.map((k) => cell(l.metrics[k])).join('')}</tr>`
       )
       .join('')}
     </tbody></table></div>
   <h3>Means by assignment</h3>
   <div class="table-wrap"><table><thead><tr><th>Group</th><th>N</th>${headers}</tr></thead>
     <tbody>${aggregate.map((g) => `<tr><td>${esc(g.key)}</td>${cell(g.count)}${g.values.map(cell).join('')}</tr>`).join('')}
     </tbody></table></div>
   <p>Groups are defined in the pilot module. A terminal state may be a win or a loss. Unfinished pilots remain in the table.</p>
   <details><summary>Capture timing and evidence</summary>
     <p>Wall time per capture round · p50 ${percentile(0.5)}, p95 ${percentile(0.95)}, p99 ${percentile(0.99)}. These times include browser input and capture. Use separate game instrumentation to measure frame pacing or input latency.</p>
     <pre>${esc(JSON.stringify(report.manifest, null, 2))}</pre>
   </details>
   ${alerts
     .slice(0, 30)
     .map(({ l, message }) =>
       btn('game-jump:' + l.step + '-' + l.id, l.name + ' · ' + message, 'flag', 'small')
     )
     .join('')}
   </div>`,
    btn('game-csv', 'CSV', 'download') + btn('game-export', 'JSON', 'download') + btn('cancel', 'Close'),
    'wide'
  );
}
