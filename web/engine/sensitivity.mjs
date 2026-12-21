import { studyPlan, profiles, exampleValues } from './transfer.mjs';
import { ARMS, SCALE, classify } from './audiences.mjs';
import { pick, fly } from './hypothesis.mjs';
import { ENGINE } from './course.mjs';

const axes = [0, 1, 2, 3];
const delta = SCALE[1] - SCALE[0];
const key = (v) => v.join('/');
function compare(rows) {
  const lookup = new Map(rows.map((r) => [key(r.values), r]));
  const edges = axes.map(() => ({ n: 0, opposite: 0, tieBoundary: 0, example: null }));
  let nearest = null;
  // Each adjacent edge is counted once, in the increasing direction. Only exclusive members qualify.
  for (const r of rows) {
    for (const i of axes) {
      const v = r.values.slice();
      v[i] += delta;
      const other = lookup.get(key(v));
      if (!other) continue;
      const e = edges[i];
      e.n++;
      if (r.pick === other.pick) continue;
      if (!r.pick || !other.pick) e.tieBoundary++;
      else {
        e.opposite++;
        e.example ??= [r, other];
      }
    }
  }
  // Ties can form a band between two decisive regions. In that case the nearest pair can be several steps apart.
  const opposite = rows.filter((x) => x.pick === 'B');
  for (const a of rows) {
    if (a.pick !== 'A') continue;
    for (const b of opposite) {
      const steps = axes.reduce((n, i) => n + Math.abs(a.values[i] - b.values[i]) / delta, 0);
      if (!nearest || steps < nearest.steps) nearest = { steps, example: [a, b] };
    }
  }
  return { edges, nearest };
}

// Synthetic sensitivity only. Every allowed answer vector appears once per skill. No population weights.
export async function sensitivity(input, progress = () => true) {
  const plan = studyPlan(input);
  const h = plan.target.hypothesis;
  if (!h) throw Error('Set a pilot prediction before checking all profiles.');
  const groups = { primary: [], contrast: [] };
  const membership = { primary: 0, contrast: 0, overlap: 0, outside: 0 };
  for (const v of profiles()) {
    const arm = classify(plan.target, v);
    membership[arm]++;
    groups[arm]?.push(v);
  }
  const skills = ['0', '1', '2'],
    results = [];
  const total = (membership.primary + membership.contrast) * skills.length;
  let completed = 0;
  for (const skill of skills) {
    const setup = { ...plan, skill };
    const control = fly(setup, [50, 50, 50, 50], h);
    for (const arm of ARMS) {
      const sample = exampleValues(plan.target, arm);
      const rows = [];
      const counts = { A: 0, B: 0, tie: 0 };
      for (const values of groups[arm]) {
        if (completed % 16 === 0 && (await progress(completed, total)) === false) return null;
        const outcomes = fly(setup, values, h);
        const vote = pick(outcomes, h[arm]);
        counts[vote ?? 'tie']++;
        rows.push({ values, outcomes, pick: vote });
        completed++;
      }
      results.push({
        skill,
        arm,
        counts,
        midpoint: { outcomes: control, pick: pick(control, h[arm]) },
        example: sample ? rows.find((r) => key(r.values) === key(sample)) : null,
        ...compare(rows),
        rows,
      });
    }
  }
  return { schema: 'playtest-observatory/sensitivity-v1', engine: ENGINE, plan, membership, results };
}
