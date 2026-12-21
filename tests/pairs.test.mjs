import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pairedGames, changes, matching, summaries } from '../lib/paired-games.mjs';
import { pairCSV, chartData, measures, contrast, matchStep } from '../web/engine/game-pair.mjs';

const settings = {
  schema: 'playtest-observatory/browser-v1',
  count: 1,
  seed: 1,
  stepMs: 125,
  steps: 3,
  mode: 'Scripted · browser input',
  viewport: { width: 768, height: 432 },
  title: 'Delivery',
  gameHash: 'a'.repeat(64),
  policyHash: 'c'.repeat(64),
  browser: 'demo',
};
const pilot = { id: 0, name: '=Test', lens: 'Map', seed: 1, audience: 'Collector' };
const plan = { ms: 125, hold: [], tap: ['ArrowUp'], clicks: [], goal: 'Find', reason: 'Visible' };
const sample = (t, done = false) => ({
  ...pilot,
  step: t,
  ms: t * 125,
  terminal: done,
  status: done ? 'end' : 'play',
  events: done ? [{ type: 'done', step: t }] : [],
  metrics: { flowers: t },
  alerts: done ? ['sample alert'] : [],
  plan: t ? structuredClone(plan) : null,
  totals: {},
});
test('pairing requires matched settings and allows two different game files', () => {
  const a = settings,
    b = { ...a, gameHash: 'b'.repeat(64) };
  matching(a, b);
  for (const [k, v] of Object.entries({
    policyHash: 'd'.repeat(64),
    seed: 2,
    count: 2,
    stepMs: 50,
    steps: 99,
    browser: 'other',
    mode: 'replay',
    viewport: { width: 770, height: 432 },
  })) {
    assert.throws(() => matching(a, { ...b, [k]: v }), new RegExp(k));
  }
  for (const item of [
    { count: 0 },
    { seed: -1 },
    { steps: 2401 },
    { mode: '' },
    { stepMs: 0 },
    { viewport: {} },
    { policyHash: null },
  ]) {
    assert.throws(() => matching({ ...a, ...item }, { ...b, ...item }), /Invalid paired settings/);
  }
});
test('state, input, goal, clock, status and events are separate comparisons', () => {
  const t = { ...sample(1), state: { x: 5, y: 7 }, jpeg: 'A' };
  assert.deepEqual(changes(t, { ...t, state: { y: 7, x: 5 }, jpeg: 'B' }), []);
  const difference = (expected, patch) => assert.deepEqual(changes(t, { ...t, ...patch }), [expected]);
  difference('state', { state: { x: 4 } });
  difference('input', { plan: { ...plan, tap: [] } });
  difference('input', { plan: { ...plan, clicks: [{ x: 1, y: 0 }] } });
  difference('metrics', { metrics: {} });
  difference('events', { events: [{ type: 'bump' }] });
  difference('alerts', { alerts: ['missing exit'] });
  difference('outcome', { terminal: true });
  difference('outcome', { status: 'dead' });
  difference('clock', { ms: 124 });
  difference('clock', { plan: { ...plan, ms: 125.1 } });
  difference('explanation', { plan: { ...plan, goal: 'Other' } });
  difference('explanation', { plan: { ...plan, reason: 'Changed' } });
});
test('means use matched numeric observations within audience and assignment only', () => {
  const row = (a, b, seed = 1, other = {}) => ({
    ...pilot,
    seed,
    ...other,
    last: [
      { metrics: a, terminal: true },
      { metrics: b, terminal: false },
    ],
  });
  const data = [
    row({ steps: 0 }, { steps: 3, score: 7 }),
    row({ steps: 8 }, { steps: 2 }),
    row({ steps: 4 }, { steps: 4 }, 2),
    row({ steps: 7 }, {}),
    row({ score: 1 }, { score: 5 }, 1, { lens: 'Risk' }),
    row({ ['__proto__']: 9 }, { ['__proto__']: 8 }, 1, { audience: 'Speed' }),
  ];
  const groups = summaries(data);
  assert.equal(groups.length, 3);
  const g = groups[0];
  assert.equal(g.count, 4);
  assert.equal(g.seeds, 2);
  assert.deepEqual(g.ended, [4, 0]);
  assert.deepEqual(g.metrics[0], {
    key: 'steps',
    matched: 3,
    a: 4,
    b: 3,
    delta: -1,
    up: 1,
    down: 1,
    equal: 1,
  });
  assert.deepEqual(g.metrics[1], {
    key: 'score',
    matched: 0,
    a: null,
    b: null,
    delta: null,
    up: 0,
    down: 0,
    equal: 0,
  });
  assert.deepEqual(measures(data), ['steps', 'score', '__proto__']);
  assert.deepEqual(contrast(data[3], 'steps'), { a: 7, b: null, delta: null });
  assert.deepEqual(contrast(data[4], '__proto__'), { a: null, b: null, delta: null });
  assert.equal(groups[2].metrics[0].delta, -1);
});
test('plots break at missing values, stop at finish and support a constant or empty metric', () => {
  const v = (a) => (a === null ? null : { metrics: a === undefined ? {} : { k: a } });
  const rows = [
    [0, 1],
    [undefined, 1],
    [0, null],
    [2, null],
  ].map(([a, b], step) => ({ step, samples: [v(a), v(b)] }));
  const chart = chartData(rows, 'k');
  assert.deepEqual([chart.low, chart.high], [0, 2]);
  assert.deepEqual(
    chart.series.map((paths) => paths.map((path) => path.length)),
    [[1, 2], [2]]
  );
  assert.equal(chartData(rows, 'other'), null);
  assert.equal(chartData([{ samples: [v(1), v(1)] }], 'k').series[0][0][0][1], 53);
});

async function recording(t, { finish = 3, change = false, status = 'complete', mutate = () => {} } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'observatory-pair-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const manifest = { ...settings, id: randomUUID(), gameHash: (change ? 'b' : 'a').repeat(64) };
  const history = [];
  for (let step = 0; step <= finish; step++) {
    const row = sample(step, step === finish);
    const state = { terrain: change ? 'bridge' : 'wall', x: step };
    if (change && step === 1) {
      row.plan.tap = ['ArrowLeft'];
      row.metrics = { flowers: 3, visits: 1 };
    }
    if (change && step === 2) {
      row.ms += 10;
      row.plan.ms += 10;
      row.plan.reason = 'Open crossing';
    }
    const lane = { ...row, state, jpeg: '/9j/AA==' };
    const saved = structuredClone(row);
    mutate(step, lane, saved, manifest);
    const frame = { index: step, lanes: [lane] };
    await writeFile(join(dir, `frame-${String(step).padStart(5, '0')}.json`), JSON.stringify(frame));
    history.push({ index: step, lanes: [saved] });
  }
  await writeFile(join(dir, 'report.json'), JSON.stringify({ manifest, history, steps: finish, status }));
  return dir;
}

test('archive pairing derives first differences, excludes holds and keeps the two clocks', async (t) => {
  const archive = await recording(t),
    against = await recording(t, { finish: 2, change: true });
  const pair = await pairedGames({ archive, against });
  const report = pair.report(),
    p = report.pairs[0];
  assert.equal(report.status, 'recorded');
  assert.equal(report.sameBuild, false);
  assert.deepEqual(p.first, {
    state: 0,
    input: 1,
    metrics: 1,
    events: 2,
    outcome: 2,
    alerts: 2,
    clock: 2,
    explanation: 2,
  });
  assert.deepEqual([p.shared, p.differing, p.events, p.alerts], [3, 3, [1, 1], [1, 1]]);
  assert.deepEqual(
    p.last.map((s) => s.ms),
    [375, 260]
  );
  assert.deepEqual(report.groups[0].metrics[0].delta, -1);
  assert.equal(JSON.stringify(report).includes(archive), false);
  assert.doesNotMatch(JSON.stringify(report), /"jpeg"|"terrain"|"tap"/);
  const { frame } = await pair.comparison(3, 0, true);
  assert.equal(frame.shared, false);
  assert.deepEqual(
    frame.samples.map((x) => x.step),
    [3, 2]
  );
  assert.deepEqual(frame.changes, []);
  assert.equal(frame.tiles[1][0].terminal, true);
  assert.equal((await pair.comparison(1)).frame.tiles, undefined);
  assert.deepEqual((await pair.comparison(0)).frame.stateFields, ['terrain']);
  await assert.rejects(pair.comparison(4), /step/);
  await assert.rejects(pair.comparison(1, 1), /pilot/);
  assert.throws(() => pair.control({ action: 'start' }), /recorded/);
  assert.throws(() => pair.trace(-1), /pilot/);
  const trace = pair.trace(0);
  assert.equal(trace.rows.length, 4);
  assert.equal(trace.rows[3].samples[1], null);
  assert.equal(trace.rows[3].changes, null);
  assert.doesNotMatch(JSON.stringify(trace), /"jpeg"|"terrain"/);
  for (const [f, expected] of Object.entries({
    all: 4,
    different: 3,
    events: 2,
    alerts: 2,
    terminal: 2,
    input: 1,
    metrics: 1,
    single: 1,
  })) {
    assert.equal(trace.rows.filter((x) => matchStep(x, f, '')).length, expected);
  }
  assert.equal(trace.rows.filter((x) => matchStep(x, 'input', 'arrowLEFT')).length, 1);
  const csv = pairCSV(report);
  assert.match(csv, /"'=Test"/);
  assert.match(csv, /"first_input"/);
  assert.match(csv, /"flowers","3","2","-1"/);
  assert.doesNotMatch(csv, /ArrowLeft|visits|terrain/);
  p.last[1].metrics = { x: 3 };
  assert.match(pairCSV(report), /"flowers","3","",""/);
  p.last[0].metrics = p.last[1].metrics = {};
  assert.equal(pairCSV(report).trim().split('\n').length, 2);
  await pair.close();
});
test('identical archives and an immediately terminal game do not invent controls or decisions', async (t) => {
  for (const finish of [0, 3]) {
    const archive = await recording(t, { finish });
    const pair = await pairedGames({ archive, against: archive });
    assert.equal(pair.report().sameBuild, true);
    assert.equal(pair.report().pairs[0].differing, 0);
    assert.equal(pair.report().pairs[0].shared, finish + 1);
    assert.equal(pair.trace(0).rows[0].samples[0].plan, null);
    await pair.close();
  }
});
test('archives reject unfinished runs, different pilots, false holds, malformed data and inconsistent logs', async (t) => {
  const archive = await recording(t);
  for (const [name, mutate, error] of [
    ['browser', (_s, _x, _y, m) => (m.browser = 'other'), /browser/],
    [
      'seed',
      (s, x, y) => {
        if (s === 1) x.seed = y.seed = 800;
      },
      /assignments/,
    ],
    ['audience', (_s, x, y) => (x.audience = y.audience = 'other'), /assignments/],
    [
      'input',
      (s, x) => {
        if (s) x.plan.tap = [];
      },
      /pairing/,
    ],
    ['bad measure', (_s, x, y) => (x.metrics = y.metrics = { test: null }), /metric/],
    ['state', (_s, x) => delete x.state, /pairing/],
    [
      'missing input',
      (s, x, y) => {
        if (s) {
          delete x.plan.hold;
          delete y.plan.hold;
        }
      },
      /active frame/,
    ],
    [
      'resumed after terminal',
      (s, x, y) => {
        if (s === 1) x.terminal = y.terminal = true;
      },
      /terminal hold/,
    ],
    [
      'bad end',
      (s, x, y) => {
        if (s === 2) x.terminal = y.terminal = false;
      },
      /completed/,
    ],
  ]) {
    const against = await recording(t, { mutate, finish: name === 'bad end' ? 2 : 3 });
    await assert.rejects(pairedGames({ archive, against }), error, name);
  }
  const against = await recording(t, { status: 'stopped' });
  await assert.rejects(pairedGames({ archive, against }), /completed/);
});
