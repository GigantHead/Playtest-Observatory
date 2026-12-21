// Compare two independently driven builds. Both pilots get the same task, never the other side's decisions.
import { isDeepStrictEqual as equal } from 'node:util';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { archivedGame, openGame } from './bridge.mjs';

const check = (ok, message) => {
  if (!ok) throw Error(message);
};
const same = (a, b, keys) => keys.every((k) => equal(a?.[k], b?.[k]));
const fields = ['state', 'input', 'metrics', 'events', 'outcome', 'alerts', 'clock', 'explanation'];
const identity = ['id', 'seed', 'name', 'lens', 'audience'];
const conditions = ['policyHash', 'seed', 'count', 'viewport', 'stepMs', 'steps', 'mode', 'browser'];
const hash = (m) => ({
  id: m.id,
  gameHash: m.gameHash,
  policyHash: m.policyHash,
  browser: m.browser,
  revision: m.revision,
  created: m.created,
  count: m.count,
  seed: m.seed,
  viewport: m.viewport,
  stepMs: m.stepMs,
  steps: m.steps,
  mode: m.mode,
});
export function matching(a, b) {
  const mismatch = conditions.find((key) => !equal(a[key], b[key]));
  check(!mismatch, 'Matching recordings required. Different ' + mismatch + '.');
  check(
    Number.isInteger(a.count) &&
      a.count >= 1 &&
      a.count <= 12 &&
      Number.isInteger(a.steps) &&
      a.steps > 0 &&
      a.steps <= 2400 &&
      Number.isSafeInteger(a.seed) &&
      a.seed >= 0 &&
      a.seed <= 2147483647 &&
      typeof a.mode === 'string' &&
      a.mode.length > 0 &&
      Number.isFinite(a.stepMs) &&
      a.stepMs >= 1 &&
      a.stepMs <= 2000 &&
      Number.isInteger(a.viewport?.width) &&
      Number.isInteger(a.viewport?.height) &&
      /^[a-f0-9]{64}$/.test(a.policyHash),
    'Invalid paired settings.'
  );
}
export function changes(a, b) {
  const flags = {
    state: !equal(a.state, b.state),
    input: !same(a.plan, b.plan, ['hold', 'tap', 'clicks']),
    metrics: !equal(a.metrics, b.metrics),
    events: !equal(a.events, b.events),
    outcome: !same(a, b, ['status', 'terminal']),
    alerts: !equal(a.alerts, b.alerts),
    clock: a.ms !== b.ms || a.plan?.ms !== b.plan?.ms,
    explanation: !same(a.plan, b.plan, ['goal', 'reason']),
  };
  return fields.filter((k) => flags[k]);
}
const tally = (p) => ({
  id: p.id,
  name: p.name,
  lens: p.lens,
  audience: p.audience,
  seed: p.seed,
  shared: 0,
  differing: 0,
  first: Object.fromEntries(fields.map((k) => [k, null])),
  alerts: [0, 0],
  events: [0, 0],
  last: [null, null],
});

function add(row, t, x, y, previous) {
  const lanes = [x, y];
  for (const [side, lane] of lanes.entries()) {
    check(
      same(row, lane, identity) && typeof lane.audience === 'string' && typeof lane.lens === 'string',
      'Pilot assignments or seeds differ within a matched pair.'
    );
    const prev = row.last[side];
    if (prev?.terminal) {
      check(equal(lane, previous[side].lanes[row.id]), 'Invalid terminal hold.');
      continue;
    }
    const p = lane.plan;
    check(
      lane.step === t &&
        (t === 0
          ? lane.ms === 0 && p === null
          : lane.ms >= prev.ms &&
            p &&
            Number.isFinite(p.ms) &&
            p.ms >= 1 &&
            p.ms <= 2000 &&
            [p.hold, p.tap, p.clicks].every(Array.isArray) &&
            typeof p.goal === 'string' &&
            typeof p.reason === 'string'),
      'Invalid active frame.'
    );
    check(
      lane.metrics &&
        typeof lane.metrics === 'object' &&
        !Array.isArray(lane.metrics) &&
        Object.values(lane.metrics).every(Number.isFinite),
      'Invalid metric.'
    );
    row.alerts[side] += lane.alerts.length;
    row.events[side] += lane.events.length;
    row.last[side] = {
      step: t,
      ms: lane.ms,
      status: lane.status,
      terminal: lane.terminal,
      metrics: lane.metrics,
    };
  }
  if (x.step !== t || y.step !== t) return null;
  row.shared++;
  const what = changes(x, y);
  if (what.length) row.differing++;
  for (const k of what) row.first[k] ??= t;
  return what;
}

const numbers = (rows) => [...new Set(rows.flatMap((r) => r.last.flatMap((l) => Object.keys(l.metrics))))];
function metricSummary(rows, k) {
  const values = rows
    .map((r) => r.last.map((x) => (Object.hasOwn(x.metrics, k) ? x.metrics[k] : null)))
    .filter((pair) => pair.every(Number.isFinite));
  const diffs = values.map(([a, b]) => b - a);
  const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x / xs.length, 0) : null);
  const safe = (x) => (Number.isFinite(x) ? x : null);
  return {
    key: k,
    matched: values.length,
    a: safe(mean(values.map((v) => v[0]))),
    b: safe(mean(values.map((v) => v[1]))),
    delta: safe(mean(diffs)),
    up: diffs.filter((x) => x > 0).length,
    down: diffs.filter((x) => x < 0).length,
    equal: diffs.filter((x) => !x).length,
  };
}
export function summaries(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = JSON.stringify([r.audience, r.lens]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()].map((g) => ({
    audience: g[0].audience,
    lens: g[0].lens,
    count: g.length,
    seeds: new Set(g.map((r) => r.seed)).size,
    ended: [0, 1].map((i) => g.filter((r) => r.last[i].terminal).length),
    metrics: numbers(g).map((k) => metricSummary(g, k)),
  }));
}

async function readSide(side, t) {
  const r = side.report();
  const index = Math.min(t, r.steps);
  const { frame } = await side.view(index);
  // Verify what the history says about every frame. Ended lanes hold their last screen.
  for (const l of frame.lanes) {
    const { jpeg, state, ...row } = l;
    const saved = r.history[index].lanes[l.id];
    check(
      state &&
        typeof state === 'object' &&
        equal(
          saved,
          l.step === index ? row : { ...row, heldFrame: true, events: [], alerts: [], plan: null }
        ),
      'Invalid frame and log pairing.'
    );
  }
  return frame;
}

export async function pairedGames(options) {
  const archive = Boolean(options.archive);
  const create = (file) =>
    archive ? archivedGame(file) : openGame({ ...options, paired: true, game: file });
  const sides = await Promise.all([
    create(archive ? options.archive : options.game),
    create(options.against),
  ]);
  const meta = sides.map((side) => (archive ? side.report().manifest : side.info()));
  matching(...meta);
  const [a, b] = meta;
  const config = {
    title: a.title,
    question: a.question,
    count: a.count,
    seed: a.seed,
    stepMs: a.stepMs,
    steps: a.steps,
    archive,
    paired: true,
    gameHash: a.gameHash,
    otherHash: b.gameHash,
  };
  let status = 'idle',
    problem = '',
    index = -1,
    pairs = [],
    work = null,
    run = null,
    latest = null;
  const differences = [];
  let pause = false,
    stop = false;
  const report = () => ({
    schema: 'playtest-observatory/build-pair-v1',
    id: run,
    title: a.title,
    question: a.question,
    status,
    problem,
    steps: index,
    budget: a.steps,
    sameBuild: a.gameHash === b.gameHash,
    sources: sides.map((s) => (s.report().manifest ? hash(s.report().manifest) : null)),
    pairs,
    groups: summaries(pairs),
  });
  const observe = async (t) => {
    const frames = await Promise.all(sides.map((side) => readSide(side, t)));
    const next = t === 0 ? frames[0].lanes.map(tally) : structuredClone(pairs);
    differences[t] = next.map((pair, i) => add(pair, t, frames[0].lanes[i], frames[1].lanes[i], latest));
    pairs = next;
    latest = frames;
    index = t;
  };
  if (archive) {
    const reports = sides.map((s) => s.report());
    for (const r of reports) {
      check(
        typeof r.manifest.browser === 'string' && r.manifest.browser.length > 0,
        'Missing browser version.'
      );
      check(
        r.status === 'complete' &&
          r.steps <= r.manifest.steps &&
          (r.steps === r.manifest.steps || r.history.at(-1).lanes.every((x) => x.terminal)),
        'Use completed recordings with the full test budget or all pilots finished.'
      );
    }
    run = reports.map((r) => r.manifest.id).join('.');
    for (let t = 0; t <= Math.max(...reports.map((r) => r.steps)); t++) await observe(t);
    status = 'recorded';
  }
  async function stepSide(side, action) {
    if (action === 'step' && side.report().status === 'complete') return;
    await side.control({ action });
    await side.wait();
    const r = side.report();
    check(
      ['paused', 'complete'].includes(r.status),
      r.problem || 'A browser test could not complete its step.'
    );
  }
  async function runPair(action) {
    try {
      if (action === 'start') {
        status = 'loading';
        pairs = [];
        differences.length = 0;
        latest = null;
        problem = '';
        index = -1;
        run = randomUUID();
        await Promise.all(sides.map((s) => stepSide(s, 'start')));
        matching(...sides.map((s) => s.report().manifest));
        await observe(0);
      }
      status = 'running';
      while (!stop && !pause && sides.some((s) => s.report().status !== 'complete')) {
        const start = performance.now();
        await Promise.all(sides.map((s) => stepSide(s, 'step')));
        await observe(index + 1);
        if (action === 'step') break;
        const remaining = a.stepMs - (performance.now() - start);
        if (remaining > 0 && !options.fast) await delay(remaining);
      }
      if (stop) {
        status = 'closing';
        await Promise.all(sides.map((s) => s.close()));
        status = 'stopped';
      } else status = sides.every((s) => s.report().status === 'complete') ? 'complete' : 'paused';
    } catch (e) {
      problem = String(e.message).slice(0, 300);
      await Promise.allSettled(sides.map((s) => s.close()));
      status = 'error';
    }
  }

  function control({ action }) {
    check(!archive, 'Invalid control for a recorded comparison.');
    if (action === 'start' && ['idle', 'stopped', 'complete', 'error'].includes(status)) {
      stop = pause = false;
      work = runPair(action);
    } else if (['resume', 'step'].includes(action) && status === 'paused') {
      stop = pause = false;
      work = runPair(action);
    } else if (action === 'pause' && ['loading', 'running'].includes(status)) pause = true;
    else if (action === 'stop' && ['loading', 'running', 'paused'].includes(status)) {
      stop = true;
      if (status === 'paused') work = runPair(action);
    } else throw Error('Invalid build comparison control.');
    return { status };
  }

  async function comparison(t = null, id = 0, wall = false) {
    check(Number.isInteger(id) && id >= 0 && id < a.count, 'Invalid pilot.');
    const current = run;
    if (index < 0) return { report: report(), frame: null };
    const at = t ?? index;
    check(Number.isInteger(at) && at >= 0 && at <= index, 'Invalid paired step.');
    const frames = at === index ? latest : await Promise.all(sides.map((s) => readSide(s, at)));
    check(run === current, 'This comparison was restarted. Return to live.');
    const samples = frames.map((f) => f.lanes[id]);
    const shared = samples.every((x) => x.step === at);
    const stateFields = shared
      ? [...new Set(samples.flatMap((s) => Object.keys(s.state)))]
          .filter((k) => !equal(samples[0].state[k], samples[1].state[k]))
          .slice(0, 16)
      : [];
    const tiles = wall
      ? frames.map((f) =>
          f.lanes.map(({ step, status, jpeg, metrics, terminal }) => ({
            step,
            status,
            jpeg,
            metrics,
            terminal,
          }))
        )
      : undefined;
    return {
      report: report(),
      frame: {
        index: at,
        id,
        samples,
        shared,
        changes: shared ? changes(...samples) : [],
        stateFields,
        tiles,
      },
    };
  }
  // The log is a snapshot through the last committed pair. Never count a held image as a decision.
  function trace(id) {
    check(Number.isInteger(id) && id >= 0 && id < pairs.length, 'Invalid pilot.');
    const history = sides.map((s) => s.report().history);
    const end = Math.max(...pairs[id].last.map((l) => l.step));
    const rows = Array.from({ length: end + 1 }, (_, step) => {
      const samples = history.map((h) => {
        const lane = h[step]?.lanes[id];
        if (!lane || lane.step !== step) return null;
        const { plan, events, alerts, ms, metrics, status, terminal } = lane;
        return { plan, events, alerts, ms, metrics, status, terminal };
      });
      return { step, changes: differences[step][id], samples };
    });
    return { run, id, through: index, rows };
  }
  return {
    info: () => config,
    report,
    comparison,
    trace,
    control,
    wait: () => work,
    close: async () => {
      stop = true;
      await work;
      await Promise.allSettled(sides.map((s) => s.close()));
    },
  };
}
