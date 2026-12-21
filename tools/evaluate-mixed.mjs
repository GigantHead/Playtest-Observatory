// Out-of-block comparison of two independently fitted policies against one planner.
// The cluster is a panel (one course per skill level), shared across all cells.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { noise, round, HZ, startState, course, tick, ENGINE } from '../web/engine/course.mjs';
import { settings, Session } from '../web/engine/session.mjs';
import { agents, decide } from '../web/engine/pilots.mjs';
import { mean, difference, quantile } from '../web/engine/analysis.mjs';

const builds = ['standard', 'precise', 'swift', 'rush'];
const policies = ['search', 'neural', 'adapted'];
const endpoints = ['crystals', 'completion'];
const profiles = settings().profiles;
const seen = new Set(),
  blocks = [];
for (const [start, n] of [
  [10000, 64],
  [30000, 8],
  [70000, 64],
  [93000, 256],
  [14000, 24],
  [34000, 6],
  [86000, 128],
]) {
  for (let i = 0; i < n; i++) {
    const seed = start + i * 100003;
    const ids = new Set(agents(settings({ seed })).map((a) => a.seed));
    assert.equal(ids.size, 3);
    for (const id of ids) {
      assert(!seen.has(id));
      seen.add(id);
    }
    if (start === 86000) blocks.push(seed);
  }
}

const data = {},
  matches = {};
for (const build of builds) {
  console.log('Evaluating', build);
  const results = (data[build] = {});
  const score = (matches[build] = { n: 0, neural: 0, adapted: 0 });
  for (const controller of policies) {
    results[controller] = blocks.map((seed) => {
      const rows = new Session({ seed, build, controller }, false).advance(Infinity).rows();
      const cells = {};
      for (const key of profiles) {
        const cell = rows.filter((row) => row.audience === key);
        assert.equal(cell.length, 3);
        cells[key] = {
          crystals: mean(cell.map((row) => row.crystals)),
          completion: mean(cell.map((row) => 100 * row.finished)),
        };
      }
      return cells;
    });
  }
  // Use identical teacher states and intended actions, before input slips.
  for (const seed of blocks)
    for (const a of agents(settings({ seed, build }))) {
      const s = startState(),
        level = course(a.seed, build);
      let remaining = 0,
        move = 0;
      while (!s.finished && s.t < 75 * HZ) {
        if (!s.wait && remaining === 0) {
          const target = decide(s, level, a);
          score.n++;
          for (const controller of policies.slice(1)) {
            const d = decide(s, level, { ...a, controller });
            score[controller] += +(d.intended === target.intended);
          }
          move = target.move;
          remaining = target.ticks;
        }
        tick(s, level, move);
        remaining = s.wait ? 0 : Math.max(0, remaining - 1);
      }
    }
  for (const key of policies.slice(1)) score[key + 'Pct'] = round((100 * score[key]) / score.n);
}

function estimate(metric) {
  const cells = {},
    errors = { neural: [], adapted: [] };
  for (const build of builds.slice(1))
    for (const profile of profiles) {
      const cell = (cells[build + '/' + profile] = {});
      const values = {};
      for (const controller of policies) {
        const valuesFor = (b) => data[b][controller].map((x) => x[profile][metric]);
        const before = valuesFor('standard'),
          after = valuesFor(build);
        const deltas = (values[controller] = after.map((v, i) => v - before[i]));
        cell[controller] = {
          before: round(mean(before)),
          after: round(mean(after)),
          ...difference(deltas),
        };
        if (controller !== 'search') {
          const error = deltas.map((v, i) => v - values.search[i]);
          errors[controller].push(error);
          cell[controller].error = difference(error);
        }
      }
    }
  const statistic = (indices) => {
    const result = {};
    for (const controller of ['neural', 'adapted']) {
      result[controller] = mean(
        errors[controller].map((cell) => Math.abs(mean(indices.map((i) => cell[i]))))
      );
    }
    result.change = result.adapted - result.neural;
    return result;
  };
  const raw = statistic(blocks.map((_, i) => i));
  const samples = Array.from({ length: 1000 }, (_, j) =>
    statistic(blocks.map((_, i) => Math.floor(noise(8751, j, i) * blocks.length)))
  );
  const mae = {};
  for (const key of Object.keys(raw)) {
    const xs = samples.map((x) => x[key]);
    mae[key] = { value: round(raw[key]), lo: round(quantile(xs, 0.025)), hi: round(quantile(xs, 0.975)) };
  }
  return { mae, cells };
}
const report = {
  engine: ENGINE,
  blocks,
  flights: blocks.length * 9 * builds.length * policies.length,
  matches,
};
for (const key of endpoints) {
  report[key] = estimate(key);
  console.log(key, report[key].mae, report[key].cells['rush/explore']);
}
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/mixed-results.json', JSON.stringify(report, null, 2) + '\n');
