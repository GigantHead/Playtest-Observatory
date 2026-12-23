import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gameEntry,
  player,
  mergePlayers,
  collection,
  newPlayerCode,
  startPlayer,
  pairing,
  ENTRY,
  activities,
} from '../web/engine/participant.mjs';
import { coverage, freezeStudy, invitation, verifyForecast } from '../web/engine/forecast.mjs';
import { evaluate, tableRows } from '../web/engine/validation.mjs';
import { orderGroups, reviewBudget } from '../web/engine/review-budget.mjs';
import { workedExample } from '../web/live/worked-example.mjs';
import { csv } from '../web/engine/csv.mjs';
import { rosterKeys } from '../web/engine/population.mjs';

const near = (a, b) => assert(Math.abs(a - b) < 1e-10, a + ' differs from ' + b);
const scenario = () => {
  const profiles = ['speedrunner', 'strategist', 'duelist', 'pathfinder'];
  const planners = [
    { id: 'native', label: 'Native', model: '' },
    { id: 'scout', label: 'Scout', model: '' },
  ];
  const decisions = [
    ['yyyn', 'ynnp', 'yyyy', 'yynn'],
    ['nnny', 'nyny', 'nnnn', 'nyuo'],
  ];
  const first = { y: 'restarted', n: 'stopped', p: 'pending', u: 'unreached', o: 'pending' };
  const visits = Object.fromEntries(
    decisions.map((d, k) => [
      k + '-fresh',
      profiles.flatMap((persona, i) =>
        Array.from(d[i], (t, j) => ({
          persona,
          number: i * 4 + j + 1,
          seed: j + i * 4,
          tier: 1,
          visits: 0,
          startSkill: 55,
          first: first[t],
        }))
      ),
    ])
  );
  return {
    planners,
    visits,
    profiles: 16,
    unsupported: [2],
    fingerprints: ['a'.repeat(64), 'b'.repeat(64)],
    id: '12345678-1234-40ab-89cd-123456789abc',
    build: '0'.repeat(64),
    engine: '1'.repeat(64),
    pilot: '2'.repeat(64),
    strategyRevision: '3'.repeat(64),
    config: { adapt: true, offset: 0, seed: 7, steps: 120, maps: 'varied', count: 4 },
    board: 8,
    browser: 'fixture',
    completed: '2000-01-01T00:00:00.000Z',
    checks: 3,
  };
};
const forecast = await freezeStudy(scenario()),
  invite = invitation(forecast);
const event = (fields = {}) => ({
  ...invite,
  schema: ENTRY,
  source: 'game-events',
  consent: true,
  token: newPlayerCode(),
  profile: 'speedrunner',
  firstVisit: 'yes',
  again: 'yes',
  week: 'pending',
  ...fields,
});
const report = (fields) =>
  event({
    source: 'self-report',
    secondary: null,
    after: 'solver',
    enjoyment: 7,
    frustration: null,
    intent: 'yes',
    reason: 'learn',
    weekReason: 'skip',
    ...fields,
  });
const day = 86400000;
test('fresh forecasts require the same seats and boards. Returning and practice data are excluded', async () => {
  assert.deepEqual(Object.keys(activities), rosterKeys);
  const s = scenario();
  s.visits['0-returning'] = [{ first: 'restarted' }];
  assert.deepEqual(await freezeStudy(s), forecast);
  const row = s.visits['1-fresh'][2];
  for (const [k, v] of Object.entries({
    number: 9,
    seed: 200,
    persona: 'roleplayer',
    tier: 'Expert',
    startSkill: 91,
    first: 'lost',
    visits: 3,
  })) {
    const original = row[k];
    row[k] = v;
    await assert.rejects(freezeStudy(s), /matched/);
    row[k] = original;
  }
  s.visits['1-fresh'].pop();
  await assert.rejects(freezeStudy(s), /coverage/);
});
test('a forecast detects content drift, count mismatches and altered rosters', async () => {
  const f = structuredClone(forecast);
  f.groups[0].outcomes[0].yes = 50;
  await assert.rejects(verifyForecast(f), /totals/);
  const reordered = Object.fromEntries(Object.entries(forecast).reverse());
  await verifyForecast(reordered);
  await assert.rejects(verifyForecast({ ...forecast, steps: 60 }), /fingerprint/);
  await assert.rejects(
    verifyForecast({ ...forecast, controllers: [forecast.controllers[0], forecast.controllers[0]] }),
    /duplicate/
  );
  const { ready, totals } = coverage(forecast);
  assert.deepEqual(
    ready.map((g) => g.profile),
    ['speedrunner', 'strategist']
  );
  assert.deepEqual(totals, [
    { yes: 4, no: 3, open: 1 },
    { yes: 3, no: 5, open: 0 },
  ]);
});
test('unique, consenting codes are bound to one study. Follow-ups may complete pending answers only', () => {
  const first = report(),
    week = { ...first, week: 'yes', weekReason: 'discover' },
    paired = event({ token: first.token });
  for (const file of [
    null,
    [],
    { ...first, token: 'person' },
    { ...first, name: 'private' },
    { ...first, weekReason: 'time' },
    { ...first, reason: 'bad' },
    { ...first, firstVisit: true },
    { ...first, secondary: first.profile },
    { ...first, consent: false },
    { ...first, frustration: 0 },
    { ...first, enjoyment: 8 },
    { ...first, source: 'simulated' },
    { ...first, build: '8'.repeat(64) },
    { ...first, lock: '9'.repeat(64) },
  ])
    assert.throws(() => player(file, invite));
  const expected = [paired, week];
  const value = collection(invite, [week, first, paired, paired]);
  assert.deepEqual(value.players, expected);
  assert.deepEqual(mergePlayers(invite, [first, value, week]), expected);
  assert.throws(() => mergePlayers(invite, [value, { ...week, week: 'no' }]), /duplicate/);
  assert.throws(() => mergePlayers(invite, [first, { ...week, enjoyment: 3 }]), /duplicate/);
  assert.throws(() => mergePlayers(invite, [first, { ...paired, profile: 'solver' }]), /conflicting/);
  assert.throws(() => mergePlayers(invite, [{ ...value, study: 'other' }]), /collection/);
});
test('SDK does not silently record, infer retry from a reset or count a scheduled return', () => {
  const link = { ...invite, token: newPlayerCode(), profile: 'speedrunner', firstVisit: 'yes' };
  const params = { build: invite.build, link, optIn: true };
  assert.throws(() => startPlayer(invite, { ...params, optIn: false }), /consent/);
  assert.throws(() => startPlayer(invite, { ...params, build: 'other' }), /build/);
  assert.throws(() => pairing(invite, { ...link, profile: 'unknown-activity' }));
  assert.throws(() => startPlayer(invite, { ...params, firstVisit: 'no' }));
  const p = startPlayer(invite, params);
  assert.equal(p.token, link.token);
  assert.throws(() => p.retry(1));
  assert.throws(() => p.snapshot({ coveredThroughMs: 3 }));
  p.offer(50);
  assert.throws(() => p.offer(52));
  assert.throws(() => p.retry(49));
  p.retry(54);
  assert.throws(() => p.stop(60));
  assert.equal(p.snapshot({ coveredThroughMs: 60 }).again, 'yes');
  p.visit(day - 1, true);
  p.visit(day, false);
  assert.equal(p.snapshot({ coveredThroughMs: 7 * day, followupAvailable: true }).week, 'no');
  assert.equal(p.snapshot({ coveredThroughMs: 7 * day }).week, 'unavailable');
  p.visit(7 * day, true);
  assert.equal(p.snapshot({ coveredThroughMs: 7 * day }).week, 'yes');
  p.discard();
  assert.throws(() => p.snapshot({ coveredThroughMs: 7 * day }));
  const before = startPlayer(invite, { ...params, link: undefined, firstVisit: 'yes', profile: 'solver' });
  before.stop(33);
  assert.equal(before.snapshot({ coveredThroughMs: 35 }).again, 'unavailable');
});
test('event packet checks monotone time, observation horizon, censoring and absence of additional telemetry', () => {
  const opts = {
    optIn: true,
    firstVisit: 'yes',
    profile: 'speedrunner',
    token: newPlayerCode(),
    coveredThroughMs: day,
    followupAvailable: true,
  };
  const start = { type: 'start', ms: 0 };
  const read = (events, options) => gameEntry(invite, { ...opts, events: [start, ...events], ...options });
  const sequence = [
    { type: 'choice', ms: 50 },
    { type: 'leave', ms: 51 },
    { type: 'visit', ms: day, voluntary: true },
  ];
  assert.equal(read(sequence).again, 'no');
  assert.equal(read(sequence).week, 'pending');
  assert.equal(read(sequence, { coveredThroughMs: 7 * day }).week, 'yes');
  assert.equal(
    read([{ type: 'visit', ms: 7 * day + 1, voluntary: true }], { coveredThroughMs: 8 * day }).week,
    'no'
  );
  for (const q of [
    [{ type: 'retry', ms: 10 }],
    [
      { type: 'choice', ms: 55 },
      { type: 'leave', ms: 5 },
    ],
    [{ type: 'visit', ms: 3 }],
    [{ type: 'choice', ms: 10, key: 'e' }],
  ])
    assert.throws(() => read(q));
});
test('identical eligible players across controllers, fixed references, disjoint exclusions and private aggregates', async () => {
  const known = [event(), event(), event({ again: 'no' }), event({ profile: 'strategist', again: 'no' })];
  const excluded = [
    event({ profile: 'duelist' }),
    event({ profile: 'pathfinder' }),
    event({ profile: 'solver' }),
    event({ profile: 'other' }),
    event({ firstVisit: 'no' }),
    event({ firstVisit: 'unknown' }),
    event({ again: 'unavailable' }),
    event({ again: 'unknown' }),
  ];
  const rows = [...known, ...excluded, known[0], report({ token: known[0].token, again: 'no' })];
  const r = await evaluate(forecast, rows);
  assert.equal(r.selection, 12);
  assert.equal(r.records, 13);
  assert.equal(r.people.n, 6);
  assert.equal(r.excluded, 8);
  assert.equal(r.scores[0].n, 4);
  assert.equal(r.linked.again.n, 1);
  assert.equal(r.linked.again.agree, 0);
  assert(r.scores.every((x) => x.n === 4 && x.actual === 0.5));
  assert.deepEqual(r.reasons, {
    absent: 1,
    eligible: 4,
    noChoice: 1,
    returning: 1,
    thin: 1,
    unknownChoice: 1,
    unknownVisit: 1,
    unmatched: 1,
    unsupported: 1,
  });
  const [native, pooled, scout, pooledScout, coin] = r.scores;
  // 2 yes at 4/6, 1 no at 4/6 and 1 no at 2/5. Independently computed.
  near(native.brier, (2 / 9 + 4 / 9 + 4 / 25) / 4);
  near(native.equalProfileError, (2 / 9 + 4 / 25) / 2);
  near(r.profiles[4].predictions[0].ifAllOpenStop, 2 / 6);
  near(r.profiles[4].predictions[0].ifAllOpenRetry, 3 / 6);
  near(pooled.predicted, 5 / 9);
  near(pooledScout.predicted, 0.4);
  near(scout.brier, (8 / 9 + 1 / 9 + 1 / 4) / 4);
  near(coin.brier, 0.25);
  near(scout.delta, scout.brier - native.brier);
  near(
    scout.se,
    Math.sqrt([1 / 3, 1 / 3, -1 / 3, 0.09].reduce((s, d) => s + (d - scout.delta) ** 2, 0) / 12)
  );
  const single = await evaluate(forecast, rows, { profile: 'speedrunner' });
  near(single.scores[1].predicted, 5 / 9);
  assert.equal(single.scores[0].n, 3);
  assert.equal(
    r.scores[0].calibration.reduce((n, b) => n + b.n, 0),
    4
  );
  const files = JSON.stringify(r) + csv(tableRows(r));
  assert(rows.every((p) => !files.includes(p.token)));
  assert.equal((await evaluate(forecast, [])).scores[0].brier, null);
  assert.equal((await evaluate(forecast, rows, { source: 'self-report' })).scores[0].se, null);
  const out = await evaluate(forecast, rows, { profile: 'other' });
  assert.equal(out.reasons.unmatched, 1);
  assert.equal(out.scores[0].n, 0);
});

test('held-out outcomes cannot affect fitted predictions. Split stays the same across sources and filters', async () => {
  const { f, players } = await workedExample();
  const source = 'self-report';
  const changed = players.map((r) =>
    parseInt(r.token.slice(0, 2), 16) >= 170 && r.source === source
      ? {
          ...r,
          enjoyment: r.enjoyment >= 6 ? 1 : 7,
          week: r.week === 'yes' ? 'no' : r.week === 'no' ? 'yes' : r.week,
        }
      : r
  );
  const results = await evaluate(f, players, { source });
  const other = await evaluate(f, changed, { source, profile: 'speedrunner' });
  for (const [i, x] of results.exploratory.entries()) {
    assert(x.ready);
    const y = other.exploratory[i];
    assert.deepEqual(
      x.scores.map((s) => s.fit),
      y.scores.map((s) => s.fit)
    );
    assert.notEqual(x.scores[0].brier, y.scores[0].brier);
    assert.equal(x.missing + x.train + x.test, x.n);
  }
  const few = await evaluate(f, players.slice(0, 40), { source });
  assert(few.exploratory.every((x) => !x.ready && !x.scores.length));
  const games = await evaluate(f, players);
  const first = results.exploratory[0];
  assert.deepEqual(
    games.exploratory[0].scores.filter((x) => !x.postPlay),
    first.scores.filter((x) => !x.postPlay)
  );
  assert.deepEqual(
    first.scores.filter((x) => x.postPlay).map((x) => x.key),
    ['retry', 'intent', 'rating']
  );
});
test('exploratory loss uses known week answers even without an immediate choice and cannot train below the threshold', async () => {
  const rows = Array.from({ length: 30 }, (_, i) =>
    report({
      token: (i < 20 ? 'a9' : 'aa') + '000000-0000-4000-8000-' + i.toString().padStart(12, '0'),
      profile: i % 2 ? 'speedrunner' : 'strategist',
      again: 'unknown',
      week: i % 2 ? 'yes' : 'no',
      enjoyment: i % 2 ? 6 : 5,
    })
  );
  const opt = { source: 'self-report' };
  const all = await evaluate(forecast, rows, opt);
  assert.equal(all.scores[0].n, 0);
  for (const r of all.exploratory) {
    assert.equal(r.train, 20);
    assert.equal(r.test, 10);
    near(r.scores[0].brier, 1 / 49);
    near(r.scores[1].brier, 0.25);
    near(r.scores[2].brier, 1 / 49);
    near(r.scores[3].brier, 0.25);
  }
  for (const i of [19, 20]) {
    const partial = await evaluate(
      forecast,
      rows.filter((_, k) => k !== i),
      opt
    );
    assert(!partial.exploratory[0].ready);
  }
});
test('the CPU shortlist is fixed before considering extra-model results and counts disagreements that it misses', () => {
  const study = scenario();
  study.planners.push({ id: 'local', label: 'Other', model: 'sample' });
  study.visits['2-fresh'] = structuredClone(study.visits['0-fresh']);
  study.visits['2-fresh'][1].first = 'stopped';
  study.visits['2-fresh'][12].first = 'stopped';
  study.comparisons = [1, 2].map((i) => ({
    a: i + '-fresh',
    b: '0-fresh',
    rows: Array.from({ length: 16 }, (_, k) => ({ changed: k % 4, shared: 15 })),
  }));
  const r = reviewBudget(study);
  assert.deepEqual(r.selected, [1]); // Four CPU conflicts, earlier group breaks the tie.
  assert.equal(r.extra[0].decisions.total, 2);
  assert.equal(r.extra[0].decisions.missed, 1);
  const copy = structuredClone(study);
  for (const row of copy.visits['2-fresh']) row.first = 'unreached';
  assert.deepEqual(reviewBudget(copy).ranked, r.ranked);
  assert.deepEqual(orderGroups([]).selected, []);
  assert.equal(
    orderGroups(
      Array.from({ length: 6 }, (_, i) => ({
        group: i + 1,
        left: 'pending',
        right: 'pending',
        changed: i,
        shared: 7,
      }))
    ).selected.length,
    2
  );
});

test('missing-choice bounds match enumeration over all common outcomes and eligibility subsets', async () => {
  const base = [
    event({ again: 'no' }),
    event({ again: 'yes', profile: 'strategist' }),
    event({ again: 'unavailable' }),
    event({ firstVisit: 'no', again: 'unknown' }),
  ];
  const unknown = ['strategist', 'speedrunner', 'speedrunner', 'strategist'].map((profile) =>
    event({ again: 'unknown', profile })
  );
  const observed = (await evaluate(forecast, [...base, ...unknown])).scores[2].sensitivity;
  assert.equal(observed.unknown, 4);
  // Independent closed-form point loss for the known 2 and all 3^4
  // combinations. Excluded and returning players never enter the bound.
  for (const [key, pred] of [
    ['vsNative', [2 / 3, 2 / 5]],
    ['vsPooled', [0.4, 0.4]],
    ['vsHalf', [0.5, 0.5]],
  ]) {
    const d = (i, y) => ([1 / 3, 0.5][i] - y) ** 2 - (pred[i] - y) ** 2;
    const known = d(0, 0) + d(1, 1);
    const values = [];
    for (let k = 0; k < 3 ** 4; k++) {
      let sum = known,
        n = 0;
      for (const [i, group] of [1, 0, 0, 1].entries()) {
        const action = Math.floor(k / 3 ** i) % 3;
        if (!action) continue;
        n++;
        sum += d(group, action - 1);
      }
      values.push({ n, delta: sum / (n + 2) });
    }
    near(observed[key].observed, known / 2);
    near(observed[key].low, Math.min(...values.map((v) => v.delta)));
    near(observed[key].high, Math.max(...values.map((v) => v.delta)));
    const changed = values.filter((v) => v.delta * Math.sign(known) <= 1e-12);
    assert.equal(observed[key].minToErase, changed.length ? Math.min(...changed.map((v) => v.n)) : null);
  }
  const empty = await evaluate(forecast, unknown);
  assert.equal(empty.scores[0].sensitivity.vsHalf, null);
  assert.equal((await evaluate(forecast, base)).scores[0].sensitivity.vsNative.minToErase, 0);
});
