// Second implementation for joint.json. Reuse only the physics and control policy.
// Enumerate the attribute partitions directly, then recompute each summary from all flights.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { course, startState, tick } from '../web/engine/course.mjs';
import { decide } from '../web/engine/pilots.mjs';

const report = JSON.parse(await readFile(process.argv[2] || 'research/study/joint.json', 'utf8'));
const levels = [0, 25, 50, 75, 100],
  seq = [2, 3, 4];
const product = (lists) => lists.reduce((r, l) => r.flatMap((p) => l.map((v) => [...p, v])), [[]]);
const cuts = (vs) => vs.flatMap((a, i) => vs.slice(i).map((b) => [a, b]));
const cmp = (a, b) => a.reduce((v, t, i) => v || t - b[i], 0);
const seedAt = (i) => 1510000001 + 100003 * i;
const sign = (x) => (x === 0 ? 'tie' : x > 0 ? 'B' : 'A');
let n = 0;

function run(seed, skill, values, level) {
  const a = { controller: 'search', job: 'choice', seed, skill, values: [...values, 50, 50] };
  const s = startState();
  let held = 0,
    countdown = 0;
  while (!s.finished && s.t < 750) {
    if (s.wait) {
      tick(s, level, 0);
      countdown = 0;
      continue;
    }
    if (countdown === 0) {
      const d = decide(s, level, a);
      held = d.move;
      countdown = d.ticks;
    }
    tick(s, level, held);
    countdown--;
  }
  n++;
  return s.gems;
}
function makePartitions(dims, vs) {
  const all = [];
  for (const ranges of product(dims.map(cuts))) {
    const k = ranges.filter(([lo, hi]) => hi !== lo).length;
    if (k < 2) continue;
    const lo = ranges.map((r) => r[0]),
      hi = ranges.map((r) => r[1]);
    const sides = [[], []];
    for (const [i, v] of vs.entries()) {
      if (!v.every((x, j) => ranges[j].includes(x))) continue;
      sides[v.filter((x, j) => x !== lo[j]).length % 2].push(i);
    }
    for (const side of sides) assert.equal(side.length, 2 ** (k - 1));
    all.push({ k, lo, hi, sides });
  }
  return all.sort((a, b) => cmp(a.lo, b.lo) || cmp(a.hi, b.hi));
}
function evaluate(box, votes) {
  return box.sides.map((side) => side.reduce((sum, index) => sum + votes[index], 0));
}
const blank = () => ({
  tested: 0,
  reversals: 0,
  unanimous: 0,
  seeds: 0,
  unanimousSeeds: 0,
  first: null,
  transfer: { absent: 0, eligible: 0, same: 0, flipped: 0, agree: 0, tie: 0 },
});
for (const arm of ['primary', 'contrast']) {
  const d = [[75, 100], arm === 'primary' ? [0, 25] : [75, 100], levels, levels];
  const vs = product(d),
    all = makePartitions(d, vs);
  const adjacent = [];
  for (const [i, a] of vs.entries())
    for (const [j, b] of vs.entries())
      if (i < j && a.reduce((n, x, m) => n + Math.abs(x - b[m]), 0) === 25) adjacent.push([i, j]);
  assert.equal(adjacent.length, 260);
  for (const [skill, name] of ['newcomer', 'practiced', 'expert'].entries()) {
    const key = arm + '-' + name,
      expected = report.groups[key];
    const r = {
      arm,
      skill: String(skill),
      settings: 12800,
      A: 0,
      B: 0,
      tie: 0,
      opposingSeeds: 0,
      adjacentSeeds: 0,
      bySize: { 2: blank(), 3: blank(), 4: blank() },
    };
    const prior = {};
    for (let i = 0; i < 128; i++) {
      const seed = seedAt(i),
        versions = ['standard', 'rush'].map((b) => course(seed, b, 6));
      const outcomes = vs.map((v) => versions.map((l) => run(seed, skill, v, l)));
      const votes = outcomes.map(([a, b]) => Math.sign(b - a));
      for (const v of votes) r[sign(v)]++;
      if (votes.includes(-1) && votes.includes(1)) r.opposingSeeds++;
      if (adjacent.some(([a, b]) => votes[a] * votes[b] < 0)) r.adjacentSeeds++;
      const first = {},
        unanimous = new Set();
      for (const box of all) {
        const k = box.k,
          cell = r.bySize[k];
        cell.tested++;
        const [x, y] = evaluate(box, votes);
        if ((x > 0 && y < 0) || (x < 0 && y > 0)) {
          cell.reversals++;
          if (Math.abs(x - y) === 2 ** k) {
            unanimous.add(k);
            cell.unanimous++;
          }
          first[k] ??= { box, direction: Math.sign(x) };
          if (!cell.first)
            cell.first = {
              seed,
              lower: box.lo,
              upper: box.hi,
              sums: [x, y],
              groups: box.sides.map((ids) =>
                ids.map((j) => ({
                  values: vs[j],
                  outcomes: outcomes[j],
                  pick: votes[j] ? sign(votes[j]) : null,
                }))
              ),
            };
        }
      }
      for (const k of seq) {
        const s = r.bySize[k];
        if (first[k]) s.seeds++;
        if (unanimous.has(k)) s.unanimousSeeds++;
        if (i % 2 === 0) prior[k] = first[k];
        else {
          const t = s.transfer;
          if (prior[k]) {
            t.eligible++;
            const signs = evaluate(prior[k].box, votes).map(Math.sign);
            if (signs.includes(0)) t.tie++;
            else if (signs[0] === signs[1]) t.agree++;
            else if (signs[0] === prior[k].direction) t.same++;
            else t.flipped++;
          } else t.absent++;
        }
      }
    }
    for (const k of seq) {
      const t = r.bySize[k].transfer;
      t.passed = t.eligible >= 20 && t.same * 2 >= t.eligible;
      for (const side of [r, expected])
        for (const group of side.bySize[k].first?.groups ?? [])
          group.sort((a, b) => cmp(a.values, b.values));
    }
    assert.deepEqual(r, expected);
    console.log('Checked', key);
  }
}
assert.equal(n, 153600);
assert.equal(report.flights, n);
console.log('All six groups, first examples, transfer checks and', n, 'flights passed.');
