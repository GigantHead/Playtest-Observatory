import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { settings, Session } from '../web/engine/session.mjs';
import { agents, PROFILES } from '../web/engine/pilots.mjs';
import { summarize, quantile, trial, wilson, ENDPOINTS, mean } from '../web/engine/analysis.mjs';
import { responseGroups, calibration } from '../web/engine/responses.mjs';
import { probes, selectedCase, PANEL_SIZE } from '../web/engine/probes.mjs';
import { trialCSV, csv } from '../web/engine/outputs.mjs';
import { feedback } from '../lib/library.mjs';
import { seeds, challenges } from '../tools/benchmark.mjs';
import { challengePair, profileAudit, visitDecisions } from '../web/engine/profiles.mjs';
import { decide } from '../web/engine/pilots.mjs';
import { studyPlan, readPlan, preview, transferResults } from '../web/engine/transfer.mjs';
import { PILOTS, predictBehavior, pick, units } from '../web/engine/hypothesis.mjs';
import { pairedStudy } from '../web/engine/paired.mjs';
import { sensitivity } from '../web/engine/sensitivity.mjs';
import { boxes, matchedCases, retest } from '../web/engine/composition.mjs';
import { PROBE_METRICS } from '../web/engine/probes.mjs';
import {
  TARGETS,
  protocol,
  contrastInterval,
  classify,
  audienceResults,
} from '../web/engine/audiences.mjs';

const plan = {
  seed: 127,
  builds: ['standard', 'rush'],
  profile: 'explore',
  skill: '1',
  metric: 'crystals',
  traits: PROFILES.explore.values,
};
const close = (actual, expected, tolerance = 0.001) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected);
function response(participant = randomUUID()) {
  const outcomes = plan.builds.map((build, i) => {
    const [r] = new Session(
      {
        seed: plan.seed,
        count: 1,
        profiles: [plan.profile],
        skill: plan.skill,
        build,
        seconds: 25,
        length: 6,
      },
      false
    )
      .advance(Infinity)
      .rows();
    return { ...r, enjoyment: i ? 3 : 5, challenge: i ? 'high' : 'fit' };
  });
  return {
    participant,
    traits: { [plan.profile]: plan.traits },
    skill: plan.skill,
    seed: plan.seed,
    builds: plan.builds,
    order: 'BA',
    choice: 'A',
    prediction: 'A',
    intended: 'explore',
    audience: 'explore',
    reason: 'discovery',
    outcomes,
  };
}

test('empty or censored denominators stay missing', () => {
  const s = summarize(new Session().rows());
  for (const k of ['first', 'median', 'p90', 'margin', 'clearRate', 'pickupRate', 'reversalRate'])
    assert.equal(s[k], null, k);
  assert.equal(s.completion, 0);
  assert.equal(mean([]), null);
  assert.equal(quantile([], 0), null);
  assert.equal(quantile([8, 2, 4, 1], 0.5), 3);
  assert.equal(wilson(0, 0), null);
  close(wilson(0, 10)[1], 0.2775);
});

test('same build produces exact zero changes at all levels including interactions', () => {
  const progress = [];
  const t = trial({ seed: 2147483647 }, 'standard', 4, (i, n) => progress.push(i / n));
  assert.deepEqual(progress, [0.25, 0.5, 0.75, 1]);
  for (const record of t.pairRecords) assert.deepEqual(record.left, record.right);
  assert.equal(new Set(t.pairRecords.flatMap((b) => b.left.map((row) => row.seed))).size, 12);
  for (const group of [
    ...Object.values(t.stats),
    ...Object.values(t.interactions),
    ...Object.values(t.strata).flatMap(Object.values),
  ]) {
    for (const m of Object.keys(ENDPOINTS)) {
      const x = group[m];
      assert.deepEqual([x.delta, x.lo, x.hi, x.up, x.same, x.down], [0, 0, 0, 0, 4, 0]);
    }
  }
  assert.equal(trialCSV(t).trim().split('\r\n').length, 73);
  assert.throws(() => trial({}, 'standard', 1));
  assert.throws(() => trial({}, 'standard', 257));
});

test('A/B effects are paired by course and skill and keep first pickups distinct', () => {
  const t = trial({}, 'rush', 5);
  const get = (side, key, skill) =>
    t.pairRecords.flatMap((p) =>
      p[side].filter((x) => x.audience === key && (skill === undefined || x.skill === skill))
    );
  for (const profile of t.config.profiles) {
    for (const level of [0, 1, 2, undefined]) {
      const out = level === undefined ? t.stats[profile] : t.strata[profile][level];
      const a = get('left', profile, level),
        b = get('right', profile, level);
      assert.deepEqual(
        a.map((x) => x.seed),
        b.map((x) => x.seed)
      );
      close(out.crystals.delta, mean(b.map((row, i) => row.crystals - a[i].crystals)));
      close(out.firstRate.after, 100 * mean(b.map((row) => row.firstCrystals / row.offers)));
      for (const x of b) assert(x.firstCrystals <= x.crystals && x.crystals <= x.offers && x.offers <= 18);
    }
  }
  assert.equal(t.strata.explore[0].n, 5);
  close(
    t.interactions.explore.crystals.delta,
    t.stats.mastery.crystals.delta - t.stats.explore.crystals.delta,
    0.002
  );
  const c = trial({ count: 2, profiles: ['relax'], skill: '0', seconds: 5 }, 'wall', 2);
  assert.deepEqual(Object.keys(c.strata.relax), ['0']);
  assert.equal(c.strata.relax[0].n, 4);
  assert.ok(Number.isFinite(c.stats.relax.firstRate.delta));
});

test('held aside case never competes in the search and the selected case can be reproduced', () => {
  const d = probes(plan);
  assert.equal(d.rows.length, PANEL_SIZE + 1);
  assert.equal(new Set(d.rows.map((row) => row.seed)).size, d.rows.length);
  assert.equal(d.control.index, 0);
  assert.notEqual(d.selected.index, 0);
  assert.equal(d.selected.seed, 19855440);
  assert.equal(d.opposite, 2);
  assert.deepEqual(
    d.selected.cases.map((x) => x.delta),
    [2, -1, 0]
  );
  assert(
    d.rows
      .slice(1)
      .filter((x) => x.split)
      .every((x) => x.spread <= d.selected.spread)
  );
  assert.deepEqual(
    selectedCase({ plan, mode: 'selected' }, d.selected.seed, plan.builds).example,
    d.selected
  );
  assert.throws(() => selectedCase({ plan, mode: 'selected' }, d.control.seed, plan.builds));
  const same = probes({ ...plan, builds: ['wide', 'wide'] });
  assert.equal(same.opposite, 0);
  assert.equal(same.selected.spread, 0);
  for (const bad of [
    { metric: 'mood' },
    { profile: 'other' },
    { skill: 'mixed' },
    { builds: ['standard', 'double'] },
    { traits: [3] },
  ]) {
    assert.throws(() => probes({ ...plan, ...bad }));
  }
});

test('study scores use anonymous codes and separate ability, trait values and selection', () => {
  const r = feedback(response()),
    repeat = structuredClone(r),
    uncertain = feedback(response());
  repeat.choice = 'both';
  repeat.outcomes[1].enjoyment = null;
  uncertain.choice = 'neither';
  uncertain.prediction = 'none';
  const skill = feedback({ ...response(), skill: '2' }),
    trait = feedback({ ...response(), traits: { explore: [60, 60, 60, 60, 60, 60] } });
  const selection = { mode: 'control', plan };
  const sent = feedback({ ...response(), selection, seed: probes(plan).control.seed });
  const groups = responseGroups([r, repeat, uncertain, skill, trait, sent]);
  assert.equal(groups.length, 4);
  const [group] = groups;
  assert.equal(group.participants, 2);
  assert.equal(group.rows.length, 3);
  assert.equal(group.eligible, 1);
  assert.equal(group.correct, 1);
  assert.deepEqual(group.prefer, { A: 2, tied: 0, B: 0 });
  assert.equal(group.rated, 2);
  assert.equal(calibration(group.rows, 'crystals').search, 0);
  const extra = structuredClone(uncertain);
  extra.outcomes[0].crystals -= 1;
  assert.equal(calibration([r, repeat, extra], 'crystals').search, 0.5);
  assert.throws(() => calibration([r], 'enjoyment'));
  assert.equal('score' in r.outcomes[0], false);
  for (const bad of [
    { participant: 'invalid' },
    { skill: 'mixed' },
    { intended: 'relax' },
    { outcomes: [{}, {}] },
    { traits: {} },
    { builds: ['wall', 'standard'] },
    { selection: { mode: 'custom' } },
    { seed: -1 },
    { choice: 'yes' },
  ]) {
    assert.throws(() => feedback({ ...response(), ...bad }));
  }
});

test('spreadsheet cells quote and neutralize operator-prefixed string labels', () => {
  const result = csv([
    { name: '  =1+1', label: 'x"y', margin: -4 },
    { name: '@name', label: 'a,b', margin: 3 },
  ]);
  assert.ok(result.includes('"\u0027  =1+1","x""y","-4"'));
  assert.ok(result.includes('"\u0027@name"'));
});

test('published parameters and disjoint evaluation splits match the recorded recipe', async () => {
  for (const [code, record] of [
    ['weights', 'training'],
    ['adapted', 'mixed-training'],
    ['varied', 'varied-training'],
    ['guided', 'guided-training'],
  ]) {
    const bytes = await readFile('web/engine/' + code + '.mjs');
    const meta = JSON.parse(await readFile('research/study/' + record + '.json', 'utf8'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), meta.weights_sha256);
    assert.equal(
      meta.history.find((h) => h.epoch === meta.best_epoch).nll,
      Math.min(...meta.history.map((h) => h.nll))
    );
  }
  assert.equal(seeds().length, 64);
  const seen = new Set();
  for (const [base, n] of [
    [10000, 64],
    [30000, 8],
    [70000, 64],
    [93000, 256],
    [14000, 24],
    [34000, 6],
    [86000, 128],
    [62000, 64],
    [52000, 32],
    [21700, 20],
    [40300, 5],
    [78300, 64],
  ]) {
    for (let i = 0; i < n; i++) {
      const ids = new Set(agents(settings({ seed: base + i * 100003 })).map((a) => a.seed));
      assert.equal(ids.size, 3);
      for (const id of ids) {
        assert(!seen.has(id));
        seen.add(id);
      }
    }
  }
});

test('known fault exposure is reported separately from the alerts', () => {
  const t = challenges([70000]);
  for (const row of Object.values(t)) {
    assert.equal(row.falseAlerts, 0);
    assert.equal(row.flagged, row.exposed);
    assert.equal(row.verified, 1);
    assert.equal(row.reproduced, 1);
  }
  assert.equal(t['targeted-retry/stall'].flagged, 9);
  assert(t['search/stall'].exposed < 9);
});

test('repeated answer patterns do not masquerade as independent votes', () => {
  const a = feedback(response()),
    b = { ...a, seed: 9001 },
    c = feedback(response()),
    d = feedback(response());
  c.choice = 'B';
  d.choice = 'unsure';
  const [group] = responseGroups([a, b, a, c, d]);
  assert.equal(group.participants, 3);
  const { all, unique, one, interval, repeatedAnswers, repeatedCourses } = group.sensitivity;
  assert.deepEqual(all, { b: 1, n: 4 });
  assert.deepEqual(unique, { b: 1, n: 2 });
  assert.deepEqual(one, unique);
  assert.equal(repeatedCourses, 1);
  assert.equal(repeatedAnswers, 2);
  close(interval[0], 0.09453);
  close(interval[1], 0.90547);
  assert.equal(responseGroups([d])[0].sensitivity.interval, null);
});

test('change one preference while preserving the original decision conditions', () => {
  const r = new Session(challengePair).advance(Infinity).snapshot();
  const snapshot = JSON.stringify(r);
  let count = 0,
    firstCount = 0;
  visitDecisions(r, ({ a, s, level }, e, first) => {
    const control = decide(s, level, a);
    assert.deepEqual(control, e.data);
    assert.equal(s.t, e.t - 1);
    if (first) firstCount++;
    count++;
  });
  const result = profileAudit(r);
  assert.equal(result.total.n, count);
  assert.equal(result.total.offers, firstCount);
  assert.equal(result.total.intent, 395);
  assert.equal(result.total.routes, 14);
  assert.equal(result.total.intent, result.dimensions[1].intent);
  assert.equal(result.total.routes, result.dimensions[1].routes);
  assert(result.dimensions.every((row, i) => i === 1 || row.n === 0));
  assert.equal(result.groups.length, 3);
  assert.equal(
    result.groups.reduce((sum, g) => sum + g.n, 0),
    count
  );
  assert.equal(JSON.stringify(r), snapshot);
  assert.throws(() => profileAudit(r, 'mastery'));
  assert.throws(() => profileAudit(r, 'bad'));
});
test('profile check treats unsupported preferences and fixed baselines as negative controls', () => {
  const original = challengePair.traits.mastery;
  const traits = { mastery: original, strategy: [...original.slice(0, 4), 100, 0] };
  for (const controller of [
    'search',
    'neural',
    'adapted',
    'varied',
    'guided',
    'reflex',
    'random',
    'direct',
    'idle',
  ]) {
    const r = new Session({ ...challengePair, traits, seconds: 12, controller })
      .advance(Infinity)
      .snapshot();
    const check = profileAudit(r);
    for (const row of [check.total, ...check.groups, ...check.dimensions]) {
      assert.equal(row.intent + row.applied + row.routes, 0);
    }
    assert(check.dimensions[5].n > 0);
    if (['random', 'direct', 'idle'].includes(controller)) {
      const t = profileAudit(r, 'explore');
      assert(!t.flown);
      assert.equal(t.total.intent + t.total.routes, 0);
    }
  }
  const short = new Session({ profiles: ['explore'], count: 1 }).snapshot();
  assert.equal(profileAudit(short).total.n, 0);
  assert.equal(profileAudit(short).contrast, 'mastery');
});

test('explicit and learned goal pilots remain distinguishable and can select a voluntary case', () => {
  const r = new Session({ ...challengePair, controller: 'guided', seconds: 12 })
    .advance(Infinity)
    .snapshot();
  let changed = 0;
  visitDecisions(r, ({ s, level, a }, e) => {
    const ref = decide(s, level, { ...a, controller: 'search' });
    assert.equal(e.data.explicitGoal, true);
    assert.equal(e.data.seeking, ref.seeking);
    assert.equal(e.data.horizon, ref.horizon);
    assert(!('crystalScore' in e.data));
    changed += Number(e.data.intended !== ref.intended);
  });
  assert(changed > 0);
  for (const role of ['guided', 'varied'])
    assert.throws(() => settings({ controller: role, job: 'retry' }));
  const d = probes({ ...plan, panel: 'goals' });
  assert.deepEqual(
    d.selected.cases.map((k) => k.controller),
    ['search', 'varied', 'guided']
  );
  assert.deepEqual(
    selectedCase({ plan: d.plan, mode: 'selected' }, d.selected.seed, plan.builds).example,
    d.selected
  );
  assert.throws(() => probes({ ...plan, panel: 'no-such-panel' }));
  const rows = ['original', 'goals'].map((panel) =>
    feedback({
      ...response(),
      selection: { mode: 'control', plan: { ...plan, panel } },
      seed: d.control.seed,
    })
  );
  assert.equal(responseGroups(rows).length, 2);
  assert.deepEqual(Object.keys(calibration(rows, 'crystals')), [
    'search',
    'neural',
    'adapted',
    'varied',
    'guided',
  ]);
});

test('goal experiment uses identical training examples and reports the stated decision rule', async () => {
  const load = async (name) => JSON.parse(await readFile('research/study/' + name + '.json', 'utf8'));
  const [a, b, d] = await Promise.all(['varied-training', 'guided-training', 'goals'].map(load));
  for (const key of ['training_rows', 'validation_rows', 'shape', 'seed', 'data_sha256'])
    assert.deepEqual(a[key], b[key]);
  assert.notEqual(a.weights_sha256, b.weights_sha256);
  assert.equal(a.explicit_goal, false);
  assert.equal(b.explicit_goal, true);
  const { overall, gains } = d.challenge;
  assert.equal(
    d.primaryPassed,
    Object.values(gains).every((x) => x.lo > 0) &&
      overall.commands.guided.falsePositive <= overall.commands.adapted.falsePositive
  );
  for (const name of ['discovery', 'trained', 'challenge']) {
    const g = d[name];
    assert.equal(g.overall.routes.guided.falseAlarms, 0);
    for (const m of ['commands', 'routes'])
      for (const [k, row] of Object.entries(g.overall[m])) {
        assert.equal(
          row.positions,
          g.bySkill.reduce((n, cell) => n + cell[m][k].positions, 0)
        );
        assert(row.ordered + row.swapped <= row.flagged);
        assert(row.different + row.falseAlarms <= row.positions);
        close(row.correctPair, (row.ordered * 100) / row.different);
      }
  }
});

function targeted(choice, planning, t) {
  const x = feedback({
    ...response(),
    audience: 'custom',
    intended: 'custom',
    prediction: 'none',
    choice,
    traits: { custom: [75, planning, 25, 50] },
    target: TARGETS.planning,
  });
  x.created = new Date(1735689600000 + t).toISOString();
  return x;
}
test('ranges are fixed independently from answers, with explicit overlap and misses', () => {
  const spec = protocol(TARGETS.planning);
  assert.equal(classify(spec, [75, 25, 0, 0]), 'primary');
  assert.equal(classify(spec, [100, 75, 50, 0]), 'contrast');
  assert.equal(classify(spec, [75, 50, 100, 100]), 'outside');
  spec.primary[1] = [0, 75];
  assert.equal(classify(spec, [100, 75, 50, 0]), 'overlap');
  assert.throws(() => protocol({ primary: spec.primary, contrast: spec.primary }));
  assert.throws(() =>
    protocol({
      ...spec,
      contrast: [
        [0, 26],
        [0, 25],
        [0, 50],
        [0, 25],
      ],
    })
  );
  assert.throws(() => classify(spec, [100, null, 0, 25]));
  const first = targeted('A', 25, 1);
  assert.equal(first.traits.custom.length, 4);
  assert.throws(() => feedback({ ...first, prediction: 'A' }));
  assert.throws(() => feedback({ ...first, selection: {} }));
  assert.throws(() => feedback({ ...first, audience: 'mastery' }));
  assert.throws(() => feedback({ ...first, traits: { custom: [50, 60, 70, 80] } }));
  assert.equal(
    audienceResults([
      first,
      { ...first, skill: '2' },
      { ...first, seed: 32 },
      { ...first, target: spec },
      response(),
    ]).length,
    4
  );
  assert.equal(responseGroups([first, { ...first, target: spec }]).length, 2);
  assert(Number.isFinite(calibration([first], 'crystals').guided));
});
test('audience predictions use earlier decisive answers only and preserve abstention', () => {
  const a = targeted('B', 25, 1),
    b = targeted('A', 75, 2),
    c = targeted('B', 0, 3),
    d = targeted('A', 100, 3),
    skip = targeted('skip', 100, 4),
    later = { ...targeted('A', 0, 5), participant: skip.participant },
    other = targeted('neither', 50, 2);
  const [report] = audienceResults([other, later, c, a, skip, d, b]);
  const { primary, contrast, outside } = report.groups;
  assert.equal(report.first, 6);
  assert.equal(report.extra, 1);
  assert.equal(primary.n, 2);
  assert.equal(contrast.n, 2);
  assert.equal(contrast.choices.skip, 1);
  assert.equal(contrast.moreA, 3);
  assert.equal(outside.choices.neither, 1);
  assert.equal(report.interval.delta, 1);
  assert.equal(primary.forecast, 0.75);
  assert.equal(contrast.forecast, 0.25);
  for (const arm of [primary, contrast]) {
    assert.equal(arm.scored, 1);
    close(arm.brier.group, 1 / 9);
    close(arm.brier.other, 4 / 9);
    close(arm.brier.pooled, 0.25);
    assert.equal(arm.brier.even, 0.25);
  }
  const [empty] = audienceResults([skip, a]);
  assert.equal(empty.interval, null);
  assert.equal(empty.groups.primary.brier.group, null);
  assert.equal(empty.groups.contrast.forecast, null);
  const [wrong] = audienceResults([a, b, { ...c, choice: 'A' }, { ...d, choice: 'B' }]);
  assert(wrong.groups.primary.brier.group > wrong.groups.primary.brier.other);
  assert.deepEqual(audienceResults([a, b, c, d, skip, later, other]), [report]);
});

test('difference intervals reduce to zero contrast with equal arms and reflect under arm swap', () => {
  assert.equal(contrastInterval({ n: 0 }, { n: 2, b: 1 }), null);
  const same = contrastInterval({ n: 32, b: 16 }, { n: 32, b: 16 });
  close(same.delta, 0);
  close(same.limits[0], -same.limits[1]);
  for (let n = 1; n <= 20; n++)
    for (let b = 0; b <= n; b++) {
      const x = { n, b },
        y = { n: 7, b: 6 };
      const f = contrastInterval(x, y),
        g = contrastInterval(y, x);
      assert(f.limits[0] >= -1 - 1e-10 && f.limits[1] <= 1 + 1e-10);
      assert(f.limits[0] <= f.delta + 1e-10 && f.limits[1] >= f.delta - 1e-10);
      close(f.limits[0], -g.limits[1], 1e-9);
      close(f.limits[1], -g.limits[0], 1e-9);
    }
});

const hypothesis = { controller: 'search', metric: 'crystals', primary: 'higher', contrast: 'higher' };
const planning = studyPlan({ ...plan, target: { ...TARGETS.planning, hypothesis } });

test('audience plans keep only the study design, check keys and require an exclusive example', () => {
  const extra = structuredClone(planning);
  extra.participant = randomUUID();
  extra.target.annotations = ['unrelated'];
  extra.target.hypothesis.choice = 'A';
  const clean = readPlan(JSON.stringify(extra));
  assert.deepEqual(clean, planning);
  assert.deepEqual(
    preview(clean).map((x) => x.values),
    [
      [75, 0, 50, 50],
      [75, 75, 50, 50],
    ]
  );
  assert.equal(preview({ ...clean, target: TARGETS.planning })[0].flights.length, 0);
  const contained = structuredClone(clean);
  contained.target.primary[1] = [0, 100];
  assert.deepEqual(preview(contained)[1], { arm: 'contrast', values: null, flights: [] });
  assert.throws(() => pairedStudy(contained, '0'), /exclusive/);
  assert.throws(() => pairedStudy(clean, 'mixed'));
  assert.throws(() => readPlan('['));
  assert.throws(() => readPlan(' '.repeat(16385)));
  assert.throws(() => readPlan(JSON.stringify({ ...clean, schema: 'new' })));
  for (const unsafe of [
    { seed: -1 },
    { builds: ['double', 'wall'] },
    { builds: ['__proto__', 'rush'] },
    { seed: '127' },
  ])
    assert.throws(() => studyPlan({ ...clean, ...unsafe }));
  for (const unsafe of [
    { primary: 'B' },
    { contrast: 'constructor' },
    { controller: 'idle' },
    { metric: '__proto__' },
    { metric: 'score' },
  ])
    assert.throws(() =>
      studyPlan({ ...clean, target: { ...clean.target, hypothesis: { ...hypothesis, ...unsafe } } })
    );
});

test('the two synthetic examples and midpoint replay exactly, including after backward jumps', () => {
  const w = pairedStudy(planning, '0');
  assert.deepEqual(w.splits, [12, 12]);
  const first = w.seek(12);
  assert.deepEqual(
    first.map((f) => f.lane.decision.data.move),
    [1, 1, -1, -1, 1, -1]
  );
  assert.deepEqual(
    w.seek(750).map((f) => f.score),
    [5, 5, 0, 1, 5, 4]
  );
  assert.throws(() => w.seek(751));
  assert.throws(() => w.seek(-1));
  assert.throws(() => w.seek(1.1));
  const ms = Object.keys(PROBE_METRICS);
  for (const [i, controller] of PILOTS.entries())
    for (const [k, skill] of ['0', '1', '2'].entries()) {
      const h = { ...hypothesis, controller, metric: ms[(3 * i + k) % ms.length] };
      const config = { ...planning, seed: 999 + i, target: { ...planning.target, hypothesis: h } };
      const [primary, contrast] = preview(config).map((p) => p.flights[k]);
      const check = pairedStudy(config, skill);
      const snapshot = (t) => check.seek(t).map(({ lane: l }) => ({ ...l.s }));
      const start = snapshot(0),
        early = snapshot(121);
      const final = check.seek(check.end);
      assert(final.every((f) => f.done));
      assert.deepEqual(
        final.map((f) => f.score),
        [...primary.matched, ...contrast.matched, ...primary.neutral]
      );
      assert.deepEqual(contrast.neutral, primary.neutral);
      assert.deepEqual(snapshot(121), early);
      assert.deepEqual(snapshot(0), start);
      assert.deepEqual(
        check.seek(check.end).map((f) => f.score),
        final.map((f) => f.score)
      );
    }
});

function plannedResponse(planningValue, choice, t) {
  const r = {
    ...targeted(choice, planningValue, t),
    ...planning,
    skill: '0',
    traits: { custom: [75, planningValue, 50, 50] },
  };
  r.forecast = predictBehavior(r, r.traits.custom, classify(r.target, r.traits.custom));
  const validated = feedback(r);
  return { ...validated, created: r.created };
}
test('the server checks forecasts from intake only, abstains on ties, and rejects modified inputs', () => {
  const a = plannedResponse(75, 'B', 2),
    b = plannedResponse(0, 'A', 3);
  assert.deepEqual(a.forecast, {
    version: 1,
    arm: 'contrast',
    matched: [0, 1],
    neutral: [5, 4],
    prediction: 'B',
    control: 'A',
  });
  assert.equal(b.forecast.prediction, null);
  assert.equal(plannedResponse(50, 'A', 1).forecast, undefined);
  assert.equal(predictBehavior(a, a.traits.custom, 'overlap'), null);
  assert.equal(pick([5, 7], 'lower'), 'A');
  assert.equal(pick([7, 5], 'lower'), 'B');
  assert.equal(pick([6, 6], 'higher'), null);
  assert.equal(units(45, 'idleTicks'), 1.5);
  const flipped = feedback({ ...a, choice: 'A', order: 'AB', outcomes: a.outcomes.slice().reverse() });
  assert.deepEqual(flipped.forecast, a.forecast);
  const sham = { ...a, builds: ['swift', 'swift'] };
  const same = predictBehavior(sham, a.traits.custom, 'contrast');
  assert.equal(same.prediction, null);
  assert.equal(same.control, null);
  for (const bad of [
    undefined,
    { ...a.forecast, matched: [2, 3] },
    { ...a.forecast, control: 'B' },
    { ...a.forecast, arm: 'primary' },
  ]) {
    assert.throws(() => feedback({ ...a, forecast: bad }), /pre-play/);
  }
  assert.throws(() => feedback({ ...a, target: TARGETS.planning }), /pre-play/);
});
test('profile and midpoint comparisons separate behavior change, replay choice and coverage', () => {
  const a = plannedResponse(75, 'B', 1),
    b = plannedResponse(0, 'A', 2),
    c = plannedResponse(75, 'skip', 3);
  const observed = (r, values) => ({
    ...r,
    outcomes: r.outcomes.map((o, i) => ({ ...o, crystals: values[i] })),
  });
  const [g] = transferResults([
    observed(a, [3, 2]),
    observed(b, [1, 1]),
    observed(c, [0, 1]),
    { ...a, created: c.created, choice: 'A' },
  ]);
  const p = g.groups.contrast.pilot,
    q = g.groups.primary.pilot;
  assert.equal(g.extra, 1);
  assert.deepEqual(p.directions, { n: 2, correct: 1 });
  assert.deepEqual(p.matched, { n: 1, correct: 1 });
  assert.deepEqual(p.achieved, { n: 1, correct: 0 });
  assert.deepEqual(p.neutral, { n: 1, correct: 0 });
  assert.deepEqual([p.split, p.matchedWinsOnSplit, p.shared, p.skipped], [1, 1, 1, 1]);
  assert.equal(q.matched.n, 0);
  assert.deepEqual(q.directions, { n: 1, correct: 1 });
  assert.equal(q.pilotTies, 1);
  assert.equal(q.actualTies, 1);
  assert.equal(q.neutral.correct, 1);
  assert.equal(q.shared, 0);
  for (const r of [a, b, c]) assert(!JSON.stringify(g).includes(r.participant));
});
test('other-course forecasts use earlier codes exclusively and freeze on the earliest saved row of any kind', () => {
  const a = targeted('B', 25, 1),
    b = targeted('A', 75, 2);
  const next = (choice, v, t, seed) => ({ ...targeted(choice, v, t), seed });
  const simultaneous = next('A', 75, 2, 300);
  const missed = next('neither', 50, 3, 400);
  const c = next('B', 25, 4, 400),
    d = next('A', 75, 5, 400);
  const q = next('skip', 0, 6, 500),
    again = { ...next('A', 0, 7, 500), participant: q.participant };
  const more = [next('A', 25, 8, 500), next('B', 100, 9, 500), next('B', 0, 10, 400)];
  const rows = [a, b, simultaneous, missed, c, d, q, again, ...more];
  const [r] = transferResults(rows);
  assert.deepEqual(transferResults(rows.slice().reverse()), [r]);
  assert.equal(r.first, 10);
  assert.equal(r.extra, 1);
  assert.equal(r.outside, 1);
  assert.equal(r.courses[0].forecast, null);
  assert.equal(r.courses[1].forecast, null);
  assert.deepEqual(r.courses[2].forecast, { primary: 2 / 3, contrast: 1 / 4, pooled: 2 / 5 });
  assert.deepEqual(r.courses[3].forecast, { primary: 3 / 4, contrast: 1 / 5, pooled: 3 / 7 });
  assert.deepEqual(r.courses[2].observed.primary, { n: 2, b: 2 });
  const p = r.groups.primary;
  assert.deepEqual([p.decisive, p.scored, p.courseCount, p.improved], [4, 3, 2, 1]);
  close(p.own, (2 / 9 + 9 / 16) / 3);
  close(p.other, ((2 * 9) / 16 + 1 / 25) / 3);
  close(p.pooled, ((2 * 9) / 25 + 9 / 49) / 3);
  close(p.byCourse, (9 / 25 - 1 / 9 + 9 / 49 - 9 / 16) / 2);
  assert.notEqual(p.byCourse, p.gain);
  assert.equal(p.even, 0.25);
  assert.equal(p.pilot, null);
  assert.equal(r.groups.contrast.scored, 2);
  assert.equal(transferResults([a, c])[0].groups.primary.own, null);
  const [trainOnly] = transferResults([a, b, c, d]);
  for (const arm of Object.values(trainOnly.groups)) {
    close(arm.own, 1 / 9);
    close(arm.other, 4 / 9);
    close(arm.pooled, 0.25);
    assert(arm.gain > 0);
  }
  const overlap = protocol(TARGETS.planning);
  overlap.primary[1] = [0, 75];
  assert.equal(transferResults([{ ...b, target: overlap }])[0].overlap, 1);
  assert.equal(
    transferResults([
      a,
      response(),
      { ...b, skill: '0' },
      { ...a, builds: a.builds.slice().reverse() },
      { ...a, target: overlap },
      plannedResponse(25, 'A', 2),
    ]).length,
    5
  );
});

test('the full grid distinguishes interest settings and simulates the exact nearest opposing pair', async () => {
  const g = await sensitivity(planning);
  assert.deepEqual(g.membership, { primary: 100, contrast: 100, overlap: 0, outside: 425 });
  assert.equal(g.results.length, 6);
  const r = g.results[1];
  assert.equal(r.arm, 'contrast');
  assert.deepEqual(r.counts, { A: 28, tie: 64, B: 8 });
  assert.deepEqual(
    r.edges.map((e) => [e.n, e.opposite, e.tieBoundary]),
    [
      [50, 2, 14],
      [50, 2, 14],
      [80, 7, 31],
      [80, 5, 8],
    ]
  );
  assert.deepEqual(r.example, { values: [75, 75, 50, 50], outcomes: [0, 1], pick: 'B' });
  assert.equal(r.nearest.steps, 1);
  assert.deepEqual(r.nearest.example[0].values, [75, 75, 50, 75]);
  assert.equal(g.results[0].nearest, null);
  const within = { pair: r.nearest.example.map((x) => x.values), arm: 'contrast' };
  const w = pairedStudy(planning, '0', within);
  assert.throws(() => pairedStudy(planning, '0', { ...within, arm: 'primary' }), /same audience/);
  assert.deepEqual(w.splits, [67, null]);
  assert.deepEqual(
    w.seek(w.end).map((f) => f.score),
    [4, 1, 0, 1, 5, 4]
  );
  const ordered = preview(planning);
  for (const [i, t] of g.results.entries()) {
    const p = ordered[i % 2].flights[Number(t.skill)];
    assert.equal(t.example.pick, p.prediction);
    assert.equal(t.midpoint.pick, p.control);
    const set = new Set();
    for (const j of t.rows) {
      assert.equal(classify(planning.target, j.values), t.arm);
      set.add(j.values.join('/'));
    }
    assert.equal(set.size, 100);
  }
  assert.equal(await sensitivity(planning, (done) => done < 16), null);
  await assert.rejects(sensitivity({ ...planning, target: TARGETS.planning }), /pilot prediction/);
});
test('overlap, missing corners and sham builds never invent a reversal', async () => {
  const p = structuredClone(planning);
  p.target.primary[1] = [0, 75];
  p.builds = ['rush', 'rush'];
  const g = await sensitivity(p);
  assert.deepEqual(g.membership, { primary: 150, contrast: 50, overlap: 50, outside: 375 });
  for (const r of g.results) {
    assert.equal(r.counts.tie, r.rows.length);
    assert(!r.nearest);
    for (const e of r.edges) assert(!e.opposite && !e.tieBoundary);
    for (const cut of matchedCases(r.rows)) assert(!cut.reversed && !cut.example);
  }
  const corner = [
    [0, 0, 0, 0],
    [0, 25, 0, 0],
    [25, 0, 0, 0],
    [25, 25, 0, 0],
  ];
  assert.equal(boxes(corner.slice(0, 3))[2].length, 0);
  const [c] = matchedCases(corner.map((values, i) => ({ values, pick: ['A', 'B', 'B', 'A'][i] })));
  assert.deepEqual([c.count, c.reversed, c.unanimous], [1, 1, 1]);
  assert.deepEqual(c.example.sums, [-2, 2]);
});
test('identical lower dimensional counts can hide different votes and fail the next course', async () => {
  const plan = { ...planning, seed: 1510000001 };
  const r = (await sensitivity(plan)).results[1];
  const studies = matchedCases(r.rows);
  assert.deepEqual(
    studies.map((k) => k.count),
    [825, 500, 100]
  );
  const check = studies[1];
  assert.equal(check.reversed, 40);
  assert.equal(check.unanimous, 0);
  assert.deepEqual(check.example.sums, [-1, 2]);
  for (const { k, example } of studies) {
    if (!example) continue;
    for (let mask = 1; mask < 16; mask++) {
      const selected = [0, 1, 2, 3].filter((j) => mask & (1 << j));
      if (selected.length >= k) continue;
      const [a, b] = example.groups.map((side) =>
        side.map((x) => selected.map((j) => x.values[j]).join('/')).sort()
      );
      assert.deepEqual(a, b);
    }
  }
  const file = JSON.parse(await readFile('research/study/joint.json', 'utf8'));
  const primary = file.groups['contrast-newcomer'].bySize[3];
  assert.deepEqual(primary.first, { seed: plan.seed, ...check.example });
  assert.equal(primary.seeds, 92);
  assert.equal(primary.transfer.same, 2);
  assert.equal(primary.transfer.eligible, 47);
  assert(!primary.transfer.passed);
  const recheck = await retest(plan, r, check);
  assert.deepEqual(recheck.counts, { same: 0, flipped: 0, agree: 17, tie: 7 });
  assert.equal(new Set([plan.seed, ...recheck.courses.map((x) => x.seed)]).size, 25);
  for (const c of recheck.courses) {
    const coords = (pair) => pair.groups.map((a) => a.map((v) => v.values));
    assert.deepEqual(coords(c), coords(check.example));
  }
  assert.equal(await retest(plan, r, check, () => false), null);
  await assert.rejects(retest(plan, r, { example: null }), /opposite/);
});
