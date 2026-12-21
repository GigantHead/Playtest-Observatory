// Run the fixed same-observation study documented in research/study/profile-plan.md.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { noise, round, ENGINE } from '../web/engine/course.mjs';
import { Session } from '../web/engine/session.mjs';
import { challengePair, visitDecisions } from '../web/engine/profiles.mjs';
import { decide } from '../web/engine/pilots.mjs';
import { quantile } from '../web/engine/analysis.mjs';

const models = ['neural', 'adapted', 'reflex', 'direct'];
const base = 62000,
  stride = 100003,
  repetitions = 2000;
const count = 64;
const metrics = ['commands', 'routes'];
const failures = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const zero = () => ({
  positions: 0,
  singles: 0,
  different: 0,
  ordered: 0,
  swapped: 0,
  flagged: 0,
  falseAlarms: 0,
});
const cell = () =>
  Object.fromEntries(metrics.map((m) => [m, Object.fromEntries(models.map((k) => [k, zero()]))]));
const group = () => [cell(), cell(), cell()];

function accumulate(z, a, b, x, y) {
  z.positions++;
  z.singles += Number(a === x) + Number(b === y);
  if (a !== b) {
    z.different++;
    z.ordered += Number(a === x && b === y);
    z.swapped += Number(a === y && b === x);
    z.flagged += Number(x !== y);
  } else if (x !== y) z.falseAlarms++;
}

const percentage = (v, n) => (n ? round((100 * v) / n) : null);
const stats = (z) => ({
  ...z,
  commandAgreement: percentage(z.singles, 2 * z.positions),
  correctPair: percentage(z.ordered, z.different),
  wrongOrder: percentage(z.swapped, z.different),
  recall: percentage(z.flagged, z.different),
  falsePositive: percentage(z.falseAlarms, z.positions - z.different),
});

export function aggregate(rows, modelList = models) {
  const output = {};
  for (const m of metrics) {
    const group = (output[m] = {});
    for (const k of modelList) {
      const result = zero();
      for (const row of rows) for (const field in result) result[field] += row[m][k][field];
      assert(result.different > 0);
      if (k === 'direct') assert.equal(result.ordered + result.falseAlarms, 0);
      group[k] = stats(result);
    }
  }
  return output;
}
export function estimate(rows, metric, oldModel, newModel) {
  const panel = rows.map((block) =>
    block
      .map((g) => g[metric])
      .reduce(
        (a, g) => {
          a.d += g[newModel].different;
          assert.equal(g[oldModel].different, g[newModel].different);
          a.diff += g[newModel].ordered - g[oldModel].ordered;
          return a;
        },
        { d: 0, diff: 0 }
      )
  );
  let sum = 0,
    den = 0;
  for (const { diff, d } of panel) {
    sum += diff;
    den += d;
  }
  const distribution = [];
  for (let i = 0; i < repetitions; i++) {
    let numerator = 0,
      denominator = 0;
    for (let j = 0; j < panel.length; j++) {
      const { diff, d } = panel[Math.floor(noise(847099, i * panel.length + j, 912) * panel.length)];
      numerator += diff;
      denominator += d;
    }
    if (!denominator) throw Error('Empty bootstrap denominator');
    distribution.push((100 * numerator) / denominator);
  }
  return {
    delta: percentage(sum, den),
    lo: round(quantile(distribution, 0.025)),
    hi: round(quantile(distribution, 0.975)),
  };
}

export function simulatePanel(config, modelList = models) {
  const rows = group(),
    r = new Session(config).advance(Infinity).snapshot();
  const [left, right] = r.config.profiles.map((k) => r.config.traits[k]);
  const sham = left.map((x, i) => (i >= 4 ? (x + 57) % 101 : x));
  let controls = 0;
  visitDecisions(r, ({ s, level, a }, e, first) => {
    const controlsFor = (controller, values) => decide(s, level, { ...a, controller, values });
    const pair = (controller) => {
      const x = controlsFor(controller, left),
        y = controlsFor(controller, right),
        z = controlsFor(controller, sham);
      failures(
        x.intended === z.intended && x.seeking === z.seeking,
        'Unsupported dimensions leaked into controls'
      );
      controls++;
      return [x, y];
    };
    const row = rows[a.skill];
    const [p, q] = pair('search');
    const expected = a.row === 0 ? p : q;
    failures(
      e.data.intended === expected.intended && e.data.seeking === expected.seeking,
      'Replay mismatch'
    );
    for (const k of modelList) {
      const [x, y] = pair(k);
      accumulate((row.commands[k] ??= zero()), p.intended, q.intended, x.intended, y.intended);
      if (first) accumulate((row.routes[k] ??= zero()), p.seeking, q.seeking, x.seeking, y.seeking);
    }
  });
  return { rows, controls };
}
export function evaluate(config, seed, n, modelList = models) {
  const rows = [];
  let controls = 0;
  for (let i = 0; i < n; i++) {
    const t = simulatePanel({ ...config, seed: seed + i * stride }, modelList);
    rows.push(t.rows);
    controls += t.controls;
  }
  return { rows, controls };
}

export const designs = {
  challenge: challengePair,
  trained: { profiles: ['mastery', 'explore'], count: 6 },
};
export function disjoint(start, n, existing = []) {
  const taken = new Set();
  for (const [first, amount] of [
    [10000, 64],
    [30000, 8],
    [70000, 64],
    [93000, 256],
    [14000, 24],
    [34000, 6],
    [86000, 128],
    [52000, 32],
    [127, 1],
    ...existing,
    [start, n],
  ])
    for (let i = 0; i < amount; i++)
      for (let j = 0; j < 3; j++) {
        const id = first + i * stride + j * 3959;
        assert(!taken.has(id), 'Repeated course ' + id);
        taken.add(id);
      }
}
async function main() {
  disjoint(base, count);
  const results = { engine: ENGINE, base, stride, blocks: count, repetitions, flights: 0 };
  for (const [name, c] of Object.entries(designs)) {
    const { rows, controls } = evaluate(c, base, count);
    const overall = aggregate(rows.flat());
    results.flights += count * c.count;
    results[name] = {
      negativeControls: controls,
      overall,
      bySkill: [0, 1, 2].map((i) => aggregate(rows.map((r) => r[i]))),
      mixedMinusOriginal: Object.fromEntries(
        metrics.map((m) => [m, estimate(rows, m, 'neural', 'adapted')])
      ),
    };
    console.log(name, results[name].mixedMinusOriginal);
    for (const m of metrics) console.table(overall[m]);
  }
  await mkdir('artifacts', { recursive: true });
  await writeFile('artifacts/profiles.json', JSON.stringify(results, null, 2) + '\n');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
