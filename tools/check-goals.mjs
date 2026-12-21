// See research/study/goal-plan.md. The primary comparison is conditional on a differing pair.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { designs, disjoint, evaluate, aggregate, estimate } from './check-profiles.mjs';
import { Session } from '../web/engine/session.mjs';
import { round, ENGINE } from '../web/engine/course.mjs';
import { mean } from '../web/engine/analysis.mjs';

const seed = 78300,
  count = 64,
  step = 100003;
const models = ['adapted', 'varied', 'guided', 'reflex'];
const contrasts = {
  ...designs,
  discovery: {
    profiles: ['mastery', 'explore'],
    count: 6,
    traits: { mastery: [75, 65, 25, 55, 50, 50], explore: [75, 65, 90, 55, 50, 50] },
  },
};
disjoint(seed, count, [
  [62000, 64],
  [21700, 20],
  [40300, 5],
]);

function rollouts(config) {
  const names = ['search', ...models],
    metrics = ['crystals', 'crashes', 'finished'];
  const changes = Object.fromEntries(
    names.map((k) => [k, Object.fromEntries(metrics.map((m) => [m, []]))])
  );
  for (let i = 0; i < count; i++)
    for (const controller of names) {
      const [a, b] = ['standard', 'rush'].map((build) =>
        new Session({ ...config, seed: seed + i * step, build, controller }, false).advance(Infinity).rows()
      );
      for (let j = 0; j < a.length; j++) {
        assert.equal(a[j].seed, b[j].seed);
        for (const m of metrics)
          changes[controller][m].push((Number(b[j][m]) - Number(a[j][m])) * (m === 'finished' ? 100 : 1));
      }
    }
  const comparisons = {};
  for (const k of names) {
    const row = (comparisons[k] = {});
    for (const m of metrics) {
      const xs = changes[k][m],
        target = changes.search[m];
      row[m] = { delta: round(mean(xs)), mae: round(mean(xs.map((d, i) => Math.abs(d - target[i])))) };
    }
  }
  return { flights: count * names.length * config.count * 2, comparisons };
}
const out = { engine: ENGINE, base: seed, stride: step, blocks: count, bootstrap: 2000 };
for (const [key, config] of Object.entries(contrasts)) {
  const { rows, controls } = evaluate(config, seed, count, models);
  const overall = aggregate(rows.flat(), models);
  const bySkill = [0, 1, 2].map((i) =>
    aggregate(
      rows.map((block) => block[i]),
      models
    )
  );
  assert.equal(overall.routes.guided.commandAgreement, 100);
  const gains = Object.fromEntries(
    ['adapted', 'varied'].map((k) => [k, estimate(rows, 'commands', k, 'guided')])
  );
  const { guided, adapted } = overall.commands;
  const result = (out[key] = {
    negativeControls: controls,
    overall,
    bySkill,
    gains,
    rollouts: rollouts(config),
  });
  console.log(key, gains, 'spurious', adapted.falsePositive, guided.falsePositive);
  console.log(
    Object.fromEntries(
      models.map((k) => [
        k,
        [
          overall.commands[k].correctPair,
          overall.commands[k].commandAgreement,
          result.rollouts.comparisons[k].crystals.mae,
        ],
      ])
    )
  );
}
out.primaryPassed =
  Object.values(out.challenge.gains).every((d) => d.lo > 0) &&
  out.challenge.overall.commands.guided.falseAlarms <= out.challenge.overall.commands.adapted.falseAlarms;
console.log('Planning contrast passed all criteria?', out.primaryPassed);
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/goals.json', JSON.stringify(out, null, 2) + '\n');
