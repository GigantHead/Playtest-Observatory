import { DEFAULT, Session, playback } from './engine/session.mjs';
import { HZ, clamp } from './engine/course.mjs';
import { renderRoom, refreshRoom } from './room.mjs';
import { $, $$, api, btn, ib, icon, esc, info, toast, dialog, close, empty } from './ui.mjs';

export const app = {
  s: new Session(),
  running: !matchMedia('(prefers-reduced-motion:reduce)').matches,
  speed: 1,
  view: 'room',
  focus: null,
  filter: 'notable',
  replay: null,
  source: null,
  live: null,
  file: null,
  dragging: false,
  saved: new Map(),
  resume: false,
  pageCleanup: null,
};
let last = performance.now(),
  accumulated = 0;
const pages = {
  room: ['Monitor', 'wall'],
  results: ['Results', 'bars'],
  experiments: ['Compare', 'lab'],
  study: ['Player study', 'study'],
  library: ['History', 'archive'],
};
function bar() {
  if (info.game) {
    pages.external = [
      info.game.paired ? 'Build comparison' : info.game.archive ? 'Recording' : 'Live game',
      'pulse',
    ];
    pages.room = ['Sky Relay', 'wall'];
  }
  const nav =
    app.view === 'external'
      ? btn('view:external', pages.external[0], pages.external[1], '', 'aria-current="page"') +
        (info.game.archive || info.game.paired ? '' : btn('game-history', 'Recordings', 'archive')) +
        btn('view:room', 'Sky Relay demo', 'wall')
      : Object.entries(pages)
          .map(([id, [title, sym]]) =>
            btn('view:' + id, title, sym, '', id === app.view ? 'aria-current="page"' : '')
          )
          .join('');
  $('#bar').innerHTML = `<div class="brand"><img src="/favicon.svg" width="36" height="36" alt="">
      <span><small>Playtesting</small>The Gauntlet</span></div>
    <nav aria-label="Primary">
    ${nav}
    ${info.personas ? '<a href="/live.html" class="persona-link">' + icon('pin') + 'Live personas</a>' : ''}
    </nav><div class="actions"><span class="online">${info.provider ? 'Reviewer ready' : 'Local mode'}</span>
      ${ib('help', 'Guide and shortcuts', 'info', 'ghost small')}
      ${app.view === 'external' ? (info.game.paired ? btn('pair-export', 'Export', 'download', 'primary') : btn('game-report', 'Game log', 'log', 'primary')) : btn('design', 'New test', 'plus', 'primary')}</div>`;
}

function showError(e) {
  console.error(e);
  const m = e?.message || 'Unable to complete this action.';
  if ($('#popup').open) {
    let zone = $('.inline-error');
    if (!zone) {
      zone = document.createElement('div');
      zone.className = 'inline-error';
      zone.setAttribute('role', 'alert');
      $('.dialog-body').prepend(zone);
    }
    zone.textContent = m;
    zone.scrollIntoView({ block: 'nearest' });
  } else toast(m, true);
}
export const guard =
  (fn) =>
  (...args) =>
    Promise.resolve()
      .then(() => fn(...args))
      .catch(showError);
function now() {
  last = performance.now();
  accumulated = 0;
}
export function render() {
  bar();
  renderRoom(app);
}
export async function go(view) {
  if (!Object.hasOwn(pages, view)) return;
  if (app.pageCleanup) {
    app.pageCleanup();
    app.pageCleanup = null;
  }
  app.resume = false;
  if (view !== app.view) {
    app.running = false;
    app.view = view;
  }
  if ($('#popup').open) close();
  bar();
  window.scrollTo(0, 0);
  if (view === 'room') {
    now();
    renderRoom(app);
    return;
  }
  $('#main').className = 'page';
  $('#main').innerHTML = empty('Loading…', '');
  const mod = await import('./' + view + '.mjs');
  if (view === app.view) await mod.render(app, actions);
}
export function begin(config = DEFAULT) {
  if (app.pageCleanup) {
    app.pageCleanup();
    app.pageCleanup = null;
  }
  const session = new Session(config);
  Object.assign(app, {
    s: session,
    running: true,
    resume: false,
    replay: null,
    source: null,
    live: null,
    file: null,
    focus: null,
    filter: 'notable',
    speed: 1,
    view: 'room',
  });
  if ($('#popup').open) close();
  now();
  render();
  window.scrollTo(0, 0);
}
export function recording() {
  return app.source ?? app.s.snapshot();
}
const recordKey = (r) => r.id + '-' + r.ticks + '-' + r.status;
export async function save(run = recording(), quiet = false) {
  if (!run.ticks) throw Error('Play at least one tick before saving.');
  const key = recordKey(run);
  if (!app.saved.has(key))
    app.saved.set(
      key,
      api('play', run)
        .then((r) => r.file)
        .catch((e) => {
          app.saved.delete(key);
          throw e;
        })
    );
  const id = await app.saved.get(key);
  if (app.s.id === run.id && app.s.t === run.ticks) app.file = id;
  if (!quiet) toast('Recording verified and saved in History.');
  return id;
}
export function openRun(run, file = null, position = 0) {
  const replay = playback(run);
  replay.verify(true);
  if (file) app.saved.set(recordKey(run), Promise.resolve(file));
  const focus = app.focus != null && app.focus < run.pilots.length ? app.focus : null;
  Object.assign(app, {
    s: replay.seek(position),
    source: run,
    replay,
    file,
    live: null,
    running: false,
    focus,
  });
  return go('room');
}
export function seek(target, keepControl = false) {
  if (!app.replay && !app.s.t) return;
  app.running = false;
  app.resume = false;
  if (!app.replay) {
    app.live = app.s;
    app.source = app.s.snapshot();
    app.replay = playback(app.source);
    app.replay.verify(true);
  }
  app.s = app.replay.seek(clamp(target, 0, app.replay.ticks));
  if (keepControl) refreshRoom(app, true);
  else renderRoom(app);
}
function toggle() {
  if (app.s.ended && !app.running) seek(0);
  app.running = !app.running;
  now();
  refreshRoom(app, true);
}
function pop() {
  if (!$('#popup').open) {
    app.resume = app.running;
    app.running = false;
    if (app.view === 'room') refreshRoom(app, true);
  }
}
function showHelp() {
  if (app.view === 'external' && info.game.paired)
    return dialog(
      'Comparing browser builds',
      `<div class="stack">
      <p>A is the first file and B is the second. The same pilot plans independently in each game. Both versions get the same assignment, starting seed and step budget. Open a pilot to compare the two screens.</p>
      <p>Jump to the first change in reported state, control input, metric or another observation. The first state can include unchanging layout data. Capture steps can represent different simulated times. The clock indicator tracks timing differences.</p>
      <p>After a pilot finishes, its last image stays visible. Comparisons of active steps exclude these holds. The results table uses each pilot’s own last active measurements, including unfinished attempts.</p>
      <p>Replays use saved samples. Exports include pilot labels, hashes and measurements. Keep unreleased game details private.</p>
    </div>`,
      btn('cancel', 'Got it', 'check', 'primary')
    );
  if (app.view === 'external')
    return dialog(
      'Browser game tests',
      `<div class="stack">
    <p>This wall shows the local game selected when the server started. Each pilot uses a separate browser session. A captured step includes game state, screen, inputs, events, goals and measurements.</p>
    <p>Open a screen for details and use the book icon to inspect the state. Select an event in Game log to revisit its captured step. Results separates per-pilot outcomes, assignment means and capture timings.</p>
    <p>${info.game.archive ? 'This is a saved recording. Playback reads the captured frames.' : 'Choose Start live test to begin. Pause and Step control the game. Leaving this view keeps the test running. Recordings lists previous runs of this exact build, including separate input reproductions.'}</p>
    <p>The Sky Relay demo has its own setup, version comparison and volunteer study. External game data stays in the local recording directory. Review any exports before sharing.</p></div>`,
      btn('cancel', 'Got it', 'check', 'primary')
    );
  dialog(
    'Using The Gauntlet',
    `<div class="stack">
    <p><b>Start with a question.</b> The initial example runs three audiences on a local arcade game. Each row shares a play preference. Each column shares a skill level and course. Use New test to change these settings or to import individual roles.</p>
    <div class="block stack"><h3>${icon('gate')} Sky Relay</h3>
    <p>Pilots steer through moving openings. Each clear is worth 100 points. Collecting an optional gold crystal adds 35. A crash restores the previous checkpoint. Amber marks on the timeline show collisions, pink marks show failed rules.</p>
    <p>Open a screen for the policy's latest observation and chosen control. The explanation describes a real rule or trajectory search. It is a simulated behavior, with no measurement of human enjoyment.</p></div>
    <p><b>Inspect.</b> Drag the timeline or select an event to replay recorded inputs. Return to run restores the original session. Leaving the monitor pauses the simulation. Completed runs save automatically in local History. Save a snapshot before starting a new run.</p>
    <p><b>Compare.</b> Test a change across matched seeds. Use Player study to collect blind choices from a person who agreed to play. Review sends nothing by default.</p>
    <p><b>Shortcuts.</b> Space plays or pauses. Left and right seek one second. L opens the log. Escape closes a dialog or returns to the wall.</p>
    <p class="note">Local files live under the server's recordings directory. Remove recordings in History and review human responses under Player study. Closing the server stops access.</p></div>`,
    btn('cancel', 'Got it', 'check', 'primary')
  );
}

const actions = { go, begin, openRun, save, recording, seek, guard, showError, pop };
async function execute(command, el) {
  const [cmd, arg] = command.split(':');
  const s = app.s;
  if (cmd === 'cancel') return close();
  if (cmd === 'view') return go(arg);
  if (cmd === 'help') {
    pop();
    return showHelp();
  }
  if (cmd === 'save') {
    const run = recording();
    await save(run);
    if (app.view === 'library') await go('library');
    return;
  }
  if (['design', 'log', 'event', 'export', 'review', 'latest', 'restart'].includes(cmd)) {
    pop();
    return (await import('./dialogs.mjs')).open(cmd, arg, app, actions);
  }
  if (app.view !== 'room') {
    const mod = await import('./' + app.view + '.mjs');
    if (await mod.act?.(cmd, arg, el, app, actions)) return;
  }
  if (cmd === 'toggle') return toggle();
  if (cmd === 'focus' || cmd === 'unfocus' || cmd === 'previous' || cmd === 'next') {
    app.focus =
      cmd === 'unfocus'
        ? null
        : cmd === 'focus'
          ? Number(arg)
          : (app.focus + (cmd === 'previous' ? -1 : 1) + s.lanes.length) % s.lanes.length;
    renderRoom(app);
    window.scrollTo(0, 0);
    return;
  }
  if (cmd === 'filter') {
    app.filter = arg;
    $$('.filter-strip button').forEach((e) => e.classList.toggle('is-active', e === el));
    $('#stream').scrollTop = 0;
    return refreshRoom(app, true);
  }
  if (cmd === 'return' && app.live) {
    Object.assign(app, { s: app.live, replay: null, source: null, live: null, running: false });
    return renderRoom(app);
  }
  if (cmd === 'last') return seek(app.replay?.ticks ?? app.s.t);
  if ($('#popup').open) return (await import('./dialogs.mjs')).act(cmd, arg, el, app, actions);
}
document.addEventListener(
  'click',
  guard(async (e) => {
    const item = e.target.closest('button[data-do]');
    if (item && !item.disabled) await execute(item.dataset.do, item);
  })
);
$('#popup').addEventListener('close', () => {
  if (app.resume && app.view === 'room' && !app.s.ended) {
    app.running = true;
    now();
    refreshRoom(app, true);
  }
  app.resume = false;
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'seek') {
    app.dragging = true;
    seek(Number(e.target.value), true);
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'speed') {
    app.speed = Number(e.target.value);
    now();
  }
  if (e.target.id === 'seek') {
    app.dragging = false;
    renderRoom(app);
  }
});
document.addEventListener('keydown', (e) => {
  if (
    app.view !== 'room' ||
    $('#popup').open ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
  )
    return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    toggle();
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    seek(app.s.t + (e.key === 'ArrowLeft' ? -HZ : HZ));
  }
  if (e.key.toLowerCase() === 'l') guard(execute)('log');
  if (e.key === 'Escape' && app.focus != null) guard(execute)('unfocus');
});
document.addEventListener('visibilitychange', now);
function frame(t) {
  if (app.running && app.view === 'room' && !$('#popup').open && !document.hidden) {
    accumulated += (clamp(t - last, 0, 180) * app.speed * HZ) / 1000;
    const steps = Math.floor(accumulated);
    accumulated -= steps;
    if (steps > 0) {
      if (app.replay) app.s = app.replay.seek(Math.min(app.replay.ticks, app.s.t + steps));
      else app.s.advance(steps);
      if (app.s.ended) {
        app.running = false;
        if (!app.replay) guard(save)(app.s.snapshot(), true);
      }
      refreshRoom(app);
    }
  }
  last = t;
  requestAnimationFrame(frame);
}
try {
  await api('info');
  if (info.game) {
    bar();
    await go('external');
  } else render();
  now();
  requestAnimationFrame(frame);
} catch (e) {
  $('#main').innerHTML = empty('Cannot connect to the local server', e.message);
  console.error(e);
}
