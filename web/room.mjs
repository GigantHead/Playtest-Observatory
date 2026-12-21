import { draw, THEMES } from './art/sky.mjs';
import { HZ, BUILDS } from './engine/course.mjs';
import { JOBS, CONTROLLERS, PROFILES, SKILLS, MOVE } from './engine/pilots.mjs';
import { summarize } from './engine/analysis.mjs';
import { $, $$, actor, badge, btn, ib, esc, icon, face, stamp, num, pct, mark, empty, set } from './ui.mjs';

const typeIcon = {
  decision: 'bolt',
  entry: 'target',
  crash: 'crash',
  gate: 'gate',
  bypass: 'coast',
  crystal: 'crystal',
  retry: 'retry',
  finish: 'flag',
  limit: 'clock',
  finding: 'flag',
};
export const typeTitle = {
  decision: 'Decisions',
  entry: 'Approaches',
  crash: 'Collisions',
  gate: 'Clears',
  bypass: 'Bypasses',
  crystal: 'Crystals',
  retry: 'Retries',
  finish: 'Finishes',
  limit: 'Timeouts',
  finding: 'Findings',
};
export const activeChip = (state) => {
  const { s, replay, running } = state;
  return replay
    ? running
      ? 'Playback'
      : 'Replay'
    : s.stopped
      ? 'Stopped'
      : s.ended
        ? 'Complete'
        : running
          ? 'Live'
          : 'Paused';
};
export function eventLine(e, s, log = false) {
  const pilot = s.lanes[e.agent].a;
  const extra =
    e.type === 'crash'
      ? ' · ' + num(e.data.margin) + ' px'
      : e.type === 'retry'
        ? ' · ' + num(e.data.ticks / HZ) + ' s'
        : '';
  return `<button type="button" class="event ${e.type}" data-do="event:${e.id}">
    <span class="event-symbol">${icon(typeIcon[e.type], 16)}</span>
    <span class="ev-copy"><strong>${pilot.name}</strong> ${esc(e.title)}${extra}
    ${log ? `<small>${e.id} · Tick ${e.t} · ${esc(typeTitle[e.type])}</small>` : ''}</span>
    <time>${stamp(e.t)}</time></button>`;
}
export function toolbar(state) {
  const { s, replay } = state,
    c = s.config;
  return `<div class="room-tools">
    <div class="title-block">
      <div class="hstack"><h1>Sky Relay</h1><span id="runState"></span>
        <span class="quiet desktop-only">${BUILDS[c.build].title}</span></div>
      <button class="target-link" data-do="design" type="button">${icon('target', 14)}
       Primary <strong>${PROFILES[c.profiles[0]].title}</strong>
       <span class="muted">·</span> ${s.lanes.length} ${s.lanes.length === 1 ? 'bot' : 'bots'}
       <span class="muted">·</span> Seed ${c.seed} ${icon('sliders', 14)}</button>
    </div>
    <div class="actions">
      ${replay && state.live ? btn('return', 'Return to run', 'back', 'small') : ''}
      <div class="bound">
        ${ib('toggle', 'Pause', 'pause', 'main-action')}
        <select class="speed" id="speed" aria-label="Playback speed">
        ${[0.25, 0.5, 1, 2, 4, 8].map((n) => `<option value="${n}" ${state.speed === n ? 'selected' : ''}>${n}×</option>`).join('')}
        </select>
        ${ib('restart', 'Restart same test', 'retry')}
      </div>
      <div class="divider"></div>
      ${ib('save', 'Save recording', 'save', 'thin-btn')}
      ${ib('export', 'Export recording', 'download', 'thin-btn')}
      ${btn('review', 'Review', 'review', 'review-btn')}
    </div>
  </div>`;
}
function miniPanel(l) {
  return `<button type="button" class="lane" data-do="focus:${l.a.id}" aria-label="Inspect ${l.a.name}, ${SKILLS[l.a.skill].title}, ${PROFILES[l.a.key].title}">
    <span class="lane-head">${actor(l.a)}${badge(l.a)}${icon('expand', 14)}</span>
    <canvas width="384" height="170" data-id="${l.a.id}" aria-label="Sky Relay game for ${l.a.name}"></canvas>
    <span class="lane-foot"><span class="move" id="arrow${l.a.id}"></span>
      <span class="decision" id="decision${l.a.id}"></span><span class="counters">
        ${icon('gate', 13)}<span id="gate${l.a.id}">0</span>
        ${icon('crystal', 13)}<span id="gem${l.a.id}">0</span></span></span>
    </button>`;
}
export function focusPanel(state) {
  const l = state.s.lanes[state.focus],
    a = l.a;
  return `<section class="zoom panel">
    <div class="lane-head">${ib('unfocus', 'All agents', 'back', 'ghost small')}${actor(a)}${badge(a)}
    <span class="quiet">${THEMES[a.theme % THEMES.length]}</span>
    <div class="spacer"></div>${ib('previous', 'Previous pilot', 'step', 'small ghost')}${ib('next', 'Next pilot', 'jump', 'small ghost')}</div>
    <canvas width="384" height="170" data-id="${a.id}" aria-label="Expanded Sky Relay game for ${a.name}"></canvas>
    <div class="telemetry">
      <div class="hstack"><h3>${icon('bolt')} Decision</h3>
        <span class="quiet">${CONTROLLERS[a.controller]} · ${JOBS[a.job]}</span>
        <div class="spacer"></div>${btn('latest', 'Inspect input', 'right', 'small ghost')}</div>
      <div class="instruments">
       <div><small>Current action</small><strong id="why"></strong><p id="rationale"></p></div>
       <div><small>Observed offset</small><b id="offset"></b></div>
       <div><small>Gate in</small><b id="eta"></b></div>
       <div><small>Score</small><b id="score"></b></div>
      </div>
    </div></section>`;
}
function sidebar(state) {
  const one = state.focus != null;
  return `<aside class="rail">
    <section class="panel snapshot">
      <div class="panel-head"><h2>${icon('pulse', 18)}${one ? state.s.lanes[state.focus].a.name + ' stats' : 'Run overview'}</h2>
        ${btn('view:results', 'Results', 'right', 'small ghost text-btn')}</div>
      <div class="quick">
        ${[
          ['pct', 'Gate success', 'gate'],
          ['crystals', 'Crystals', 'crystal'],
          ['impacts', 'Collisions', 'crash'],
          ['flags', 'Findings', 'flag'],
        ]
          .map(([id, label, i]) => `<div><span>${icon(i, 15)}${label}</span><b id="stat-${id}">—</b></div>`)
          .join('')}
      </div>
    </section>
    <section class="panel stream">
      <div class="panel-head"><h2>${icon('log', 18)}Activity</h2>
        ${btn('log', 'Full log', 'expand', 'small ghost text-btn')}</div>
      <div class="filter-strip">
        ${Object.entries({ notable: 'Highlights', decision: 'Decisions', finding: 'Findings' })
          .map(([k, v]) => btn('filter:' + k, v, '', k === state.filter ? 'is-active' : ''))
          .join('')}
      </div>
      <div id="stream"></div>
    </section>
   </aside>`;
}
export function timeline(state) {
  const end = state.replay?.ticks ?? state.s.limit;
  return `<div class="timeline">
    ${ib('toggle', 'Pause', 'pause', 'ghost small')}
    <span class="time" id="now">${stamp(state.s.t)}</span>
    <div class="scrubber"><canvas id="marks" width="1000" height="14" aria-hidden="true"></canvas>
    <input type="range" min="0" max="${end}" value="${state.s.t}" id="seek" step="1" aria-label="Review recorded time"></div>
    <span class="time quiet">${stamp(end)}</span>
    ${ib('last', 'Latest recorded tick', 'jump', 'ghost small')}
   </div>`;
}
export function renderRoom(state) {
  const s = state.s,
    n = s.lanes.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const wall = `<section class="wall" aria-label="Game views" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">
    ${s.lanes.map(miniPanel).join('')}</section>`;
  $('#main').className = 'room';
  $('#main').innerHTML = `${toolbar(state)}
    <div class="body-grid"><div class="stage">${state.focus == null ? wall : focusPanel(state)}
      ${timeline(state)}</div>${sidebar(state)}</div>`;
  state.lastPaint = -1;
  state.refs = $$('canvas[data-id]').map((canvas) => {
    const id = Number(canvas.dataset.id);
    return {
      canvas,
      id,
      arrow: $('#arrow' + id),
      label: $('#decision' + id),
      gate: $('#gate' + id),
      gem: $('#gem' + id),
    };
  });
  refreshRoom(state, true);
}

function scrub(state) {
  const s = state.s,
    end = state.replay?.ticks ?? s.limit;
  const control = $('#seek');
  if (document.activeElement !== control || !state.dragging) control.value = s.t;
  control.style.setProperty('--position', (100 * s.t) / (end || 1) + '%');
  const canvas = $('#marks'),
    c = canvas.getContext('2d');
  c.clearRect(0, 0, 1000, 14);
  c.fillStyle = '#2a3544';
  c.fillRect(0, 5, 1000, 4);
  c.fillStyle = '#85909c';
  c.fillRect(0, 5, (1000 * (state.replay?.ticks ?? s.t)) / (end || 1), 4);
  c.fillStyle = '#97edb1';
  c.fillRect(0, 5, (1000 * s.t) / (end || 1), 4);
  const all = state.source?.events ?? s.events;
  for (const e of all) {
    if (state.focus != null && e.agent !== state.focus) continue;
    if (e.type === 'finding' || e.type === 'crash') {
      c.fillStyle = e.type === 'finding' ? '#ff626f' : '#ffb360';
      c.fillRect((1000 * e.t) / (end || 1) - 1, 2, 3, 10);
    }
  }
  set('#now', stamp(s.t));
}
function updateSidebar(state, force) {
  const { s, focus, filter } = state;
  const rows = s.rows();
  const stats = summarize(focus == null ? rows : [rows[focus]]);
  set('#stat-pct', pct(stats.clearRate));
  set('#stat-crystals', stats.crystals);
  set('#stat-impacts', stats.crashes);
  set('#stat-flags', stats.findings);
  const host = $('#stream'),
    lines = [];
  for (let j = s.events.length - 1; j >= 0 && lines.length < 16; j--) {
    const e = s.events[j];
    if (focus != null && e.agent !== focus) continue;
    if (filter === 'notable' ? ['decision', 'bypass'].includes(e.type) : e.type !== filter) continue;
    lines.push(e);
  }
  const k = lines[0]?.id || 'none';
  if (host.dataset.last !== k || force) {
    if (
      !force &&
      (host.scrollTop > 3 ||
        host.contains(document.activeElement) ||
        (host.matches(':hover') && matchMedia('(hover:hover)').matches))
    )
      return;
    host.dataset.last = k;
    host.innerHTML = lines.length
      ? lines.map((e) => eventLine(e, s)).join('')
      : empty(
          filter === 'finding' ? 'No rule violations' : 'No matching events',
          filter === 'finding'
            ? 'The tested rules have not raised an alert yet.'
            : 'Advance the run to see activity.'
        );
  }
}

export function refreshRoom(state, force = false) {
  const { s, focus, running } = state;
  if (!$('#runState')) return;
  const status = activeChip(state);
  if ($('#runState').textContent !== status || force) {
    $('#runState').className = 'tag ' + status.toLowerCase();
    set('#runState', status);
    for (const el of $$('[data-do="toggle"]')) {
      el.innerHTML = icon(running ? 'pause' : 'play', el.classList.contains('small') ? 15 : 18);
      const label = running ? 'Pause' : s.ended ? 'Replay' : 'Play';
      el.setAttribute('aria-label', label);
      el.title = label + ' (Space)';
    }
  }
  if (!force && state.lastPaint === s.t) return;
  state.lastPaint = s.t;
  for (const ref of state.refs) {
    const { canvas, id, arrow, label, gate, gem } = ref;
    const l = s.lanes[id],
      d = l.decision?.data,
      finished = l.s.finished,
      wait = l.s.wait > 0;
    const timed = s.t === s.limit && !finished,
      stopped = timed || s.stopped;
    draw(canvas, l.s, l.level, l.a.theme, { stopped: timed });
    const brief = finished
      ? 'Route complete'
      : stopped
        ? 'Test ended'
        : wait
          ? 'Recovering'
          : (d?.goal ?? 'Ready for takeoff');
    const name = brief[0].toUpperCase() + brief.slice(1);
    if (focus == null) {
      const symbol = finished
        ? 'check'
        : wait
          ? 'retry'
          : stopped
            ? 'stop'
            : d
              ? ['tiltUp', 'coast', 'tiltDown'][d.move + 1]
              : 'play';
      if (arrow.dataset.symbol !== symbol) {
        arrow.dataset.symbol = symbol;
        arrow.innerHTML = icon(symbol, 14);
      }
      if (label.textContent !== name) label.textContent = name;
      if (gate.textContent !== String(l.s.gate)) gate.textContent = l.s.gate;
      if (gem.textContent !== String(l.s.gems)) gem.textContent = l.s.gems;
    } else {
      set('#why', !finished && !wait && !stopped && d ? d.label : name);
      set(
        '#rationale',
        finished
          ? 'All gates passed.'
          : wait
            ? 'Restoring the last checkpoint.'
            : (d?.rationale ?? 'Waiting for input.')
      );
      set('#offset', d ? num(d.offset) + ' px' : '—');
      set(
        '#eta',
        d && !finished && !wait ? num(Math.max(0, d.toGate - (s.t - l.decision.t + 1)) / HZ, 2) + ' s' : '—'
      );
      set('#score', num(l.s.score, 0));
    }
  }
  if (force || Math.abs(s.t - (state.lastStat ?? -10)) >= 5 || s.ended || !running) {
    state.lastStat = s.t;
    scrub(state);
    updateSidebar(state, force);
  }
}
