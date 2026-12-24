import { readdir, readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { validMoments } from '../web/engine/moments.mjs';
import { buildRoster, check, validateMix } from '../web/engine/population.mjs';
import { goals, cues } from '../web/engine/strategy.mjs';
import { boardFor } from './agent-runtime.mjs';
import { cards } from './live-cards.mjs';
import { startSignature } from './visit-check.mjs';

const uuid = (id) => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const integer = (n, max = 1e9) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const valid = (x) => check(x, 'agent study. Check the saved files and installed version');
const text = (s, n) => typeof s === 'string' && s.length <= n;
const names = ['practice', 'fresh', 'returning'];
const selectedField = (r) => ({ id: r.id, label: r.label, model: r.model || '' });
async function json(path) {
  const f = await lstat(path);
  valid(f.isFile() && f.size <= 16 * 1024 * 1024);
  return JSON.parse(await readFile(path, 'utf8'));
}
async function header(base, id, m) {
  valid(uuid(id));
  const root = join(base, 'agent-studies', id);
  valid((await lstat(root)).isDirectory());
  const h = await json(join(root, 'summary.json'));
  valid(
    h?.schema === 'the-gauntlet/agent-study/1' &&
      h.id === id &&
      h.gameHash === m.gameHash &&
      h.policyHash === m.policyHash &&
      h.modelHash === m.personas.modelHash &&
      h.stepMs === m.stepMs &&
      h.source === 'simulation' &&
      typeof h.completed === 'string' &&
      Number.isFinite(Date.parse(h.completed)) &&
      integer(h.board, 2147483647) &&
      integer(h.checks, 8) &&
      h.checks > 0 &&
      typeof h.record === 'boolean' &&
      text(h.bank, 32)
  );
  const config = validateMix(h.config);
  valid(
    config.adapt &&
      config.offset === 0 &&
      h.board !== config.seed &&
      h.profiles === (config.pool || config.count) &&
      Array.isArray(h.planners) &&
      h.planners.length >= 2 &&
      h.planners.length <= 7 &&
      h.planners[0].id === 'native' &&
      h.planners.every(
        (p) => p.remote === false && text(p.label, 54) && text(p.id, 39) && text(p.model, 150)
      ) &&
      Array.isArray(h.groups) &&
      h.groups.length === Math.ceil(h.profiles / config.count)
  );
  return {
    id,
    config,
    board: h.board,
    checks: h.checks,
    record: h.record,
    completed: h.completed,
    bank: h.bank,
    profiles: h.profiles,
    planners: h.planners.map(selectedField),
    count: h.groups.length,
  };
}
const keysFor = (h) => h.planners.flatMap((p, i) => names.map((visit) => i + '-' + visit));
function contrasts(h) {
  const result = [];
  for (let i = 0; i < h.planners.length; i++) {
    const name = (k, v) => k + '-' + v;
    if (i) for (const v of names) result.push([name(i, v), name(0, v)]);
    result.push([name(i, 'returning'), name(i, 'fresh')]);
    if (i) result.push([name(i, 'returning'), name(0, 'fresh')]);
  }
  return result;
}
function verifyVisit(visit, key, h, m, lanes, config) {
  const { manifest: run, progress, outcome: o, decisions } = visit;
  const [i, mode] = key.split('-'),
    spec = run.strategy;
  valid(
    visit.key === key &&
      visit.visit === mode &&
      visit.planner === +i &&
      uuid(o.id) &&
      o.id === run.id &&
      run.gameHash === m.gameHash &&
      run.policyHash === m.policyHash &&
      run.personas?.modelHash === m.personas.modelHash &&
      run.steps === config.steps &&
      run.stepMs === m.stepMs &&
      run.seed === config.seed &&
      same(run.personas.config, config) &&
      same(run.personas.lanes, lanes) &&
      run.count === lanes.length &&
      spec &&
      spec.remote === false &&
      same(selectedField(spec), h.planners[i]) &&
      spec.bank === h.bank &&
      spec.checks === (+i ? h.checks : 0) &&
      spec.board === (mode === 'practice' ? null : h.board) &&
      spec.prior.length === lanes.length &&
      spec.prior.every((x) => (mode === 'returning' ? x?.visits === 1 : x === null)) &&
      progress.failed === 0 &&
      progress.skipped === 0 &&
      progress.memory === { practice: 'saved', fresh: 'off', returning: 'read' }[mode] &&
      o.missed === 0 &&
      Array.isArray(o.rows) &&
      o.rows.length === lanes.length &&
      Array.isArray(decisions) &&
      o.accepted === decisions.length &&
      progress.accepted === o.accepted
  );
  const players = lanes.map((p, k) => {
    const row = o.rows[k],
      reviews = decisions.filter((d) => d.number === p.number);
    valid(
      row.number === p.number &&
        row.player === p.name &&
        row.persona === p.key &&
        row.tier === p.tier &&
        row.seed === boardFor(run, p) &&
        row.visits === Number(mode === 'returning') &&
        integer(row.step, run.steps) &&
        (row.alerts === undefined || integer(row.alerts)) &&
        (row.moments === undefined || validMoments(row.moments, row.step)) &&
        ['restarted', 'stopped', 'pending', 'unreached'].includes(row.first) &&
        integer(row.ms) &&
        [row.startSkill, row.skillGain, row.peakStrain].every(Number.isFinite) &&
        integer(row.goals) &&
        integer(row.discoveries) &&
        typeof row.metrics === 'object' &&
        row.metrics &&
        !Array.isArray(row.metrics) &&
        Object.keys(row.metrics).length <= 14 &&
        Object.values(row.metrics).every(Number.isFinite) &&
        reviews.length <= spec.checks &&
        (!spec.checks || reviews.length > 0) &&
        reviews.every(
          (d) =>
            integer(d.at, run.steps) &&
            integer(d.ms) &&
            goals.includes(d.goal) &&
            goals.includes(d.native) &&
            cues.includes(d.cue) &&
            !d.error
        )
    );
    const {
      number,
      player,
      persona,
      tier,
      seed,
      visits,
      first,
      step,
      ms,
      metrics,
      goals: changes,
      startSkill,
      skillGain,
      discoveries,
      peakStrain,
    } = row;
    return {
      number,
      player,
      persona,
      tier,
      seed,
      visits,
      first,
      step,
      ms,
      metrics,
      changes,
      startSkill,
      skillGain,
      discoveries,
      peakStrain,
      ...(row.alerts === undefined ? {} : { alerts: row.alerts }),
      ...(row.moments ? { moments: row.moments } : {}),
      checks: reviews.length,
      changed: reviews.filter((c) => c.native !== c.goal).length,
      delay: reviews.reduce((n, c) => n + c.ms, 0),
    };
  });
  valid(players.reduce((t, x) => t + x.checks, 0) === o.accepted);
  return { id: o.id, players };
}
export async function readStudy(base, id, meta) {
  const h = await header(base, id, meta);
  const comparisons = contrasts(h).map(([a, b]) => ({ a, b, rows: [] }));
  const visits = Object.fromEntries(keysFor(h).map((k) => [k, []]));
  const starting = Object.fromEntries(keysFor(h).map((k) => [k, []]));
  const ids = new Set(),
    versions = new Map();
  let browser, revision;
  for (let j = 0; j < h.count; j++) {
    const f = 'group-' + String(j + 1).padStart(4, '0') + '.json';
    const g = await json(join(base, 'agent-studies', id, f));
    const config = { ...h.config, offset: j * h.config.count },
      roster = buildRoster(config, cards).lanes;
    valid(
      g.number === j + 1 &&
        g.visits.length === Object.keys(visits).length &&
        g.comparisons.length === comparisons.length
    );
    const sample = {};
    for (const [k, key] of Object.keys(visits).entries()) {
      const v = g.visits[k],
        r = verifyVisit(v, key, h, meta, roster, config);
      const manifest = v.manifest,
        prev = versions.get(v.planner);
      if (!prev) versions.set(v.planner, manifest.strategy.fingerprint);
      browser ??= manifest.browser;
      revision ??= manifest.strategy.revision;
      valid(
        !ids.has(r.id) &&
          browser === manifest.browser &&
          revision === manifest.strategy.revision &&
          (!prev || prev === manifest.strategy.fingerprint)
      );
      starting[key].push(startSignature(manifest));
      ids.add(r.id);
      sample[key] = r;
      visits[key].push(...r.players.map((p, seat) => ({ ...p, seat, recording: h.record ? r.id : null })));
    }
    for (const c of comparisons) {
      const source = g.comparisons.find((x) => x.a === c.a && x.b === c.b);
      valid(source?.rows?.length === roster.length);
      for (const [k, row] of source.rows.entries()) {
        const x = sample[c.a].players[k],
          y = sample[c.b].players[k];
        valid(
          row.number === x.number &&
            row.seed === x.seed &&
            row.seed === y.seed &&
            row.left === x.first &&
            row.right === y.first &&
            row.shared === Math.min(x.step, y.step) &&
            integer(row.changed, row.shared) &&
            (row.changed ? integer(row.first, row.shared) && row.first > 0 : row.first === null)
        );
        c.rows.push({ changed: row.changed, shared: row.shared, first: row.first });
      }
    }
  }
  valid(Object.values(visits).every((rows) => rows.length === h.profiles));
  return {
    ...h,
    visits,
    comparisons,
    build: meta.gameHash,
    pilot: meta.policyHash,
    engine: meta.personas.modelHash,
    unsupported: meta.personas.unsupported || [],
    ...(meta.personas.highlights ? { highlights: meta.personas.highlights } : {}),
    browser,
    strategyRevision: revision,
    starting,
    fingerprints: h.planners.map((_, i) => versions.get(i)),
  };
}

export function studyManager({ base, game, pilot, catalog, info, free }) {
  let state = { phase: 'idle' },
    abort,
    job;
  const active = () => ['running', 'stopping'].includes(state.phase);
  async function list() {
    const root = join(base, 'agent-studies'),
      items = [];
    let dirs;
    try {
      dirs = await readdir(root, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
    for (const dir of dirs) {
      if (!dir.isDirectory() || !uuid(dir.name)) continue;
      try {
        const h = await header(base, dir.name, info());
        items.push({
          id: h.id,
          name: h.config.name,
          completed: h.completed,
          profiles: h.profiles,
          models: h.planners.map((p) => p.label),
          record: h.record,
        });
      } catch {
        /* Incomplete or incompatible studies remain local. */
      }
    }
    return items.sort((a, b) => b.completed.localeCompare(a.completed));
  }
  function stop() {
    if (!active()) return;
    state.phase = 'stopping';
    abort.abort();
  }
  async function act(body) {
    if (body.action === 'study-status') return { ...state };
    if (body.action === 'study-list') return list();
    if (body.action === 'study-read') return readStudy(base, body.id, info());
    if (body.action === 'study-stop') {
      stop();
      return { ...state };
    }
    check(
      body.action === 'study-start' && !active() && free(),
      'study. Finish active play before running an agent study'
    );
    const config = validateMix(body.mix, info().personas.limit);
    const { id, model = '', board, checks = 4 } = body;
    const p = catalog.list().find((p) => p.id === id);
    check(
      p?.ready &&
        !p.remote &&
        config.adapt &&
        integer(board, 2147483647) &&
        board !== config.seed &&
        integer(checks, 8) &&
        checks > 0 &&
        typeof model === 'string',
      'study options. Use local, adaptive players and a new board'
    );
    const planners = [{ id: 'scout' }];
    if (id !== 'native' && id !== 'scout') planners.push({ id, model });
    const total = (config.pool || config.count) * 3 * (planners.length + 1);
    check(body.total === total, 'session count. Review the new audience before starting');
    state = { phase: 'running', done: 0, total };
    abort = new AbortController();
    job = (async () => {
      try {
        const { study } = await import('../tools/agent-study.mjs');
        const result = await study(
          {
            game,
            pilot,
            config,
            board,
            checks,
            planners,
            runs: base,
            catalog,
            expected: info(),
            signal: abort.signal,
          },
          (progress) => {
            state.done = progress.done || 0;
            state.current = progress.key || '';
            state.group = progress.group || 1;
          }
        );
        state = { ...state, phase: 'complete', id: result.result.id };
      } catch (e) {
        state = {
          ...state,
          phase: abort.signal.aborted ? 'stopped' : 'error',
          problem: /^(Invalid |Provider |Missing )/.test(e.message)
            ? e.message.slice(0, 150)
            : 'Check the local server, game and study files.',
        };
      }
    })();
    return { ...state };
  }
  return {
    act,
    active,
    close: async () => {
      stop();
      await job;
    },
  };
}
