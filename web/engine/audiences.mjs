// Eligibility is declared by the researcher. A participant answers four unprimed questions before play.
import { mean, wilson } from './analysis.mjs';
import { hypothesis } from './hypothesis.mjs';

export const SCALE = [0, 25, 50, 75, 100];
export const TARGETS = {
  planning: {
    title: 'High precision · planning',
    primary: [
      [75, 100],
      [0, 25],
      [0, 100],
      [0, 100],
    ],
    contrast: [
      [75, 100],
      [75, 100],
      [0, 100],
      [0, 100],
    ],
  },
  explore: {
    title: 'Optional routes',
    primary: [
      [0, 100],
      [0, 100],
      [75, 100],
      [0, 100],
    ],
    contrast: [
      [0, 100],
      [0, 100],
      [0, 25],
      [0, 100],
    ],
  },
  retry: {
    title: 'High precision · retry tolerance',
    primary: [
      [75, 100],
      [0, 100],
      [0, 100],
      [75, 100],
    ],
    contrast: [
      [75, 100],
      [0, 100],
      [0, 100],
      [0, 25],
    ],
  },
};
export const ARMS = ['primary', 'contrast'];
export function protocol(input) {
  const out = {};
  for (const arm of ARMS) {
    const ranges = input?.[arm];
    if (
      !Array.isArray(ranges) ||
      ranges.length !== 4 ||
      !ranges.every(
        (r) => Array.isArray(r) && r.length === 2 && r.every((x) => SCALE.includes(x)) && r[0] <= r[1]
      )
    )
      throw Error('Use four ordered preference ranges in each audience.');
    out[arm] = ranges.map((r) => r.slice());
  }
  if (JSON.stringify(out.primary) === JSON.stringify(out.contrast))
    throw Error('Give the audiences at least one different range.');
  if (input.hypothesis != null) out.hypothesis = hypothesis(input.hypothesis);
  return out;
}
export function classify(target, values) {
  if (!Array.isArray(values) || values.length !== 4 || !values.every((x) => SCALE.includes(x)))
    throw Error('Choose four preferences before playing or select Leave.');
  const [a, b] = ARMS.map((k) => target[k].every(([lo, hi], i) => values[i] >= lo && values[i] <= hi));
  return a ? (b ? 'overlap' : 'primary') : b ? 'contrast' : 'outside';
}
export const stratum = (r) => JSON.stringify([r.target, r.builds, r.seed, r.skill]);

// Newcombe's independent-proportions interval using the two Wilson limits, without continuity correction.
export function contrastInterval(u, v) {
  if (!u.n || !v.n) return null;
  const a = u.b / u.n,
    b = v.b / v.n;
  const [l, h] = wilson(u.b, u.n),
    [j, k] = wilson(v.b, v.n);
  return { delta: a - b, limits: [a - b - Math.hypot(a - l, k - b), a - b + Math.hypot(h - a, b - j)] };
}

const stats = () => ({
  choices: { A: 0, B: 0, both: 0, neither: 0, unsure: 0, skip: 0 },
  b: 0,
  n: 0,
  codes: 0,
  ab: 0,
  ba: 0,
  moreA: 0,
  moreB: 0,
  equal: 0,
});
const probability = (s) => (s.b + 1) / (s.n + 2);
const emptyScores = () => ({ group: [], other: [], pooled: [], even: [] });
const score = (totals, y, own, other) => {
  for (const [name, p] of Object.entries({
    group: probability(own),
    other: probability(other),
    pooled: probability({ b: own.b + other.b, n: own.n + other.n }),
    even: 0.5,
  })) {
    totals[name].push((p - y) ** 2);
  }
};
function analyze(rows) {
  const groups = { primary: stats(), contrast: stats(), overlap: stats(), outside: stats() };
  const errors = { primary: emptyScores(), contrast: emptyScores() };
  const seen = new Set();
  // Process same-time responses together. Scores must never use contemporaneous answers.
  const times = new Map();
  for (const r of rows
    .slice()
    .sort(
      (a, b) =>
        a.created.localeCompare(b.created) || String(a.file ?? '').localeCompare(String(b.file ?? ''))
    )) {
    if (seen.has(r.participant)) continue;
    seen.add(r.participant);
    const arm = classify(r.target, r.traits.custom);
    if (!times.has(r.created)) times.set(r.created, []);
    times.get(r.created).push({ arm, r });
  }
  for (const batch of times.values()) {
    for (const { arm, r } of batch) {
      if (ARMS.includes(arm) && ['A', 'B'].includes(r.choice) && groups.primary.n && groups.contrast.n) {
        score(
          errors[arm],
          Number(r.choice === 'B'),
          groups[arm],
          groups[arm === 'primary' ? 'contrast' : 'primary']
        );
      }
    }
    for (const { arm, r } of batch) {
      const g = groups[arm];
      g.codes++;
      g[r.order.toLowerCase()]++;
      g.choices[r.choice]++;
      g.b += Number(r.choice === 'B');
      g.n += Number(['A', 'B'].includes(r.choice));
      const [a, b] = r.outcomes.map((x) => x.enjoyment);
      if (a != null && b != null) g[a > b ? 'moreA' : a < b ? 'moreB' : 'equal']++;
    }
  }
  for (const arm of ARMS) {
    const g = groups[arm],
      e = errors[arm];
    g.interval = wilson(g.b, g.n);
    g.scored = e.group.length;
    g.brier = Object.fromEntries(Object.entries(e).map(([k, values]) => [k, mean(values)]));
    g.forecast = g.n ? probability(g) : null;
  }
  const { target, skill, seed, builds } = rows[0];
  return {
    target,
    skill,
    seed,
    builds,
    groups,
    interval: contrastInterval(groups.primary, groups.contrast),
    first: seen.size,
    extra: rows.length - seen.size,
  };
}

export function audienceResults(records) {
  const grouped = new Map();
  for (const r of records) {
    if (!r.target) continue;
    const key = stratum(r);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }
  return [...grouped.values()].map(analyze);
}
