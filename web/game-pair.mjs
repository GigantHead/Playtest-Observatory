import {
  $,
  $$,
  api,
  btn,
  dialog,
  close,
  empty,
  mark,
  info,
  esc,
  icon,
  num,
  delta,
  set,
  opts,
  saveBlob,
} from './ui.mjs';
import { pairCSV, contrast, kinds, measures, matchStep, chartData } from './engine/game-pair.mjs';

const progress = {
  idle: 'Ready',
  loading: 'Launching',
  running: 'Live',
  closing: 'Saving',
  paused: 'Paused',
  complete: 'Complete',
  recorded: 'Recorded',
  stopped: 'Stopped',
  error: 'Error',
};
const busy = (r) => ['running', 'loading', 'closing'].includes(r.status);
const builds = ['A', 'B'];
const value = (x) => num(x, 3);
const diff = (x) => (x == null ? '—' : delta(x, 3));
const stamp = (n) => (n == null ? '—' : '#' + n);
let view = null;

function buildControls(r) {
  if (r.status === 'recorded') return '';
  if (r.status === 'paused')
    return (
      btn('pair-control:step', 'Step pilots', 'step') +
      btn('pair-control:resume', 'Resume', 'play', 'primary') +
      btn('pair-control:stop', 'Finish', 'stop')
    );
  if (busy(r))
    return r.status === 'closing'
      ? ''
      : btn('pair-control:pause', 'Pause', 'pause') + btn('pair-control:stop', 'Finish', 'stop');
  return btn(
    'pair-control:start',
    r.status === 'idle' ? 'Start paired test' : 'New paired test',
    'play',
    'primary'
  );
}
function shell() {
  const m = info.game;
  return `<div id="pairPage" class="stack">
    <div class="panel-title pair-head">
      <div><div class="control-row"><h1>${esc(m.title)}</h1><span id="pairStatus"></span></div>
        <p>${m.count} matched pilot${m.count === 1 ? '' : 's'} · Base seed ${m.seed} · Up to ${m.steps} steps · ${m.gameHash === m.otherHash ? 'Identical build control' : 'Two builds'}</p>
      </div>
      <div class="control-row" id="pairControls"></div>
    </div>
    <p id="pairProblem" class="bad" role="alert" hidden></p>
    <div id="pairEmpty">${empty('Compare two browser builds', m.question)}
      <p class="note">Each pilot uses two separate browser sessions with the same initial seed and can adapt independently. Both recordings stay on this computer.</p>
    </div>
    <section id="pairScreens" hidden><div class="stack">
      <div class="control-row pair-toolbar">
        ${btn('pair-wall', 'All pairs', 'wall', 'small')}
        <select id="pairPilot" aria-label="Compare pilot"></select>
        <label class="control-row" id="wallMeasure">Track <select id="pairTrack"></select></label>
        <span class="note" id="pairRole"></span>
        <span class="spacer"></span>
        ${btn('pair-replay', 'Play recording', 'play', 'small')}
        <select aria-label="Playback speed" id="pairRate">${opts({ 0.5: '0.5×', 1: '1×', 2: '2×', 4: '4×' }, 1)}</select>
        ${btn('pair-log', 'Decision log', 'log', 'small')}
        ${btn('pair-detail', 'Inspect data', 'book', 'small')}
      </div>
      <div id="pairedWall" hidden></div>
      <div class="pair-sides">${builds
        .map(
          (side, i) => `<article class="panel paired-game" id="game${side}">
        <div class="panel-title"><b>Build ${side} · <span class="mono">${[m.gameHash, m.otherHash][i].slice(0, 10)}</span></b>
          <span class="side-state"></span>
        </div>
        <img alt="Capture from build ${side}">
        <div class="panel-title"><b class="side-goal"></b><span class="mono side-time"></span></div>
        <small class="side-reason"></small>
        <span class="side-input mono"></span>
        <div class="control-row side-metrics"></div>
      </article>`
        )
        .join('')}</div>
      <section class="panel stack pair-nav">
        <div class="control-row">
          ${btn('pair-prev', '', 'step', 'small square', 'aria-label="Previous step"')}
          ${btn('pair-next', '', 'jump', 'small square', 'aria-label="Next step"')}
          <span id="pairPosition" class="mono"></span>
          <input type="range" id="pairSeek" min="0" max="1" value="0" aria-label="Paired step">
          ${btn('pair-last', 'Latest', 'pulse', 'small')}
        </div>
        <div class="control-row pair-jumps"><b>First difference</b>
          ${Object.entries(kinds)
            .map(([k, label]) => btn('pair-jump:' + k, label, '', 'small', 'id="jump-' + k + '"'))
            .join('')}
        </div>
        <p class="note" id="pairChanged"></p>
      </section>
      <section class="panel section stack pair-results">
        <div class="panel-title"><h2>${icon('bars')} <span id="pairResultsTitle"></span></h2>
          <div class="control-row"><label for="pairMetric">Measure</label>
            <select id="pairMetric"></select>
            ${btn('pair-csv', 'CSV', 'download', 'small')}
          </div>
        </div>
        <p>Each row uses the last active measurement on each build. The two clocks may differ. An ended pilot can have won or lost. Open a pilot to inspect its captures.</p>
        <small class="pair-scroll">Scroll across each table to see all measures.</small>
        <div class="table-wrap"><table><thead><tr><th>Pilot</th><th>Assignment · seed</th><th>Status A / B</th>
          <th>Steps A / B</th><th>A</th><th>B</th><th>B − A</th><th>First control change</th><th>First metric change</th><th>Alerts A / B</th>
        </tr></thead><tbody id="pairRows"></tbody></table></div>
        <h3>Means by audience and assignment</h3>
        <div class="table-wrap"><table><thead><tr><th>Audience · assignment</th><th>Ended A / B</th><th>Seeds</th><th>Matched / pairs</th>
          <th>A</th><th>B</th><th>B − A</th><th>Up / same / down</th></tr></thead><tbody id="pairMeans"></tbody></table></div>
        <small>Only pairs reporting this measure on both sides contribute to its means. Repeated seeds and pilots can be related. Counts describe this panel. A larger value may be worse.</small>
        <details><summary>Recording IDs and file hashes</summary><pre id="pairSources"></pre></details>
      </section>
    </div></section>
  </div>`;
}

function panel(r) {
  const wall = $('#pairedWall');
  wall.className = 'pair-wall ' + (r.pairs.length < 5 ? 'few' : '');
  wall.innerHTML = r.pairs
    .map(
      (p) => `<button class="pair-tile" type="button" data-do="pair-focus:${p.id}">
    <span class="panel-title"><b>${esc(p.name)}</b><small>${esc(p.audience)} · ${p.seed}</small></span>
    <span class="paired-film">${builds.map((s) => `<span><img alt="Build ${s} for ${esc(p.name)}"><b>${s}</b><small></small></span>`).join('')}</span>
    <span class="tile-status"></span>
  </button>`
    )
    .join('');
  $('#pairPilot').innerHTML = opts(
    r.pairs.map((p) => p.name + ' · ' + p.seed),
    view.lane
  );
  $('#pairRows').innerHTML = r.pairs
    .map(
      (p) => `<tr><td>${btn('pair-pilot:' + p.id, p.name, 'eye', 'small ghost')}</td>
    <td>${esc(p.audience)} · ${esc(p.lens)} · ${p.seed}</td>${'<td></td>'.repeat(8)}</tr>`
    )
    .join('');
  set('#pairSources', JSON.stringify(r.sources, null, 2));
}
function renderStats(r) {
  const field = $('#pairMetric');
  const available = measures(r.pairs);
  const signature = JSON.stringify(available);
  if (field.dataset.metrics !== signature) {
    field.dataset.metrics = signature;
    const selected = view.measure != null && available.includes(view.measure) ? view.measure : available[0];
    field.innerHTML = available.length
      ? opts(available, available.indexOf(selected))
      : '<option>None reported</option>';
    field.disabled = !available.length;
    $('#pairTrack').innerHTML = field.innerHTML;
    $('#pairTrack').disabled = field.disabled;
    view.measure = selected;
  }
  if (available.length) $('#pairTrack').value = field.value = String(available.indexOf(view.measure));
  set(
    '#pairResultsTitle',
    busy(r) || r.status === 'paused'
      ? 'Latest measurements'
      : r.status === 'stopped'
        ? 'Stopped comparison'
        : r.status === 'error'
          ? 'Partial comparison'
          : 'Final measurements'
  );
  const k = view.measure;
  r.pairs.forEach((p, i) => {
    const row = $('#pairRows').rows[i];
    row.classList.toggle('compared', !view.wall && view.lane === i);
    row.querySelector('button').setAttribute('aria-pressed', String(!view.wall && view.lane === i));
    const v = contrast(p, k);
    const data = [
      p.last.map((l) => l.status).join(' / '),
      p.last.map((l) => l.step).join(' / '),
      value(v.a),
      value(v.b),
      diff(v.delta),
      stamp(p.first.input),
      stamp(p.first.metrics),
      p.alerts.join(' / '),
    ];
    data.forEach((s, j) => {
      if (row.cells[j + 2].textContent !== s) row.cells[j + 2].textContent = s;
    });
  });
  $('#pairMeans').innerHTML = r.groups
    .map((g) => {
      const item = g.metrics.find((m) => m.key === k);
      return `<tr><td>${esc(g.audience)} · ${esc(g.lens)}</td><td>${g.ended.join(' / ')}</td><td>${g.seeds}</td><td>${item?.matched ?? 0} / ${g.count}</td>
      <td>${value(item?.a)}</td><td>${value(item?.b)}</td><td>${diff(item?.delta)}</td><td>${item?.matched ? [item.up, item.equal, item.down].join(' / ') : '—'}</td></tr>`;
    })
    .join('');
}
function film(r, f) {
  const tiles = $$('#pairedWall .pair-tile');
  for (const p of r.pairs) {
    const tile = tiles[p.id];
    const seen = [f.tiles[0][p.id], f.tiles[1][p.id]];
    const imgs = tile.querySelectorAll('img');
    for (const [i, l] of seen.entries()) {
      const img = imgs[i];
      const sig = r.id + '-' + p.id + '-' + l.step;
      if (img.dataset.key !== sig) {
        img.src = 'data:image/jpeg;base64,' + l.jpeg;
        img.dataset.key = sig;
      }
      img.parentElement.querySelector('small').textContent =
        l.step === f.index ? l.status : 'Held · #' + l.step;
    }
    const m = view.measure;
    const [a, b] = seen.map((l) => (Object.hasOwn(l.metrics, m) ? l.metrics[m] : null));
    const text = m == null ? '' : m + ' · ' + value(a) + ' → ' + value(b);
    tile.querySelector('.tile-status').textContent =
      text +
      (seen.some((l) => l.step < f.index)
        ? ' · held'
        : a != null && b != null && a !== b && Number.isFinite(b - a)
          ? ' · Δ ' + diff(b - a)
          : '');
  }
}

function input(l, held) {
  const p = l.plan;
  if (!p || held) return '';
  const keys = [];
  if (p.hold.length) keys.push('Hold ' + p.hold.join('+'));
  if (p.tap.length) keys.push('Tap ' + p.tap.join('+'));
  if (p.clicks.length) keys.push(p.clicks.length + ' click' + (p.clicks.length === 1 ? '' : 's'));
  return (keys.join(' · ') || 'No input') + ' · ' + value(p.ms) + ' ms';
}
function paint({ report: r, frame: f }) {
  const status = $('#pairStatus');
  const reviewing = busy(r) && view.at != null;
  status.innerHTML = mark(
    reviewing ? 'Live · reviewing a saved step' : progress[r.status],
    r.status === 'running' ? 'live' : r.status === 'error' ? 'bad' : r.status === 'complete' ? 'ok' : ''
  );
  const ctrl = $('#pairControls');
  if (ctrl.dataset.phase !== r.status) {
    ctrl.dataset.phase = r.status;
    ctrl.innerHTML = buildControls(r);
  }
  set('#pairProblem', r.problem);
  $('#pairProblem').hidden = !r.problem;
  $('#pairEmpty').hidden = Boolean(f);
  $('#pairScreens').hidden = !f;
  if (!f) {
    const h = $('#pairEmpty b');
    if (h)
      h.textContent =
        r.status === 'loading'
          ? 'Opening both builds…'
          : r.problem
            ? 'Test stopped'
            : 'Compare two browser builds';
    return;
  }
  if (view.run !== r.id) {
    view.run = r.id;
    panel(r);
  }
  const current = r.pairs[f.id];
  $('#pairedWall').hidden = !view.wall;
  $('#wallMeasure').hidden = !view.wall;
  $('.pair-sides').hidden = view.wall;
  $('.pair-jumps').hidden = view.wall;
  $('[data-do="pair-detail"]').hidden = view.wall;
  $('[data-do="pair-wall"]').hidden = view.wall || r.pairs.length < 2;
  if (view.wall && !$('#pairPilot option[value="all"]'))
    $('#pairPilot').insertAdjacentHTML('afterbegin', '<option value="all">All pairs</option>');
  if (!view.wall) $('#pairPilot option[value="all"]')?.remove();
  $('#pairPilot').value = f.id;
  set('#pairRole', current.audience + ' · ' + current.lens + ' · ' + current.shared + ' shared samples');
  f.samples.forEach((l, i) => {
    const el = $('#game' + builds[i]),
      held = l.step < f.index;
    const img = el.querySelector('img');
    const sig = r.id + '-' + l.id + '-' + l.step;
    if (img.dataset.key !== sig) {
      img.src = 'data:image/jpeg;base64,' + l.jpeg;
      img.dataset.key = sig;
    }
    el.querySelector('.side-state').innerHTML = mark(
      l.status + (held ? ' · held' : ''),
      held ? 'paused' : l.terminal ? 'ok' : ''
    );
    el.querySelector('.side-time').textContent = '#' + l.step + ' · ' + value(l.ms / 1000) + ' s';
    el.querySelector('.side-goal').textContent = held
      ? 'Last active frame'
      : l.plan?.goal || 'Opening state';
    el.querySelector('.side-reason').textContent = held
      ? 'The pilot has finished. This image adds no observation.'
      : l.plan?.reason || 'No controls yet.';
    el.querySelector('.side-input').textContent = input(l, held);
    el.querySelector('.side-metrics').innerHTML = Object.entries(l.metrics)
      .map(([k, v]) => mark(k + ' ' + value(v)))
      .join('');
  });
  const progressBar = $('#pairSeek');
  progressBar.max = Math.max(1, r.steps);
  progressBar.value = f.index;
  progressBar.disabled = r.steps < 1;
  set('#pairPosition', f.index + ' / ' + r.steps);
  for (const [k, label] of Object.entries(kinds)) {
    const j = $('#jump-' + k);
    j.disabled = current.first[k] == null;
    j.classList.toggle('here', current.first[k] === f.index);
    set('#jump-' + k, label + ' ' + stamp(current.first[k]));
  }
  const controls = $('[data-do="pair-replay"]');
  if (view.play && f.index === r.steps) view.play = false;
  controls.disabled = busy(r) || r.steps < 1;
  if (controls.dataset.mode !== String(view.play)) {
    controls.dataset.mode = String(view.play);
    controls.innerHTML = view.play ? icon('pause') + ' Pause recording' : icon('play') + ' Play recording';
  }
  $('[data-do="pair-prev"]').disabled = !f.index;
  $('[data-do="pair-next"]').disabled = f.index >= r.steps;
  $('[data-do="pair-last"]').innerHTML = icon('pulse') + (reviewing ? 'Back to live' : 'Latest');
  const msg = !f.shared
    ? 'A terminal image is held. No active comparison here.'
    : !f.changes.length
      ? 'Reported observations and controls agree at this step.'
      : 'Different at this step · ' +
        f.changes.map((k) => kinds[k]).join(', ') +
        (f.stateFields.length ? ' · State fields · ' + f.stateFields.join(', ') : '');
  const first = Math.min(current.first.input ?? Infinity, current.first.clock ?? Infinity);
  const note = f.shared
    ? f.index < first
      ? ' Same control and timing history so far.'
      : ' Controls or timing have diverged.'
    : '';
  set(
    '#pairChanged',
    msg + (f.changes.length ? '.' : '') + note + ' Captures align by step. Images are for inspection only.'
  );
  renderStats(r);
  if (view.wall) {
    $('#pairPilot').value = 'all';
    set('#pairRole', 'Select a pair to compare controls, observations and outcomes.');
    set(
      '#pairChanged',
      'A on the left, B on the right. Track a measure across pilots or open one pair. A held screen repeats the last active frame.'
    );
    film(r, f);
  }
}

async function sync() {
  const v = view;
  if (!v) return;
  clearTimeout(v.timer);
  const sequence = ++v.serial;
  const route = 'live?lane=' + v.lane + (v.wall ? '&wall=1' : '') + (v.at == null ? '' : '&at=' + v.at);
  let playing = false;
  try {
    const next = await api(route);
    if (view !== v || sequence !== v.serial) return;
    if (v.run && v.run !== next.report.id && v.at != null) {
      v.at = next.report.status === 'recorded' ? 0 : null;
      v.play = false;
      return sync();
    }
    v.data = next;
    paint(next);
    playing = v.play;
  } catch (e) {
    if (view !== v || sequence !== v.serial) return;
    v.play = false;
    if (v.at != null && v.data?.report.status !== 'recorded') {
      v.at = null;
      return sync();
    }
    set('#pairProblem', e.message);
    $('#pairProblem').hidden = false;
    return;
  }
  if (playing || busy(v.data.report)) {
    const ms = playing ? Math.max(32, info.game.stepMs / Number($('#pairRate').value)) : 180;
    v.timer = setTimeout(() => {
      if (view !== v || sequence !== v.serial) return;
      if (playing) v.at = v.data.frame.index + 1;
      sync();
    }, ms);
  }
}

export async function render(app) {
  view = {
    lane: 0,
    wall: info.game.count > 1,
    serial: 0,
    run: null,
    play: false,
    at: info.game.archive ? 0 : null,
    measure: null,
  };
  const v = view;
  app.pageCleanup = () => {
    clearTimeout(v.timer);
    if (view === v) view = null;
  };
  $('#main').className = 'page';
  $('#main').innerHTML = shell();
  $('#pairSeek').oninput = (e) => {
    v.play = false;
    v.at = e.target.valueAsNumber;
    sync();
  };
  $('#pairPilot').onchange = (e) => {
    if (e.target.value === 'all') return;
    v.wall = false;
    v.lane = Number(e.target.value);
    v.play = false;
    v.at = v.data.frame.index;
    sync();
  };
  $('#pairTrack').onchange = $('#pairMetric').onchange = (e) => {
    v.measure = measures(v.data.report.pairs)[Number(e.target.value)];
    renderStats(v.data.report);
    if (v.wall && v.data.frame.tiles) film(v.data.report, v.data.frame);
  };
  await sync();
}
function details(f) {
  const evidence = f.samples.map(
    ({ jpeg, ...l }, i) => `<section><h3>Build ${builds[i]} · #${l.step}</h3>
    ${l.step === f.index ? '' : '<p>Held frame. These details refer to the last active step.</p>'}
    <pre>${esc(JSON.stringify(l, null, 2))}</pre></section>`
  );
  dialog(
    'Captured data · Step ' + f.index,
    `<div class="pair-inspect">${evidence.join('')}</div>`,
    btn('cancel', 'Done'),
    'wide'
  );
}

export async function act(cmd, arg, el) {
  if (!cmd.startsWith('pair-')) return false;
  const v = view;
  if (!v?.data) return true;
  const { frame: f, report: r } = v.data;
  if (cmd === 'pair-control') {
    el.disabled = true;
    v.play = false;
    v.at = null;
    clearTimeout(v.timer);
    v.serial++;
    try {
      await api('live', { action: arg });
    } finally {
      if (view === v) {
        el.disabled = false;
        await sync();
      }
    }
    return true;
  }
  if (cmd === 'pair-export') {
    if (!r.pairs.length)
      return dialog(
        'Build comparison',
        empty('No observations yet', 'Start the comparison to capture both versions.'),
        btn('cancel', 'Close')
      );
    const summary = structuredClone(r);
    dialog(
      'Export build comparison',
      `<div class="stack"><p>Recorded through step ${r.steps}. Both outputs include pilot labels, seeds, file hashes, measurements and recording IDs. The summary includes the study question. Neither file contains images, full game states or individual control histories.</p>
      <p>Keep unreleased game details private. Save both recording folders to reopen a comparison.</p></div>`,
      '<button id="pairDownload" type="button">Summary JSON</button><button id="pairDownloadCSV" type="button">Pilot CSV</button>' +
        btn('cancel', 'Close')
    );
    $('#pairDownload').onclick = () =>
      saveBlob('browser-comparison.json', JSON.stringify(summary, null, 2));
    $('#pairDownloadCSV').onclick = () => saveBlob('browser-comparison.csv', pairCSV(summary), 'text/csv');
    return true;
  }
  if (!f) return true;
  if (cmd === 'pair-log') {
    if (v.play) {
      v.play = false;
      v.at = f.index;
      await sync();
    }
    if (view === v) openTrace(v, r, f.id);
    return true;
  }
  if (cmd === 'pair-detail') {
    v.play = false;
    details(f);
    if (!busy(r)) {
      v.at = f.index;
      await sync();
    }
    return true;
  }
  if (cmd === 'pair-csv') {
    saveBlob('browser-comparison.csv', pairCSV(r), 'text/csv');
    return true;
  }
  if (cmd === 'pair-replay') {
    v.play = !v.play;
    v.at = v.play ? (f.index === r.steps ? 0 : f.index + 1) : f.index;
  } else {
    v.play = false;
    if (cmd === 'pair-prev') v.at = Math.max(0, f.index - 1);
    if (cmd === 'pair-next') v.at = Math.min(r.steps, f.index + 1);
    if (cmd === 'pair-last') v.at = null;
    if (cmd === 'pair-jump') v.at = r.pairs[f.id].first[arg];
    if (cmd === 'pair-wall') {
      v.wall = true;
      v.at = f.index;
    }
    if (cmd === 'pair-pilot' || cmd === 'pair-focus') {
      v.wall = false;
      v.at = f.index;
      v.lane = Number(arg);
      $('#pairScreens').scrollIntoView({ block: 'start' });
    }
  }
  await sync();
  return true;
}

function graph(rows, measure) {
  const data = chartData(rows, measure);
  if (!data) return '';
  const { low, high, series } = data;
  const curves = series.map(
    (paths, i) => `<g class="curve-${builds[i]}">
    ${paths.map((path) => (path.length > 1 ? `<polyline points="${path.map((p) => p.join(',')).join(' ')}"/>` : `<circle cx="${path[0][0]}" cy="${path[0][1]}" r="2.5"/>`)).join('')}
    </g>`
  );
  return `<div class="pair-chart">
    <div class="control-row"><b>${esc(measure)}</b><span>Range ${value(low)} to ${value(high)}</span>
      <span class="spacer"></span><b class="curve-A">A solid</b><b class="curve-B">B dashed</b></div>
    <svg viewBox="0 0 700 106" role="img" aria-label="Active values of ${esc(measure)} over all recorded steps. Exact values appear in the log.">
      <path d="M10 10H690M10 53H690M10 96H690" stroke="#293747" stroke-width="1.5" fill="none"/>
      ${curves.join('')}
    </svg>
    <div class="panel-title"><span>Step 0</span><span>All active steps</span><span>Step ${rows.length - 1}</span></div>
  </div>`;
}
function traceCell(l, i) {
  const build = `<b class="curve-${builds[i]}">${builds[i]}</b>`;
  if (!l) return `<span>${build} · Finished earlier</span>`;
  const evidence = [
    ...l.alerts,
    ...l.events.map((e) => (typeof e === 'object' && e ? (e.type ?? e.kind ?? JSON.stringify(e)) : e)),
  ].join(' · ');
  return `<span class="trace-cell">
    <span>${build} · ${esc(l.status)} · ${value(l.ms / 1000)} s</span>
    <b>${esc(l.plan?.goal || (l.plan ? 'No goal given' : 'Opening state'))}</b>
    <small>${esc(l.plan?.reason)}</small>
    <span class="mono">${esc(input(l, false))}</span>
    <small>${esc(
      Object.entries(l.metrics)
        .map(([k, v]) => k + ' ' + value(v))
        .join(' · ')
    )}</small>
    ${evidence ? `<span class="trace-events">${esc(evidence.slice(0, 180))}</span>` : ''}
  </span>`;
}
function openTrace(v, r, id) {
  const filters = {
    all: 'Every step',
    different: 'Any difference',
    input: 'Different controls',
    metrics: 'Different measures',
    events: 'With events',
    alerts: 'With alerts',
    terminal: 'Finishing step',
    single: 'One side active',
  };
  dialog(
    'Decision log',
    `<div class="stack pair-trace">
    <div class="control-row">
      <select aria-label="Pilot log" id="tracePilot">${opts(
        r.pairs.map((p) => p.name + ' · ' + p.seed),
        id
      )}</select>
      <select aria-label="Step filter" id="traceFilter">${opts(filters, 'all')}</select>
      <input id="traceSearch" type="search" placeholder="Find a key, goal or event" aria-label="Search pilot log">
    </div>
    <p id="traceTime" class="note" role="status"></p>
    <div id="traceChart"></div>
    <div class="control-row">
      <b id="traceCount"></b><span class="spacer"></span>
      <button type="button" class="small" id="tracePrev">Previous</button>
      <button type="button" class="small" id="traceNext">Next</button>
    </div>
    <div id="traceItems" class="stack"></div>
  </div>`,
    btn('cancel', 'Done'),
    'wide'
  );
  let snapshot = null,
    page = 0,
    request = 0;
  const size = 20,
    pilot = $('#tracePilot'),
    filter = $('#traceFilter'),
    search = $('#traceSearch');
  const active = () => view === v && $('#popup')?.open && pilot === $('#tracePilot');
  function renderPage() {
    if (!snapshot) return;
    const rows = snapshot.rows.filter((row) => matchStep(row, filter.value, search.value));
    const first = page * size,
      visible = rows.slice(first, first + size);
    set(
      '#traceCount',
      rows.length
        ? first + 1 + '–' + (first + visible.length) + ' of ' + rows.length + ' steps'
        : 'No matching steps'
    );
    $('#tracePrev').disabled = page === 0;
    $('#traceNext').disabled = first + size >= rows.length;
    $('#traceItems').innerHTML = visible
      .map(
        (row) => `<button type="button" class="trace-item" data-step="${row.step}">
      <span class="trace-head"><b>Step ${row.step}</b> · ${row.changes === null ? 'One side active' : row.changes.length ? row.changes.map((k) => kinds[k]).join(', ') : 'No differences'}</span>
      <span class="trace-sides">${row.samples.map(traceCell).join('')}</span>
     </button>`
      )
      .join('');
  }
  async function refresh() {
    const sequence = ++request;
    const lane = Number(pilot.value);
    set('#traceTime', 'Reading decisions…');
    snapshot = null;
    $('#traceItems').replaceChildren();
    $('#traceChart').replaceChildren();
    $('#tracePrev').disabled = $('#traceNext').disabled = true;
    set('#traceCount', '');
    try {
      const result = await api('live/trace?lane=' + lane);
      if (!active() || sequence !== request) return;
      if (r.id !== result.run) throw Error('A new test is running. Reopen the log.');
      snapshot = result;
      const pair = r.pairs[lane];
      set(
        '#traceTime',
        pair.audience +
          ' · ' +
          pair.lens +
          ' · Snapshot through step ' +
          result.through +
          '. Select a step to see both captures and inspect the full event data.'
      );
      $('#traceChart').innerHTML = graph(snapshot.rows, v.measure);
      page = 0;
      renderPage();
    } catch (e) {
      if (active() && sequence === request) set('#traceTime', e.message);
    }
  }
  pilot.onchange = refresh;
  search.oninput = filter.onchange = () => {
    page = 0;
    renderPage();
  };
  $('#tracePrev').onclick = () => {
    page--;
    renderPage();
  };
  $('#traceNext').onclick = () => {
    page++;
    renderPage();
  };
  $('#traceItems').onclick = async (e) => {
    const item = e.target.closest('[data-step]');
    if (!item || !snapshot) return;
    if (r.id !== v.data?.report.id) {
      set('#traceTime', 'The test changed. Reopen the log.');
      return;
    }
    v.wall = false;
    v.play = false;
    v.at = Number(item.dataset.step);
    v.lane = snapshot.id;
    close();
    await sync();
    if (view === v) $('#pairScreens').scrollIntoView({ block: 'start' });
  };
  refresh();
}
