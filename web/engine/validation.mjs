// The only direct forecast is a first free retry. Later return and enjoyment
// are separate exploratory questions, fitted exclusively on the training split.
import { mergePlayers, activities, choices, valid, sources } from './participant.mjs';
import { invitation, coverage, probability, LIMITS, verifyForecast } from './forecast.mjs';

const yes = (r) => r === 'yes';
const binary = (r) => yes(r) || r === 'no';
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => (xs.length ? sum(xs) / xs.length : null);
const rate = (xs) => ({
  yes: xs.filter(yes).length,
  no: xs.filter((x) => x === 'no').length,
  n: xs.filter(binary).length,
});
const countBy = (xs) => {
  const map = new Map();
  for (const x of xs) map.set(x, (map.get(x) || 0) + 1);
  return Object.fromEntries([...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
};
function ratings(players, field) {
  const xs = players.map((r) => r[field]).filter(Number.isInteger);
  return {
    n: xs.length,
    mean: mean(xs),
    counts: Array.from({ length: 7 }, (_, i) => xs.filter((x) => x === i + 1).length),
  };
}
function responseView(rows, survey) {
  const again = rows.map((x) => x.again),
    week = rows.map((x) => x.week);
  const info = {
    n: rows.length,
    retry: rate(again),
    later: rate(week),
    week: countBy(week),
    immediate: countBy(again),
  };
  if (!survey) return info;
  const known = rows.filter((r) => Object.hasOwn(activities, r.after));
  const detail = (group) => ({
    n: group.length,
    enjoyment: ratings(group, 'enjoyment'),
    frustration: ratings(group, 'frustration'),
    reasons: countBy(group.map((r) => r.reason)),
    weekReasons: countBy(group.map((r) => r.weekReason)),
    intent: rate(group.map((r) => r.intent)),
  });
  return {
    ...info,
    ...detail(rows),
    after: countBy(rows.map((r) => r.after)),
    secondary: countBy(rows.map((r) => r.secondary || 'skip')),
    shifted: known.filter((r) => r.profile !== r.after).length,
    known: known.length,
    retried: detail(rows.filter((r) => yes(r.again))),
    stopped: detail(rows.filter((r) => r.again === 'no')),
    returned: detail(rows.filter((r) => yes(r.week))),
    stayedAway: detail(rows.filter((r) => r.week === 'no')),
  };
}
function errorSummary(errors, ref) {
  const diffs = errors.map((x, i) => x - ref[i]),
    delta = mean(diffs),
    n = errors.length;
  // Conditional on the frozen estimates, ignores clustering and uncertainty
  // in the simulation. Display as descriptive paired spread only.
  const se = n < 2 ? null : Math.sqrt(sum(diffs.map((x) => (x - delta) ** 2)) / (n * (n - 1)));
  return { n, brier: mean(errors), delta, se };
}
const loss = (p, y) => (p - y) ** 2;
const thirds = (x) => (x < 1 / 3 ? 0 : x < 2 / 3 ? 1 : 2);
// For one unknown player the two forecasts must face the SAME outcome.
// They might also have had no choice. For k additional eligible people,
// the smallest sum takes the k smallest individual minima. Scan the sorted
// prefixes, allowing k=0, because the denominator also changes.
function sensitivity(n, total, uncertain, p, q) {
  if (!n) return null;
  const candidates = uncertain.map(({ g, count }) => {
    const a = p(g),
      b = q(g);
    const stop = loss(a, 0) - loss(b, 0),
      retry = loss(a, 1) - loss(b, 1);
    return { count, low: Math.min(stop, retry), high: Math.max(stop, retry) };
  });
  const tolerance = 1e-12;
  const observed = total / n;
  let minToErase = Math.abs(observed) <= tolerance ? 0 : null;
  function edge(direction) {
    const lower = direction === 1;
    const get = (c) => (lower ? c.low : c.high);
    const ranked = [...candidates].sort((a, b) => direction * (get(a) - get(b)));
    let best = observed,
      delta = total,
      added = 0;
    for (const item of ranked) {
      for (let i = 0; i < item.count; i++) {
        added++;
        delta += get(item);
        const value = delta / (n + added);
        if (direction * value < direction * best) best = value;
        if (minToErase === null && direction * observed > tolerance && direction * value <= tolerance)
          minToErase = added;
      }
    }
    return best;
  }
  const low = edge(1),
    high = edge(-1);
  return { observed, low, high, minToErase };
}
function primary(rows, index, controllers, totals, missing) {
  const uncertain = Object.entries(countBy(missing.map((r) => r.profile))).map(([k, count]) => ({
    g: index.get(k),
    count,
  }));
  // Identical human denominator across every profile and constant comparator.
  const y = rows.map((r) => Number(yes(r.again)));
  const entries = controllers.flatMap(({ label }, i) => [
    { key: 'profile-' + i, label, kind: 'profile', at: (g) => probability(g.outcomes[i]) },
    { key: 'pooled-' + i, label, kind: 'pooled', at: () => probability(totals[i]) },
  ]);
  entries.push({ key: 'even', label: 'Fixed 50%', kind: 'constant', at: () => 0.5 });
  let native;
  return entries.map(({ key, label, kind, at }, position) => {
    const estimates = rows.map((r) => at(index.get(r.profile)));
    const errors = estimates.map((p, i) => loss(p, y[i]));
    native ??= errors;
    const bounds = (other) =>
      sensitivity(
        rows.length,
        sum(errors.map((value, i) => value - loss(other(index.get(rows[i].profile)), y[i]))),
        uncertain,
        at,
        other
      );
    const byProfile = new Map();
    const bins = Array.from({ length: 5 }, (_, i) => ({
      from: i / 5,
      to: (i + 1) / 5,
      n: 0,
      expected: 0,
      yes: 0,
    }));
    for (const [i, p] of estimates.entries()) {
      const bin = bins[Math.min(4, Math.floor(5 * p))];
      bin.n++;
      bin.yes += y[i];
      bin.expected += p;
      const k = rows[i].profile;
      if (!byProfile.has(k)) byProfile.set(k, []);
      byProfile.get(k).push(errors[i]);
    }
    return {
      key,
      label,
      kind,
      ...errorSummary(errors, native),
      sensitivity:
        kind === 'profile'
          ? {
              unknown: missing.length,
              vsNative: bounds(entries[0].at),
              vsHalf: bounds(() => 0.5),
              vsPooled: bounds(entries[position + 1].at),
            }
          : null,
      actual: mean(y),
      predicted: mean(estimates),
      equalProfileError: mean([...byProfile.values()].map(mean)),
      profileCount: byProfile.size,
      calibration: bins.map(({ from, to, n, yes, expected }) => ({
        from,
        to,
        n,
        yes,
        predicted: n ? expected / n : null,
        actual: n ? yes / n : null,
      })),
    };
  });
}
export const trainingCode = (token) => parseInt(token.slice(0, 2), 16) < 170;
function explore(rows, controllers, index, outcome, survey) {
  // Always train across the same full source. Never tune on held-out reports.
  const value = (r) =>
    outcome === 'week'
      ? binary(r.week)
        ? Number(yes(r.week))
        : null
      : Number.isInteger(r.enjoyment)
        ? Number(r.enjoyment >= 6)
        : null;
  const valid = rows.filter((r) => value(r) !== null);
  const train = valid.filter((r) => trainingCode(r.token)),
    test = valid.filter((r) => !trainingCode(r.token));
  const ready = train.length >= LIMITS.train && test.length >= LIMITS.test;
  const result = {
    outcome,
    n: rows.length,
    missing: rows.length - valid.length,
    train: train.length,
    test: test.length,
    ready,
    scores: [],
  };
  if (!ready) return result;
  const overall = (sum(train.map(value)) + 1) / (train.length + 2);
  const profiles = [...new Set(rows.map((r) => r.profile))].sort();
  const fit = (group) => {
    const cells = new Map();
    for (const r of train) {
      const key = group(r.profile);
      const c = cells.get(key) || { n: 0, yes: 0 };
      c.n++;
      c.yes += value(r);
      cells.set(key, c);
    }
    return Object.fromEntries(
      profiles.map((k) => {
        const { yes = 0, n = 0 } = cells.get(group(k)) || {};
        return [k, (yes + 4 * overall) / (n + 4)];
      })
    );
  };
  const base = fit((k) => k);
  const ref = test.map((r) => loss(base[r.profile], value(r)));
  const score = (key, label, fit, group = (r) => r.profile) => {
    const predictions = test.map((r) => fit[group(r)]);
    const errors = predictions.map((p, i) => loss(p, value(test[i])));
    return {
      key,
      label,
      fit,
      ...errorSummary(errors, ref),
      predicted: mean(predictions),
      actual: mean(test.map(value)),
    };
  };
  result.scores = [
    score('profile', 'Starting goal alone', base),
    score('overall', 'Training average', Object.fromEntries(profiles.map((k) => [k, overall]))),
    ...controllers.map(({ label }, i) =>
      score(
        'bands-' + i,
        label,
        fit((k) => thirds(probability(index.get(k).outcomes[i])))
      )
    ),
  ];
  // These benchmarks need actual first-session observations. Keep them
  // separate from estimates available before anyone plays.
  if (outcome === 'week') {
    function after(key, label, group, levels) {
      const counts = new Map(levels.map((k) => [k, [0, 0]]));
      for (const r of train) {
        const cell = counts.get(group(r));
        cell[0] += value(r);
        cell[1]++;
      }
      const fit = Object.fromEntries([...counts].map(([k, [y, n]]) => [k, (y + 4 * overall) / (n + 4)]));
      return { ...score(key, label, fit, group), postPlay: true };
    }
    result.scores.push(
      after('retry', 'First free choice', (r) => (binary(r.again) ? r.again : 'missing'), [
        'yes',
        'no',
        'missing',
      ])
    );
    if (survey)
      result.scores.push(
        after('intent', 'Stated intent', (r) => r.intent, ['yes', 'no', 'unknown']),
        after(
          'rating',
          'Reported enjoyment',
          (r) => (r.enjoyment === null ? 'missing' : r.enjoyment >= 6 ? 'high' : 'lower'),
          ['high', 'lower', 'missing']
        )
      );
  }
  return result;
}
function linkCheck(records, profile) {
  const game = new Map(records.filter((x) => x.source === 'game-events').map((x) => [x.token, x]));
  const pairs = records.filter(
    (x) => x.source === 'self-report' && game.has(x.token) && (!profile || profile === x.profile)
  );
  function paired(field) {
    const eligible = pairs.filter((x) => binary(x[field]) && binary(game.get(x.token)[field]));
    return {
      n: eligible.length,
      agree: eligible.filter((x) => x[field] === game.get(x.token)[field]).length,
    };
  }
  return { linked: pairs.length, again: paired('again'), week: paired('week') };
}

export async function evaluate(f, payloads, { source = 'game-events', profile = null } = {}) {
  await verifyForecast(f);
  const records = mergePlayers(invitation(f), payloads);
  valid(sources.includes(source) && (!profile || Object.hasOwn(choices, profile)), 'report selection');
  const { rows, ready, totals } = coverage(f);
  const index = new Map(rows.map((g) => [g.profile, g]));
  const controllers = f.controllers.map((c, i) =>
    f.controllers.some((v, j) => v.label === c.label && i !== j)
      ? { ...c, label: `${c.label} · ${i + 1}${c.model ? ' · ' + c.model : ''}` }
      : c
  );
  const sourceRows = records.filter((r) => r.source === source);
  const selected = sourceRows.filter((r) => !profile || r.profile === profile);
  const survey = source === 'self-report';
  const mismatch = (r) => {
    if (r.firstVisit !== 'yes') return r.firstVisit === 'no' ? 'returning' : 'unknownVisit';
    const g = index.get(r.profile);
    if (!g) return 'unmatched';
    if (g.status !== 'ready') return g.status;
    return null;
  };
  const first = selected.filter((r) => !mismatch(r));
  const explanation = (r) =>
    mismatch(r) || (binary(r.again) ? 'eligible' : r.again === 'unknown' ? 'unknownChoice' : 'noChoice');
  const eligible = first.filter((r) => binary(r.again));
  const profiles = rows.map((g) => {
    const sample = first.filter((r) => r.profile === g.profile);
    const actual = sample.filter((r) => binary(r.again));
    return {
      ...g,
      selected: selected.filter((r) => r.profile === g.profile).length,
      people: responseView(sample, survey),
      predictions: g.outcomes.map((c) => {
        const p = g.status === 'ready' ? probability(c) : null;
        return {
          p,
          brier: mean(actual.map((r) => loss(p, Number(yes(r.again))))),
          ifAllOpenStop: p === null ? null : (c.yes + 1) / (g.n + 2),
          ifAllOpenRetry: p === null ? null : (c.yes + c.open + 1) / (g.n + 2),
        };
      }),
    };
  });
  const allMatched = sourceRows.filter((r) => !mismatch(r));
  return {
    schema: 'the-gauntlet/validation/1',
    study: f.study,
    build: f.build,
    lock: f.lock,
    method: f.method,
    source,
    profile,
    controllers,
    limits: LIMITS,
    ready: ready.length,
    flat:
      ready.length > 1
        ? controllers.flatMap((controller, i) =>
            new Set(ready.map((g) => probability(g.outcomes[i]))).size === 1 ? [controller.label] : []
          )
        : [],
    totals,
    profiles,
    records: records.length,
    sources: countBy(records.map((x) => x.source)),
    selection: selected.length,
    excluded: selected.length - eligible.length,
    reasons: countBy(selected.map(explanation)),
    people: responseView(first, survey),
    linked: linkCheck(records, profile),
    scores: primary(
      eligible,
      index,
      controllers,
      totals,
      first.filter((r) => r.again === 'unknown')
    ),
    exploratory: (survey ? ['week', 'enjoyment'] : ['week']).map((outcome) =>
      explore(allMatched, controllers, index, outcome, survey)
    ),
    interpretation: [
      'First free retry only. Lower squared error is better. These comparisons are descriptive, with no automatic winner.',
      'Only first visits with a supported starting activity and enough simulated choices count. No answers are inferred from missing data.',
      'Seven-day return and high enjoyment are separate exploratory tests across all matched starting goals in this source. Scheduled bot visits are never a human outcome.',
      'Opt-in responses can be biased. Small groups may identify people. Keep this report private until reviewed.',
    ],
  };
}
export function tableRows(result) {
  if (result.profile && !result.profiles.some((g) => g.profile === result.profile))
    return [
      {
        study: result.study,
        forecast: result.lock,
        source: result.source,
        goal: result.profile,
        status: 'unmatched',
        submitted: result.selection,
        eligible: 0,
      },
    ];
  return result.profiles
    .filter((g) => !result.profile || g.profile === result.profile)
    .flatMap((g) =>
      g.outcomes.map((o, i) => ({
        study: result.study,
        forecast: result.lock,
        source: result.source,
        goal: g.profile,
        status: g.status,
        controller: result.controllers[i].label,
        identity: result.controllers[i].fingerprint,
        bots: g.n,
        restarts: o.yes,
        stops: o.no,
        unresolved: o.open,
        predictedRetry: g.predictions[i].p,
        ifAllOpenStop: g.predictions[i].ifAllOpenStop,
        ifAllOpenRetry: g.predictions[i].ifAllOpenRetry,
        submitted: g.selected,
        firstVisitsMatched: g.people.n,
        eligible: g.people.retry.n,
        retries: g.people.retry.yes,
        stopsReported: g.people.retry.no,
        brier: g.predictions[i].brier,
        returns: g.people.later.yes,
        weekAnswers: g.people.later.n,
        enjoymentMean: g.people.enjoyment?.mean ?? null,
        enjoymentN: g.people.enjoyment?.n ?? null,
      }))
    );
}
