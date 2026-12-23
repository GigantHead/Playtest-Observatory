import { classify, ARMS, SCALE, protocol } from './audiences.mjs';
import { predictBehavior, pick } from './hypothesis.mjs';
import { mean } from './analysis.mjs';
import { BUILDS } from './course.mjs';

const votes = () => ({ n: 0, b: 0 });
const chance = (s) => (s.b + 1) / (s.n + 2);
const record = (s, y) => {
  s.n++;
  s.b += y;
};
const pairs = () => ({ primary: votes(), contrast: votes() });
const tally = () => ({ n: 0, correct: 0 });
function match(s, predicted, actual) {
  if (predicted == null) return;
  s.n++;
  if (predicted === actual) s.correct++;
}
const fresh = () => ({
  group: [],
  pooled: [],
  other: [],
  seeds: [],
  test: {
    directions: tally(),
    matched: tally(),
    neutral: tally(),
    achieved: tally(),
    shared: 0,
    matchedWins: 0,
    neutralWins: 0,
    split: 0,
    matchedWinsOnSplit: 0,
    measured: 0,
    actualTies: 0,
    pilotTies: 0,
    skipped: 0,
  },
});

function pilotScore(group, row, arm) {
  const h = row.target.hypothesis,
    check = row.forecast;
  if (!h || !check || check.arm !== arm || check.version !== 1) return;
  const { prediction, control, matched } = check;
  const achieved = row.outcomes.map((o) => o[h.metric]);
  const predictedDirection = Math.sign(matched[1] - matched[0]);
  const humanDirection = Math.sign(achieved[1] - achieved[0]);
  const s = group.test;
  s.measured++;
  s.pilotTies += Number(!predictedDirection);
  s.actualTies += Number(!humanDirection);
  match(s.directions, predictedDirection, humanDirection);
  if (!['A', 'B'].includes(row.choice)) {
    s.skipped++;
    return;
  }
  match(s.matched, prediction, row.choice);
  match(s.neutral, control, row.choice);
  match(s.achieved, pick(achieved, h[arm]), row.choice);
  if (prediction && control) {
    s.shared++;
    s.matchedWins += Number(prediction === row.choice);
    s.neutralWins += Number(control === row.choice);
    if (prediction !== control) {
      s.split++;
      s.matchedWinsOnSplit += Number(prediction === row.choice);
    }
  }
}

// Reconstruct a forecast just before the first saved response for each seed.
// A code contributes once to this design across ALL seeds, even if it skips or overlaps.
function analyze(rows) {
  const { target, builds, skill } = rows[0];
  const seen = new Set(),
    courses = new Map(),
    earlier = pairs(),
    errors = { primary: fresh(), contrast: fresh() };
  let overlap = 0,
    outside = 0;
  const sorted = rows
    .slice()
    .sort(
      (a, b) =>
        a.created.localeCompare(b.created) ||
        String(a.file ?? '').localeCompare(String(b.file ?? '')) ||
        a.seed - b.seed
    );
  for (let i = 0; i < sorted.length;) {
    let end = i + 1;
    while (end < sorted.length && sorted[end].created === sorted[i].created) end++;
    const batch = sorted.slice(i, end);
    for (const { seed } of batch) {
      if (!courses.has(seed)) {
        const { primary: a, contrast: b } = earlier;
        courses.set(seed, {
          seed,
          prior: { primary: { ...a }, contrast: { ...b } },
          observed: pairs(),
          forecast:
            a.n && b.n
              ? { primary: chance(a), contrast: chance(b), pooled: chance({ b: a.b + b.b, n: a.n + b.n }) }
              : null,
        });
      }
    }
    for (const r of batch) {
      if (seen.has(r.participant)) continue;
      seen.add(r.participant);
      const arm = classify(target, r.traits.custom);
      if (arm === 'overlap') {
        overlap++;
        continue;
      }
      if (arm === 'outside') {
        outside++;
        continue;
      }
      const e = errors[arm];
      pilotScore(e, r, arm);
      if (!['A', 'B'].includes(r.choice)) continue;
      const { forecast: p, observed } = courses.get(r.seed),
        y = Number(r.choice === 'B');
      if (p) {
        e.group.push((p[arm] - y) ** 2);
        e.other.push((p[arm === 'primary' ? 'contrast' : 'primary'] - y) ** 2);
        e.pooled.push((p.pooled - y) ** 2);
        e.seeds.push(r.seed);
      }
      record(observed[arm], y);
      record(earlier[arm], y);
    }
    i = end;
  }
  const groups = {};
  for (const arm of ARMS) {
    const e = errors[arm];
    const byCourse = new Map();
    for (let i = 0; i < e.group.length; i++) {
      const seed = e.seeds[i];
      if (!byCourse.has(seed)) byCourse.set(seed, []);
      byCourse.get(seed).push(e.pooled[i] - e.group[i]);
    }
    const gains = [...byCourse.values()].map(mean);
    groups[arm] = {
      decisive: earlier[arm].n,
      scored: e.group.length,
      own: mean(e.group),
      pooled: mean(e.pooled),
      other: mean(e.other),
      even: e.group.length ? 0.25 : null,
      gain: e.group.length ? mean(e.pooled) - mean(e.group) : null,
      byCourse: mean(gains),
      courseCount: gains.length,
      improved: gains.filter((x) => x > 1e-12).length,
      pilot: target.hypothesis ? e.test : null,
    };
  }
  return {
    target,
    builds,
    skill,
    first: seen.size,
    extra: rows.length - seen.size,
    overlap,
    outside,
    groups,
    courses: [...courses.values()],
  };
}

export function transferResults(records) {
  const designs = new Map();
  for (const r of records) {
    if (!r.target) continue;
    const key = JSON.stringify([r.target, r.builds, r.skill]);
    if (!designs.has(key)) designs.set(key, []);
    designs.get(key).push(r);
  }
  return [...designs.values()].map(analyze);
}

export const PLAN_SCHEMA = 'playtest-observatory/audience-plan-v1';
export function studyPlan({ target, builds, seed }) {
  if (
    !Array.isArray(builds) ||
    builds.length !== 2 ||
    !builds.every((b) => typeof b === 'string' && Object.hasOwn(BUILDS, b) && !BUILDS[b].fault) ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 2147483647
  )
    throw Error('Check the study versions and seed.');
  return { schema: PLAN_SCHEMA, builds: builds.slice(), seed, target: protocol(target) };
}

export function readPlan(text) {
  if (typeof text !== 'string' || text.length > 16384) throw Error('Choose a small audience plan.');
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw Error('Cannot read that audience plan.');
  }
  if (obj?.schema !== PLAN_SCHEMA) throw Error('Choose an audience plan saved by the live dashboard.');
  return studyPlan(obj);
}

export function* profiles() {
  for (const a of SCALE)
    for (const b of SCALE) for (const c of SCALE) for (const d of SCALE) yield [a, b, c, d];
}
// Choose an eligible point near the center of the requested ranges. An entirely overlapping
// group can have no exclusive grid point. Never invent one or treat this as a human observation.
export function exampleValues(target, arm) {
  let best = null,
    cost = Infinity;
  for (const values of profiles()) {
    if (classify(target, values) !== arm) continue;
    const distance = values.reduce(
      (s, v, i) => s + (v - (target[arm][i][0] + target[arm][i][1]) / 2) ** 2,
      0
    );
    if (distance < cost) {
      best = values;
      cost = distance;
    }
  }
  return best;
}

export function preview(input) {
  const plan = studyPlan(input);
  return ARMS.map((arm) => {
    const values = exampleValues(plan.target, arm);
    const flights =
      values && plan.target.hypothesis
        ? ['0', '1', '2'].map((skill) => predictBehavior({ ...plan, skill }, values, arm))
        : [];
    return { arm, values, flights };
  });
}
