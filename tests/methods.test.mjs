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
