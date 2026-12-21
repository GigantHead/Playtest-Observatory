// Predeclared simulation test. See research/study/joint-plan.md.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { disjoint } from './check-profiles.mjs';
import { ENGINE } from '../web/engine/course.mjs';
import { SKILLS } from '../web/engine/pilots.mjs';
import { TARGETS } from '../web/engine/audiences.mjs';
import { sensitivity } from '../web/engine/sensitivity.mjs';
import { boxes, totals, composition, votesOf, dimensions } from '../web/engine/composition.mjs';

const base = 1510000001,
  stride = 100003,
  count = 128;
disjoint(base, count, [
  [62000, 64],
  [21700, 20],
  [40300, 5],
  [78300, 64],
]);
const design = {
  builds: ['standard', 'rush'],
  target: {
    ...TARGETS.planning,
    hypothesis: { controller: 'search', metric: 'crystals', primary: 'higher', contrast: 'higher' },
  },
};
const out = { engine: ENGINE, design, base, stride, count, flights: 0, controls: {}, groups: {} };
const memberships = {};
const templates = {};
const probes = {};
const bySize = (fn) => Object.fromEntries(dimensions.map((k) => [k, fn(k)]));
const start = () => ({
  tested: 0,
  reversals: 0,
  unanimous: 0,
  seeds: 0,
  unanimousSeeds: 0,
  first: null,
  transfer: { absent: 0, eligible: 0, same: 0, flipped: 0, agree: 0, tie: 0 },
});

function verify(box, values, k) {
  const [x, y] = box.halves;
  assert(x.length === 2 ** (k - 1) && y.length === x.length);
  assert.equal(new Set([...x, ...y]).size, x.length + y.length);
  // Compare every projection through k-1 coordinates, with multiplicity.
  for (let mask = 1; mask < 16; mask++) {
    const axes = [0, 1, 2, 3].filter((j) => mask & (1 << j));
    if (axes.length >= k) continue;
    const table = (ids) => ids.map((j) => axes.map((i) => values[j][i]).join('/')).sort();
    assert.deepEqual(table(x), table(y));
  }
  const linear = values.map(([a, b, c, d]) => 31 + a - 3 * b + 4 * c + 2 * d);
  const [a, b] = totals(box, linear);
  assert.equal(a, b);
}

const sham = await sensitivity({ ...design, seed: base, builds: ['standard', 'standard'] });
for (const { arm, rows } of sham.results) {
  assert.equal(rows.length, 100);
  assert(rows.every((r) => r.pick === null && r.outcomes[0] === r.outcomes[1]));
  if (!memberships[arm]) {
    const values = (memberships[arm] = rows.map((r) => r.values));
    const candidates = (templates[arm] = boxes(values));
    assert.deepEqual(
      dimensions.map((k) => candidates[k].length),
      [825, 500, 100]
    );
    for (const k of dimensions) for (const box of candidates[k]) verify(box, values, k);
  }
  for (const k of dimensions) assert.equal(composition(templates[arm][k], rows).reversed, 0);
}
out.controls = {
  shamPairs: 600,
  shamReversals: 0,
  templatesChecked: 2850,
  projectionMismatches: 0,
  linearDifferences: 0,
};
function follow(probe, rows, t) {
  if (!probe) {
    t.absent++;
    return;
  }
  t.eligible++;
  const [a, b] = totals(probe.box, votesOf(rows));
  if (!a || !b) t.tie++;
  else if (a * b > 0) t.agree++;
  else if (a * probe.sums[0] > 0) t.same++;
  else t.flipped++;
}
for (let i = 0; i < count; i++) {
  const seed = base + i * stride;
  const grid = await sensitivity({ ...design, seed });
  for (const { arm, skill, rows, counts, edges } of grid.results) {
    const id = arm + '-' + SKILLS[skill].title.toLowerCase();
    out.flights += 2 * rows.length;
    assert.deepEqual(
      rows.map((r) => r.values),
      memberships[arm]
    );
    const cells = (out.groups[id] ??= {
      arm,
      skill,
      settings: 0,
      A: 0,
      B: 0,
      tie: 0,
      opposingSeeds: 0,
      adjacentSeeds: 0,
      bySize: bySize(start),
    });
    const cases = (probes[id] ??= {});
    cells.settings += rows.length;
    for (const j of ['A', 'B', 'tie']) cells[j] += counts[j];
    if (counts.A && counts.B) cells.opposingSeeds++;
    if (edges.some((e) => e.opposite)) cells.adjacentSeeds++;
    for (const k of dimensions) {
      const g = cells.bySize[k];
      const m = composition(templates[arm][k], rows);
      g.tested += m.count;
      g.reversals += m.reversed;
      g.unanimous += m.unanimous;
      if (m.reversed) g.seeds++;
      if (m.unanimous) g.unanimousSeeds++;
      if (i % 2 === 0) cases[k] = m.first;
      else follow(cases[k], rows, g.transfer);
      if (m.first && !g.first) {
        const {
          box: { lower, upper, halves },
          sums,
        } = m.first;
        g.first = { seed, lower, upper, sums, groups: halves.map((ids) => ids.map((j) => rows[j])) };
      }
    }
  }
  if ((i + 1) % 16 === 0) console.log('Checked', i + 1, 'of', count, 'seeds');
}
for (const [key, group] of Object.entries(out.groups)) {
  assert.equal(group.A + group.B + group.tie, group.settings);
  for (const k of dimensions) {
    const g = group.bySize[k],
      t = g.transfer;
    assert.equal(t.eligible + t.absent, count / 2);
    assert.equal(t.eligible, t.same + t.flipped + t.agree + t.tie);
    t.passed = t.eligible >= 20 && t.same >= t.eligible / 2;
  }
  console.log(
    key,
    group.opposingSeeds,
    'split seeds. Matched reversals and repeat counts',
    dimensions.map((k) => {
      const g = group.bySize[k];
      return [g.seeds, g.reversals, g.transfer.same, g.transfer.eligible];
    })
  );
}
assert.equal(out.flights, 153600);
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/joint.json', JSON.stringify(out, null, 2) + '\n');
