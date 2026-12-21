import { HZ, round, noise } from './course.mjs';
import { Session, settings } from './session.mjs';
import { mixed } from './roster.mjs';

export const sum = (xs) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs) => (xs.length ? sum(xs) / xs.length : null);
export const ratio = (a, b) => (b ? a / b : null);
export const quantile = (xs, p) => {
  if (!xs.length) return null;
  const sorted = xs.slice().sort((a, b) => a - b),
    pos = (sorted.length - 1) * p,
    lo = Math.floor(pos);
  return sorted[lo] + (sorted[Math.ceil(pos)] - sorted[lo]) * (pos - lo);
};
export function summarize(rows) {
  const total = (k) => sum(rows.map((r) => Number(r[k])));
  const finishes = rows.filter((r) => r.finished);
  const clear = rows.filter((r) => r.firstClear !== null).map((r) => r.firstClear / HZ);
  const attempts = total('attempts'),
    cleared = total('cleared'),
    crystals = total('crystals');
  return {
    n: rows.length,
    finished: finishes.length,
    attempts,
    cleared,
    crashes: total('crashes'),
    crystals,
    offers: total('offers'),
    firstCrystals: total('firstCrystals'),
    score: total('score'),
    near: total('closeCalls'),
    clearRate: ratio(cleared, attempts),
    completion: ratio(finishes.length, rows.length),
    pickupRate: ratio(crystals, total('offers')),
    points: ratio(total('score'), rows.length),
    lost: ratio(total('idleTicks'), HZ * rows.length),
    recovered: total('recoveries'),
    first: quantile(clear, 0.5),
    firstCount: clear.length,
    median: quantile(
      finishes.map((r) => r.ticks / HZ),
      0.5
    ),
    p90: quantile(
      finishes.map((r) => r.ticks / HZ),
      0.9
    ),
    margin: quantile(
      rows.map((r) => r.minMargin).filter((v) => v != null),
      0.1
    ),
    reversalRate: ratio(total('reversals') * HZ, total('ticks') - total('idleTicks')),
    findings: sum(rows.map((r) => r.findings.length)),
    rules: [...new Set(rows.flatMap((r) => r.findings))],
  };
}

export const ENDPOINTS = {
  completion: { title: 'Finished', scale: 100, unit: 'pp' },
  cleared: { title: 'Gates per pilot', scale: 1, unit: '' },
  crashes: { title: 'Collisions per pilot', scale: 1, unit: '' },
  crystals: { title: 'Crystals per pilot', scale: 1, unit: '' },
  offers: { title: 'Crystal offers per pilot', scale: 1, unit: '' },
  firstRate: { title: 'Collected on first approach', scale: 100, unit: 'pp' },
  pickupRate: { title: 'Collected including retries', scale: 100, unit: 'pp' },
  lost: { title: 'Waiting per pilot', scale: 1, unit: 's' },
  points: { title: 'Points per pilot', scale: 1, unit: '' },
};

function block(rows) {
  const s = summarize(rows);
  // With at least 5 seconds all supported variants expose the first crystal.
  if (!rows.length || rows.some((row) => !row.offers)) throw Error('No opportunity to collect a crystal.');
  return {
    completion: s.completion,
    cleared: s.cleared / s.n,
    crashes: s.crashes / s.n,
    crystals: s.crystals / s.n,
    offers: s.offers / s.n,
    firstRate: mean(rows.map((row) => row.firstCrystals / row.offers)),
    pickupRate: mean(rows.map((row) => row.crystals / row.offers)),
    lost: s.lost,
    points: s.points,
  };
}

// Use the same scenario index for all policies in each bootstrap draw. Never
// resample actions, frames, or adjacent pilots as if they were independent people.
export function difference(values) {
  const n = values.length;
  const draws = [];
  for (let i = 0; i < 1000; i++) {
    let acc = 0;
    for (let k = 0; k < n; k++) acc += values[Math.floor(noise(34097, i, k) * n)];
    draws.push(acc / n);
  }
  return {
    delta: round(mean(values)),
    lo: round(quantile(draws, 0.025)),
    hi: round(quantile(draws, 0.975)),
    up: values.filter((x) => x > 1e-8).length,
    down: values.filter((x) => x < -1e-8).length,
    same: values.filter((x) => Math.abs(x) <= 1e-8).length,
  };
}

export function trial(config, alternate, repetitions, progress = () => {}) {
  if (!Number.isInteger(repetitions) || repetitions < 2 || repetitions > 256)
    throw Error('Choose 2–256 seed blocks');
  const cfg = settings(config);
  const builds = [cfg.build, alternate];
  const profiles = cfg.profiles;
  const groups = Object.fromEntries(profiles.map((key) => [key, []]));
  const pairRecords = [];
  for (let i = 0; i < repetitions; i++) {
    const seed = (cfg.seed + 100003 * i) % 2147483648;
    const [left, right] = builds.map((build) =>
      new Session({ ...cfg, build, seed }, false).advance(Infinity).rows()
    );
    if (
      !left.every(
        (l, j) =>
          l.agent === right[j].agent &&
          l.skill === right[j].skill &&
          l.seed === right[j].seed &&
          l.audience === right[j].audience
      )
    )
      throw Error('Pairing failure');
    for (const profile of profiles) {
      const pair = [left, right].map((rows) => block(rows.filter((r) => r.audience === profile)));
      groups[profile].push(pair);
    }
    pairRecords.push({ seed, left, right });
    progress(i + 1, repetitions);
  }
  const stats = {},
    strata = {};
  for (const key of profiles) {
    stats[key] = {};
    strata[key] = {};
    const skills = [...new Set(pairRecords[0].left.filter((r) => r.audience === key).map((r) => r.skill))];
    for (const skill of skills) {
      const part = (blockRow) => blockRow.filter((r) => r.audience === key && r.skill === skill);
      const pairs = pairRecords.map((p) => [block(part(p.left)), block(part(p.right))]);
      const estimates = (strata[key][skill] = { n: part(pairRecords[0].left).length * repetitions });
      for (const [metric, { scale }] of Object.entries(ENDPOINTS)) {
        const before = pairs.map((x) => x[0][metric] * scale),
          after = pairs.map((x) => x[1][metric] * scale);
        estimates[metric] = {
          before: round(mean(before)),
          after: round(mean(after)),
          ...difference(after.map((v, i) => v - before[i])),
        };
      }
    }
    for (const [metric, { scale }] of Object.entries(ENDPOINTS)) {
      const data = groups[key];
      const before = data.map((x) => x[0][metric] * scale),
        after = data.map((x) => x[1][metric] * scale);
      stats[key][metric] = {
        before: round(mean(before)),
        after: round(mean(after)),
        ...difference(after.map((v, i) => v - before[i])),
      };
    }
  }
  const interactions = {};
  for (const key of mixed(cfg) || cfg.count % profiles.length ? [] : profiles.slice(1)) {
    interactions[key] = {};
    for (const [metric, { scale }] of Object.entries(ENDPOINTS)) {
      interactions[key][metric] = difference(
        groups[profiles[0]].map(([a, b], i) => {
          const [otherA, otherB] = groups[key][i];
          return scale * (b[metric] - a[metric] - (otherB[metric] - otherA[metric]));
        })
      );
    }
  }
  return {
    schema: 'playtest-observatory/paired-v1',
    created: new Date().toISOString(),
    config: cfg,
    builds,
    repetitions,
    stats,
    strata,
    interactions,
    pairRecords,
  };
}

// Wilson interval for simple independent binary data. Repeats require clustered analysis.
export function wilson(k, n) {
  if (!n) return null;
  const z = 1.959963984540054,
    p = k / n,
    z2 = z * z;
  const r = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n)),
    den = 1 + z2 / n;
  return [(p + z2 / (2 * n) - r) / den, (p + z2 / (2 * n) + r) / den];
}
