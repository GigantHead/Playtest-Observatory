import { readdir, readFile, lstat } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { validateMix, check } from '../web/engine/population.mjs';
import { studyPlayers } from './study-players.mjs';

const validId = (id) => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
export function manager({ game, pilot, runs, info, free }) {
  let state = { phase: 'idle' },
    abort,
    progress,
    watch;
  const active = () => ['running', 'stopping'].includes(state.phase);
  const view = () => ({ ...state, current: watch?.() });
  async function read(id) {
    check(validId(id), 'cohort id');
    const r = JSON.parse(await readFile(join(runs, id, 'summary.json'), 'utf8'));
    const m = info();
    check(
      r.schema === 'the-gauntlet/cohort/1' &&
        r.completed &&
        r.source === 'simulation' &&
        r.gameHash === m.gameHash &&
        r.policyHash === m.policyHash &&
        r.modelHash === m.personas.modelHash,
      'cohort version'
    );
    return r;
  }
  async function players(id) {
    check(validId(id), 'cohort id');
    const folder = join(runs, id);
    check((await lstat(folder)).isDirectory(), 'study directory');
    const summary = await read(id);
    return { id, players: await studyPlayers(folder, summary) };
  }
  async function list() {
    let dirs;
    try {
      dirs = await readdir(runs, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
    const items = [];
    for (const d of dirs) {
      if (!d.isDirectory() || !validId(d.name)) continue;
      try {
        const r = await read(d.name);
        items.push({
          id: d.name,
          name: r.config.name,
          count: r.profiles,
          matched: !!r.matched,
          completed: r.completed,
        });
      } catch {
        /* Omit unfinished, broken or incompatible studies. */
      }
    }
    return items.sort((a, b) => String(b.completed).localeCompare(String(a.completed)));
  }
  function stop() {
    if (state.phase === 'running') {
      state.phase = 'stopping';
      abort.abort();
    }
  }
  async function control({ action, mix, matched }) {
    if (action === 'stop') {
      check(active(), 'cohort state');
      stop();
      return view();
    }
    check(
      action === 'start' && !active() && free(),
      'cohort start. Finish the active test before starting another'
    );
    check(typeof matched === 'boolean', 'comparison');
    const audience = validateMix(mix, info().personas.limit);
    state = {
      phase: 'running',
      name: audience.name,
      matched,
      total: audience.pool || audience.count,
      done: 0,
    };
    abort = new AbortController();
    progress = (async () => {
      try {
        const { runCohort } = await import('../tools/cohort.mjs');
        const { folder } = await runCohort(
          { game, pilot, runs, matched, audience, expected: info(), signal: abort.signal },
          (p) => {
            state.done = p.done || 0;
          },
          (fn) => {
            watch = fn;
          }
        );
        state = { ...state, phase: 'complete', id: basename(folder) };
      } catch {
        state = { ...state, phase: abort.signal.aborted ? 'stopped' : 'error' };
      } finally {
        watch = null;
      }
    })();
    return view();
  }
  return {
    active,
    view,
    control,
    read,
    players,
    list,
    close: async () => {
      stop();
      await progress;
    },
  };
}
