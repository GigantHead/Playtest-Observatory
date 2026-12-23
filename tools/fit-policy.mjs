// Fit a portable, CPU-only goal selector. Labels describe choices, not enjoyment.
// No model service, game, pilot or user code runs when reading the examples.
import { parseArgs } from 'node:util';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { archivedGame } from '../lib/bridge.mjs';
import { digest } from '../lib/agent-memory.mjs';
import { check } from '../web/engine/population.mjs';
import { inputs, goals, features, validateWeights } from '../web/engine/strategy.mjs';

const labelKey = 'the-gauntlet/choices/1';
export function collect(report) {
  const { manifest: m, planning } = report;
  check(
    report.status === 'complete' &&
      m.strategy?.protocol === 'scout' &&
      !planning?.failed &&
      !planning?.skipped &&
      Number.isInteger(planning?.accepted),
    'complete Scout recording'
  );
  const rows = [];
  for (const frame of report.history)
    for (const lane of frame.lanes) {
      if (lane.step !== frame.index) continue;
      const d = lane.mind?.strategy?.decision;
      if (!d) continue;
      const p = m.personas.lanes[lane.id];
      check(
        d.at === frame.index && goals.includes(d.goal) && Number.isSafeInteger(p.identity),
        'recorded choice'
      );
      rows.push({
        player: digest('simulated/player/' + p.identity),
        x: features(lane.mind.strategy.context),
        goal: d.goal,
      });
    }
  check(rows.length === planning.accepted && rows.length > 0, 'choice coverage');
  return rows;
}
const dot = (a, b) => a.reduce((v, w, j) => v + w * b[j], 0);
const best = (s) => s.indexOf(Math.max(...s));
const blank = () => goals.map(() => inputs.map(() => 0));
export function fit(rows) {
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= 12000, 'choice count');
  const people = new Map();
  for (const row of rows) {
    check(
      row &&
        typeof row.player === 'string' &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(row.player) &&
        goals.includes(row.goal) &&
        Array.isArray(row.x) &&
        row.x.length === inputs.length &&
        row.x[0] === 1 &&
        row.x.every((x) => Number.isFinite(x) && x >= 0 && x <= 1),
      'choice row'
    );
    const key = digest(row.player);
    if (!people.has(key)) people.set(key, []);
    people.get(key).push({ x: row.x, y: goals.indexOf(row.goal) });
  }
  // Every visit by the same simulated player is kept on the same side.
  const groups = [...people.keys()].sort().map((k) => people.get(k));
  check(groups.length >= 5, 'player count. Supply choices for at least five players');
  const boundary = Math.ceil(groups.length / 5);
  const training = groups.slice(boundary),
    held = groups.slice(0, boundary);
  const w = blank(),
    support = goals.map(() => 0);
  for (const group of training) for (const { y } of group) support[y] += 1 / group.length;
  check(support.filter((x) => x > 0).length >= 2, 'label diversity. Collect more varied choices');
  const majority = best(support);
  // Full-batch multinomial logistic regression, with equal total weight per player.
  for (let epoch = 0; epoch < 240; epoch++) {
    const gradient = blank();
    for (const group of training)
      for (const { x, y } of group) {
        const scores = w.map((row) => dot(row, x)),
          peak = Math.max(...scores);
        const ex = scores.map((v) => Math.exp(v - peak)),
          z = ex.reduce((a, b) => a + b);
        for (let i = 0; i < goals.length; i++) {
          const delta = (Number(y === i) - ex[i] / z) / (training.length * group.length);
          for (let j = 0; j < x.length; j++) gradient[i][j] += delta * x[j];
        }
      }
    for (let i = 0; i < w.length; i++)
      for (let j = 0; j < inputs.length; j++) w[i][j] += 0.6 * (gradient[i][j] - (j ? 0.002 * w[i][j] : 0));
  }
  const model = {
    schema: 'the-gauntlet/linear/1',
    inputs,
    goals,
    weights: w.map((row) => row.map((v) => Number(v.toFixed(8)))),
  };
  const weights = validateWeights(model);
  function evaluate(split) {
    const decisions = split.flat(),
      matrix = goals.map(() => goals.map(() => 0));
    let matched = 0,
      baseline = 0,
      priority = 0;
    for (const { x, y } of decisions) {
      const prediction = best(weights.map((r) => dot(r, x)));
      matrix[y][prediction]++;
      if (y === prediction) matched++;
      if (y === majority) baseline++;
      if (y === best(x.slice(1, 7))) priority++;
    }
    return {
      players: split.length,
      choices: decisions.length,
      matched,
      majorityMatched: baseline,
      highestPriorityMatched: priority,
      byLabelThenPrediction: matrix,
    };
  }
  return {
    model,
    report: {
      goals,
      training: evaluate(training),
      heldOut: evaluate(held),
      untrainedLabels: goals.filter((_, i) => !support[i]),
      baselineGoal: goals[majority],
      interpretation: 'Counts of matching choices. No measure of human preferences or game quality.',
    },
  };
}
const write = (path, data) =>
  writeFile(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values: v } = parseArgs({
    options: {
      archive: { type: 'string', multiple: true },
      samples: { type: 'string' },
      export: { type: 'string' },
      out: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    console.log(
      'node tools/fit-policy.mjs (--archive scout-folder [--archive second-folder] | --samples choices.json) [--export choices.json] [--out weights.json]'
    );
  else {
    check(!!v.archive !== !!v.samples && (v.out || v.export), 'input and output paths. Run with --help');
    const rows = [];
    if (v.samples) {
      check((await stat(v.samples)).size <= 16 * 1024 * 1024, 'sample size');
      const file = JSON.parse(await readFile(v.samples, 'utf8'));
      check(
        file?.schema === labelKey &&
          JSON.stringify(file.inputs) === JSON.stringify(inputs) &&
          Array.isArray(file.rows) &&
          file.rows.length <= 12000,
        'training file'
      );
      rows.push(...file.rows);
    } else {
      const seen = new Set();
      for (const folder of v.archive) {
        const report = (await archivedGame(folder)).report();
        check(!seen.has(report.manifest.id), 'duplicate recording');
        seen.add(report.manifest.id);
        rows.push(...collect(report));
        check(rows.length <= 12000, 'choice count');
      }
    }
    if (v.export) {
      check(!v.samples, 'export from Scout recordings only');
      await write(v.export, { schema: labelKey, inputs, rows });
    }
    if (v.out) {
      const { model, report } = fit(rows);
      await write(v.out, model);
      console.log(JSON.stringify(report, null, 2));
    }
  }
}
