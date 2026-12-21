import { ENGINE } from './course.mjs';
import { fly, pick } from './hypothesis.mjs';

// Two sets of corners can agree on every smaller table, yet disagree on a design decision.
// The input order is the increasing preference grid from profiles(). Rows missing due to
// overlapping or ineligible combinations cannot participate. Each complete box is visited once.
const axes = [0, 1, 2, 3];
const key = (v) => v.join('/');
export const dimensions = [2, 3, 4];
export function boxes(values) {
  const index = new Map(values.map((v, i) => [key(v), i]));
  const bySize = { 2: [], 3: [], 4: [] };
  for (const lower of values)
    for (const upper of values) {
      if (axes.some((i) => upper[i] < lower[i])) continue;
      const vary = axes.filter((i) => upper[i] !== lower[i]);
      if (vary.length < 2) continue;
      const halves = [[], []];
      for (let mask = 0; mask < 2 ** vary.length; mask++) {
        const point = lower.slice();
        let side = 0;
        for (const [j, i] of vary.entries())
          if (mask & (1 << j)) {
            point[i] = upper[i];
            side = 1 - side;
          }
        const row = index.get(key(point));
        if (row === undefined) break;
        halves[side].push(row);
      }
      if (halves[0].length + halves[1].length === 2 ** vary.length)
        bySize[vary.length].push({ lower, upper, halves });
    }
  return bySize;
}

export const votesOf = (rows) => rows.map((r) => (r.pick === 'A' ? -1 : r.pick === 'B' ? 1 : 0));
export function totals(box, votes) {
  return box.halves.map((members) => members.reduce((n, j) => n + votes[j], 0));
}
export function composition(candidates, rows) {
  const votes = votesOf(rows);
  let reversed = 0,
    unanimous = 0,
    first = null;
  for (const box of candidates) {
    const [a, b] = totals(box, votes);
    if (a * b >= 0) continue;
    reversed++;
    if (Math.min(Math.abs(a), Math.abs(b)) === box.halves[0].length) unanimous++;
    first ??= { box, sums: [a, b] };
  }
  return { count: candidates.length, reversed, unanimous, first };
}

export function matchedCases(rows) {
  const candidates = boxes(rows.map((r) => r.values));
  return dimensions.map((k) => {
    const { count, reversed, unanimous, first } = composition(candidates[k], rows);
    const example = first
      ? {
          lower: first.box.lower,
          upper: first.box.upper,
          sums: first.sums,
          groups: first.box.halves.map((ids) => ids.map((j) => rows[j])),
        }
      : null;
    return { k, count, reversed, unanimous, example };
  });
}

export const RETEST_SEEDS = 24;
export async function retest(plan, { skill, arm }, test, progress = () => true) {
  if (!test.example) throw Error('Choose an example with opposite signs.');
  const { example } = test;
  const h = plan.target.hypothesis;
  const counts = { same: 0, flipped: 0, agree: 0, tie: 0 },
    courses = [];
  const stride = 100003;
  for (let i = 1; i <= RETEST_SEEDS; i++) {
    if ((await progress(i, RETEST_SEEDS)) === false) return null;
    const seed = (plan.seed + i * stride) % 2147483648;
    const groups = example.groups.map((side) =>
      side.map(({ values }) => {
        const outcomes = fly({ ...plan, seed, skill }, values, h);
        return { values, outcomes, pick: pick(outcomes, h[arm]) };
      })
    );
    const sums = groups.map((side) => votesOf(side).reduce((s, x) => s + x, 0));
    const [a, b] = sums;
    const result = !a || !b ? 'tie' : a * b > 0 ? 'agree' : a * example.sums[0] > 0 ? 'same' : 'flipped';
    counts[result]++;
    courses.push({ seed, groups, sums, result });
  }
  return {
    schema: 'playtest-observatory/composition-v1',
    engine: ENGINE,
    plan,
    arm,
    skill,
    test,
    stride,
    courses,
    counts,
  };
}
