import { api } from '../ui.mjs';
import { agents, newPlan, agentAction, startSelected, updateAgents } from './agents.mjs';
import { validationAction, validationPage } from './validation.mjs';
import { studyPage, handleStudy } from './studies.mjs';
import { comparisonAction } from './strategy-panel.mjs';
import {
  $,
  $$,
  text,
  write,
  esc,
  icon,
  act,
  tiny,
  tag,
  busy,
  modal,
  close,
  notify,
  saveBlob,
  csv,
  note,
} from './kit.mjs';
import { mixer, mixAction, updateMix } from './mixer.mjs';
import { renderRoom, paint, modelInfo, phaseName, tone } from './room.mjs';
import {
  resultPage,
  inspect,
  exportReport,
  exportRows,
  recordings,
  ledger,
  findMatch,
} from './results.mjs';
import { feedback, playerAction } from './feedback.mjs';
import { playerReview } from './players.mjs';
import { pools, poolAction } from './pools.mjs';
import { validateMix } from '../engine/population.mjs';
import { canRepeat } from '../engine/matched.mjs';

const s = {
  phase: 'idle',
  agents: [],
  plan: newPlan(),
  planning: null,
  history: [],
  meta: null,
  frame: null,
  tip: null,
  manifest: null,
  latest: 0,
  blocked: false,
  recording: null,
  pos: null,
  playing: false,
  zoom: false,
  wide: false,
  side: 'profile',
  focus: 0,
  page: '',
  seek: (step) => safe(() => seek(step)),
};
let updateTimer,
  replayTimer,
  waiting = false,
  epoch = 0,
  revision = 0;
const safe = (fn) =>
  Promise.resolve()
    .then(fn)
    .catch((e) => {
      notify(e.message, true);
      console.error(e);
    });
const marker = (key, label, id) =>
  act(key, label, id, 'navcmd', 'aria-current="' + (key === s.page ? 'page' : 'false') + '"');
function top() {
  const saved = !!s.meta.archive;
  const show = !!s.frame || ['loading', 'error', 'running'].includes(s.phase) || s.page === 'room';
  write(
    '#top',
    `<div class="identity"><span class="emblem">${icon('pin', 23)}</span><span><small>GIGANT HEAD</small><b>The Gauntlet</b></span></div>
 <nav aria-label="Persona workspace">
 ${!saved ? marker('mixer', 'Audience', 'study') : ''}
 ${s.agents.length ? (s.page === 'studies' ? act('agents', 'Agents', 'target', 'navcmd', 'aria-current="page"') : marker('agents', 'Agents', 'target')) : ''}
 ${show ? marker('room', s.recording || saved ? 'Replay' : 'Live room', 'wall') : ''}
 ${s.history.length ? marker('results', 'Results', 'bars') + act('ledger', 'Log', 'log', 'navcmd') : ''}
 ${s.hasPools ? marker('pools', 'Cohorts', 'lab') : ''}
 ${s.page === 'validation' ? act('feedback', 'Feedback', 'review', 'navcmd', 'aria-current="page"') : marker('feedback', 'Feedback', 'review')}
 </nav><div class="row links">
 ${s.page !== 'room' && busy(s.phase) ? tag(phaseName[s.phase], tone(s.phase)) : s.processing && s.page !== 'pools' ? (s.visiting ? act('study-open', 'Study running', 'pulse', 'textbtn') : tag('Cohort running', 'aqua')) : ''}
 ${!saved ? act('recordings', 'Recordings', 'archive', 'textbtn') : ''}
 <a href="/index.html" class="tiny" title="Classic dashboard" aria-label="Classic dashboard">${icon('pulse')}</a>
 ${tiny('help', 'Help and shortcuts', 'info')}</div>`
  );
}
function clear() {
  s.history = [];
  s.manifest = null;
  s.frame = null;
  s.tip = null;
  s.latest = 0;
  s.pos = null;
  s.error = '';
  s.problem = '';
  s.zoom = false;
  s.wide = false;
  s.focus = 0;
  s.side = 'profile';
  s.playing = false;
  s.pair = null;
  s.planning = null;
  s.compared = null;
  s.reviewOnline = null;
  clearTimeout(replayTimer);
  revision++;
}
function go(page) {
  if (!s.meta) return;
  if (s.meta.archive && page === 'mixer') return;
  if (page === 'results' && !s.history.length) page = 'room';
  close();
  s.playing = false;
  clearTimeout(replayTimer);
  $('#desk').oninput = null;
  if (page !== 'feedback') s.linkedPool = null;
  s.page = page;
  top();
  window.scrollTo(0, 0);
  if (page === 'mixer') mixer(s);
  if (page === 'agents') agents(s);
  if (page === 'studies') studyPage(s);
  if (page === 'validation') return validationPage(s);
  if (page === 'room') renderRoom(s);
  if (page === 'results') resultPage(s);
  if (page === 'feedback') feedback(s);
  if (page === 'pools') pools(s);
}
function redraw() {
  top();
  if (s.page === 'room') paint(s);
}
function later(ms) {
  clearTimeout(updateTimer);
  if (s.meta.archive) return;
  const key = epoch;
  updateTimer = setTimeout(async () => {
    if (key !== epoch) return;
    try {
      if (s.recording) {
        const status = await api('live/status');
        if (key !== epoch) return;
        const blocked = busy(status.phase),
          changed = s.blocked !== blocked || s.processing !== status.processing;
        s.blocked = blocked;
        s.processing = status.processing;
        s.visiting = !!status.visiting;
        if (changed) {
          if (s.page === 'mixer') updateMix(s);
          if (s.page === 'agents') updateAgents(s);
          if (s.page === 'results') resultPage(s);
          top();
        }
        later(2200);
      } else await refresh(key);
    } catch (e) {
      if (key === epoch) {
        notify('Reconnecting to local test. ' + e.message, true);
        later(2400);
      }
    }
  }, ms);
}
async function refresh(k = epoch) {
  const initial = s.manifest?.id || '';
  const data = await api('live?follow=' + (s.history.length - 1) + '&run=' + initial);
  if (k !== epoch || s.recording) return;
  const blocked = busy(data.phase);
  const replaced = initial && data.manifest?.id !== initial;
  if (replaced) {
    clear();
    close();
  }
  s.phase = data.phase;
  s.problem = data.problem;
  s.planning = data.planning || null;
  s.latest = data.latest;
  s.manifest = data.manifest;
  if (data.manifest?.personas) {
    if (
      (!initial || replaced) &&
      data.manifest?.id &&
      !['mixer', 'agents', 'studies', 'pools'].includes(s.page)
    )
      s.mix = structuredClone(data.manifest.personas.config);
    for (const f of data.delta || []) s.history[f.index] = f;
    if (data.frame) s.tip = data.frame;
    if (s.pos === null) s.frame = s.tip;
  }
  const changed = s.blocked !== blocked || s.processing !== !!data.processing;
  s.blocked = blocked;
  s.processing = !!data.processing;
  s.visiting = !!data.visiting;
  if (s.page === 'mixer' && changed) updateMix(s);
  if (s.page === 'agents' && changed) updateAgents(s);
  if (replaced && ['feedback', 'results'].includes(s.page) && !s.linkedPool) go('room');
  if (s.page === 'results' && s.history.length && changed) resultPage(s);
  if (s.page) redraw();
  later(!blocked ? 2500 : s.phase === 'paused' ? 480 : document.hidden ? 480 : 77);
}
async function control(action, mix, focus = 0, plan = null) {
  if (waiting) return;
  const k = ++epoch;
  clearTimeout(updateTimer);
  waiting = true;
  try {
    if (action === 'start') validateMix(mix, s.meta.personas.limit);
    const r = await api('live', { action, ...(mix ? { mix } : {}), ...(plan ? { plan } : {}) });
    if (action === 'start') {
      history.replaceState(null, '', location.pathname);
      clear();
      s.recording = null;
      s.status = null;
      s.mix = structuredClone(mix);
      s.focus = focus;
      s.blocked = true;
      s.phase = r.phase;
      go('room');
    } else {
      s.pos = null;
      s.frame = s.tip;
      s.playing = false;
      revision++;
      clearTimeout(replayTimer);
    }
    await refresh(k);
  } finally {
    waiting = false;
    if (!s.meta.archive) later(90);
  }
}
async function loadRecording(id) {
  if (s.meta.archive && id) return;
  const k = ++epoch;
  clearTimeout(updateTimer);
  try {
    const part = id ? '?recording=' + encodeURIComponent(id) : '';
    const [r, last, current] = await Promise.all([
      api('live/report' + part),
      api('live' + part),
      id ? api('live/status') : null,
    ]);
    if (k !== epoch) return;
    if (!r.manifest?.personas || !r.history[0]?.lanes?.[0]?.mind)
      throw Error('Choose a recording with live personas.');
    if (!s.meta.archive) s.recording = id;
    clear();
    s.blocked = current ? busy(current.phase) : false;
    s.processing = !!current?.processing;
    s.visiting = !!current?.visiting;
    s.history = r.history;
    s.manifest = r.manifest;
    s.phase = 'recorded';
    s.status = r.status;
    s.mix = structuredClone(r.manifest.personas.config);
    s.latest = r.steps;
    s.frame = last.frame;
    s.tip = s.frame;
    s.problem = r.problem;
    s.planning = r.planning || null;
    go('room');
    later(2200);
  } catch (e) {
    if (!s.meta.archive) later(100);
    throw e;
  }
}
async function session() {
  epoch++;
  clear();
  s.recording = null;
  s.status = null;
  s.phase = 'idle';
  close();
  s.page = '';
  await refresh();
  go(s.frame || busy(s.phase) || s.problem ? 'room' : 'mixer');
}
async function seek(target, play = false) {
  if (!s.frame) return;
  clearTimeout(replayTimer);
  const ver = ++revision,
    here = s.manifest.id;
  target = Math.max(0, Math.min(target, s.latest));
  s.playing = play;
  s.pos = target;
  const data = await api('live?at=' + target + (s.recording ? '&recording=' + s.recording : ''));
  if (ver !== revision || here !== data.manifest?.id) return;
  s.frame = data.frame;
  if (target >= s.latest) s.playing = false;
  paint(s);
  if (s.playing && s.page === 'room')
    replayTimer = setTimeout(
      () => safe(() => seek(target + 1, true)),
      Math.max(25, s.manifest.stepMs - 12)
    );
}
function latest() {
  s.pos = null;
  s.playing = false;
  s.frame = s.tip;
  revision++;
  clearTimeout(replayTimer);
  paint(s);
}
function guide() {
  modal(
    'Live personas',
    `<div class="stack">
 <h3>Start in Audience</h3><p>Choose a preset, give each player a relative weight and adjust their starting priorities or skill distribution. Open a portrait to set a weight for each combination. Save your mix to repeat the setup.</p>
 <p>Import a saved mix or the offline planner’s JSON for one card, the full deck or a custom grid. Only counts for concrete card cases transfer. Survey scores and anonymous answers need validation before a controller can use them.</p>
 <h3>Choose a planner</h3><p>Agents controls short-term strategy and optional cross-session memory. Scout runs on your CPU. A local server or an explicitly enabled API can supply a goal. Inspect each request in Results. Replay reads stored choices without contacting a model.</p>
 <h3>Follow a player</h3>
 <p>Select a screen for details. Expand it for a closer look. The white tick marks each starting priority. Open Changes or the log to find a decision. Scrubbing reviews the recording while live play continues. Pause stops the whole group.</p>
 <p><kbd>Space</kbd> pause / resume · <kbd>1–9</kbd> focus · <kbd>← →</kbd> inspect frames · <kbd>L</kbd> log · <kbd>Esc</kbd> all screens.</p>
 <h3>Compare and check</h3><p>Complete a run, choose Results and run its opposite mode. Then compare recordings. Decisions are reproducible model outputs. The feedback form collects voluntary human answers separately.</p>
 <p>In Cohorts, choose a completed study and Explore players. Filter for a goal, a skill level or a changed decision. Inspect a player to see their priorities and watch their original group in a new local recording.</p>
 <h3>Local data</h3><p>Game input, screenshots, decisions and state are recorded on this computer. The test continues if you leave this page. Choose Finish to close game sessions. A longer test can use hundreds of megabytes.</p>
 ${note((s.manifest || s.meta).personas.scope)}
 <a href="/index.html" class="inline">Open classic dashboard →</a>
 </div>`
  );
}
async function dispatch(command) {
  const [cmd, a, b] = command.split(':');
  const id = Number(a);
  if (cmd === 'close') return close();
  if (cmd === 'help') return guide();
  if (cmd === 'recordings') return recordings(s);
  if (cmd === 'recording') {
    await loadRecording(a);
    history.replaceState(null, '', location.pathname + '?recording=' + a);
    return;
  }
  if (cmd === 'home') {
    history.replaceState(null, '', location.pathname);
    return session();
  }
  if (cmd === 'model') return modelInfo(s);
  if (cmd === 'agents' && s.agents.length) return go('agents');
  if (cmd === 'start') return startSelected(s, control);
  if (cmd.startsWith('val-') && s.agents.length) return validationAction(s, cmd, go);
  if (cmd.startsWith('study-') && s.agents.length) return handleStudy(s, cmd, go, id, control);
  if (cmd.startsWith('agent-')) return agentAction(s, cmd, a, control);
  if (cmd.startsWith('plan-')) return comparisonAction(s, cmd, id, Number(b), control, go);
  if (cmd === 'opposite' || cmd === 'group') {
    if (
      s.manifest?.strategy ||
      !canRepeat(s.manifest, s.meta) ||
      (s.phase === 'recorded' ? s.status : s.phase) !== 'complete'
    )
      throw Error('Choose a completed run for the current controller.');
    const cfg = structuredClone(s.manifest.personas.config);
    if (cmd === 'opposite') cfg.adapt = !cfg.adapt;
    else cfg.offset += cfg.count;
    return control('start', cfg);
  }
  if (cmd === 'pause' || cmd === 'resume' || cmd === 'step') return control(cmd);
  if (cmd === 'stop')
    return modal(
      'Finish this test?',
      `<div class="stack"><p>All game windows will close. Your recording will stay available. An interrupted attempt has no retry outcome.</p><div class="row">${act('close', 'Keep watching', '', 'quiet')}${act('finish-now', 'Finish & save', 'stop', 'primary')}</div></div>`
    );
  if (cmd === 'finish-now') {
    close();
    return control('stop');
  }
  if (cmd === 'brief-mix' && !s.meta.archive) {
    go('mixer');
    return mixAction(s, 'supported');
  }
  if (['mixer', 'room', 'results', 'feedback', 'calibrate'].includes(cmd)) {
    return go(cmd === 'calibrate' ? 'feedback' : cmd);
  }
  if (cmd === 'pools' && s.hasPools) return go('pools');
  if (cmd === 'pool-feedback' && s.study && s.studyId) {
    const r = s.study,
      selected = r.adaptive || r.fixed;
    s.linkedPool = {
      id: s.studyId,
      gameHash: r.gameHash,
      title: r.title,
      personas: { config: r.config },
      mode: r.adaptive ? 'Adaptive' : 'Fixed',
      count: r.profiles,
      byGoal: selected.byGoal,
    };
    return go('feedback');
  }
  if (cmd === 'copy-pool' && s.study) {
    s.mix = validateMix(s.study.config, s.meta.personas.limit);
    return go('mixer');
  }
  if (cmd === 'ledger') return ledger(s);
  if (cmd === 'raw') return inspect(s);
  if (cmd === 'export') return exportReport(s);
  if (cmd === 'csv') return exportRows(s);
  if (cmd === 'find-match') return findMatch(s);
  if (cmd === 'compare-csv') return saveBlob('gauntlet-match.csv', csv(s.pair.rows), 'text/csv');
  if (cmd === 'jump') {
    s.focus = id;
    s.wide = false;
    s.side = 'profile';
    go('room');
    return seek(Number(b));
  }
  if (
    s.page === 'pools' &&
    ['players', 'reset-players', 'player-csv', 'players-prev', 'players-next', 'profile', 'rerun'].includes(
      cmd
    )
  )
    return playerReview(s, cmd, id, b, control);
  if (s.page === 'pools') return poolAction(s, cmd);
  if (s.page === 'feedback') return playerAction(s, cmd);
  if (s.page === 'mixer') return mixAction(s, cmd, a);
  if (s.page !== 'room' || !s.frame) return;
  if (cmd === 'latest') return latest();
  if (cmd === 'watch' || cmd === 'zoom') {
    if (!s.frame.lanes[id]) return;
    s.focus = id;
    s.side = 'profile';
    if (cmd === 'zoom') s.zoom = !s.zoom;
    if (s.wide && cmd === 'watch') s.wide = false;
    $('#side').scrollTop = 0;
    if (cmd === 'watch' && matchMedia('(max-width: 780px)').matches)
      $('#side').scrollIntoView({ block: 'start' });
  }
  if (cmd === 'unzoom') s.zoom = false;
  if (cmd === 'wide') s.wide = !s.wide;
  if (cmd === 'side') {
    s.side = a;
    $('#panelBody')._html = null;
  }
  if (cmd === 'prev' || cmd === 'next') return seek(s.frame.index + (cmd === 'prev' ? -1 : 1));
  if (cmd === 'seek') return seek(id);
  if (cmd === 'playback') {
    if (s.playing) {
      s.playing = false;
      clearTimeout(replayTimer);
      revision++;
    } else return seek(s.frame.index === s.latest ? 0 : s.frame.index + 1, true);
  }
  paint(s);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-cmd]');
  if (el && !el.disabled) safe(() => dispatch(el.dataset.cmd));
});
document.addEventListener('keydown', (e) => {
  if (
    s.page !== 'room' ||
    $('#modal').open ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.closest('input,select,textarea,button,a,summary')
  )
    return;
  const cmd =
    {
      ' ': s.phase === 'running' ? 'pause' : s.phase === 'paused' ? 'resume' : 'playback',
      l: 'ledger',
      Escape: 'unzoom',
      ArrowLeft: 'prev',
      ArrowRight: 'next',
    }[e.key] || (/^[1-9]$/.test(e.key) ? 'watch:' + (+e.key - 1) : null);
  if (cmd) {
    e.preventDefault();
    safe(() => dispatch(cmd));
  }
});
try {
  const [info, cards] = await Promise.all([api('info'), api('cards')]);
  if (!info.personas) throw Error('Open the standard launcher or choose a game with a persona controller.');
  s.hasPools = info.cohorts;
  s.agents = info.agents ?? [];
  s.cards = cards;
  s.meta = info.personas;
  s.original = structuredClone(s.meta.personas.config);
  s.mix = structuredClone(s.original);
  document.title = s.meta.title + ' · The Gauntlet';
  const query = new URLSearchParams(location.search);
  const id = query.get('recording');
  if (query.get('view') === 'agents' && s.agents.length) {
    const preset = s.agents.find((p) => p.id === query.get('planner') && !p.remote);
    if (preset) s.plan.id = preset.id;
  }
  if (s.meta.archive) await loadRecording(null);
  else if (id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) {
    try {
      await loadRecording(id);
    } catch {
      await session();
      notify('That recording is unavailable for this game. Choose another in Recordings.', true);
    }
  } else await session();
  if (s.meta.archive || s.recording) {
    const screen = Number(query.get('screen')),
      step = Number(query.get('step'));
    if (Number.isSafeInteger(screen) && screen >= 1 && screen <= s.frame.lanes.length) s.focus = screen - 1;
    if (query.has('step') && Number.isSafeInteger(step)) await seek(step);
    else paint(s);
    if (['results', 'feedback'].includes(query.get('view'))) go(query.get('view'));
    const other = query.get('compare');
    if (
      s.recording &&
      s.page === 'results' &&
      other &&
      /^[a-f0-9-]{36}$/.test(other) &&
      $('#strategyResults')
    ) {
      $('#resultEvidence').open = true;
      await dispatch('plan-list');
      const selector = $('#otherStrategy');
      if (selector && Array.from(selector.options).some((el) => el.value === other)) {
        selector.value = other;
        await dispatch('plan-match');
        if (s.compared && query.has('screen'))
          await dispatch(
            'plan-duel:' + s.focus + (query.has('step') && Number.isSafeInteger(step) ? ':' + step : '')
          );
        else $('#strategyComparison')?.scrollIntoView({ block: 'start' });
      } else notify('Choose another compatible local recording for comparison.', true);
    }
  } else if (query.get('view') === 'validation' && s.agents.length) {
    s.validationId = query.get('study');
    s.valExample = query.get('example') === '1';
    await go('validation');
  } else if (query.get('view') === 'studies' && s.agents.length) {
    s.visitId = query.get('study');
    if (query.has('pair')) s.visitPair = Number(query.get('pair'));
    go('studies');
  } else if (query.get('view') === 'agents' && s.agents.length) go('agents');
  else if (query.get('view') === 'feedback' && s.hasPools && query.get('study')) {
    try {
      const target = query.get('study');
      const data = await api('cohorts?id=' + encodeURIComponent(target));
      s.study = data;
      s.studyId = target;
      await dispatch('pool-feedback');
    } catch {
      go('pools');
      notify('That feedback study is unavailable. Choose a compatible study first.', true);
    }
  } else if (query.get('view') === 'mixer') go('mixer');
  else if (s.hasPools && query.get('view') === 'cohorts') {
    const study = query.get('study');
    if (study) {
      s.studyId = study;
      if (query.has('players'))
        s.openStudy = {
          id: study,
          filter: query.get('players') || 'all',
          player: Number(query.get('player')),
          retry: query.get('retry') === '1',
        };
    }
    go('pools');
  }
} catch (e) {
  $('#desk').innerHTML =
    `<div class="placeholder"><h1>Live personas</h1><p>${esc(e.message)}</p><a href="/index.html">Return to dashboard</a></div>`;
}
