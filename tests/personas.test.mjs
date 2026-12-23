import test from 'node:test';
import assert from 'node:assert/strict';
import { cards, cardAsset, version } from '../lib/live-cards.mjs';
import { inputPlan } from '../lib/bridge.mjs';
import {
  buildRoster,
  defaults,
  fromPlan,
  validateMix,
  assign,
  axes,
  presets,
  rosterKeys,
} from '../web/engine/population.mjs';
import { outcomes, update } from '../web/engine/motivation.mjs';
import { validMethods, practice } from '../web/engine/technique.mjs';
import { twin, matchReports, controlInputs } from '../web/engine/matched.mjs';
import {
  SURVEY,
  GROUP,
  combine,
  goalCounts,
  checkRetries,
  returnGroups,
  linkStudy,
  observedOutcomes,
  evidence,
  response,
} from '../web/engine/fieldwork.mjs';

const group = (d = {}) => buildRoster({ ...defaults(), ...d }, cards);
const profiles = (pool, count, params = {}) => {
  const rows = [];
  for (let offset = 0; offset < pool; offset += count)
    rows.push(...group({ ...params, count, pool, offset }).lanes);
  return rows;
};
test('every case on the 24 cards survives grouping, order and independent skill quotas', () => {
  assert.equal(cards.length, 24);
  assert.deepEqual(
    cards.map((c) => c.slug),
    rosterKeys
  );
  for (const c of cards) assert(cardAsset(c.art));
  assert(!cardAsset('/portraits/../main.mjs'));
  assert.match(version.modelHash, /^[0-9a-f]{64}$/);
  const d = defaults({ preset: 'all' });
  const roster = profiles(216, 11, d);
  assert.deepEqual(roster, profiles(216, 12, d));
  assert.equal(new Set(roster.map((p) => p.identity)).size, 216);
  assert.equal(new Set(roster.map((p) => p.key + '/' + p.cell)).size, 216);
  assert.equal(roster.filter((p) => p.tier === 'Practiced').length, 48);
  assert.equal(roster.filter((p) => p.tier === 'Learning').length, 72);
  for (const p of roster) {
    const card = cards[p.card - 1];
    assert.equal(p.lens, card.ways[p.variant][0]);
    assert.equal(p.knob, card.knob[1 + p.setting]);
  }
  assert.equal(new Set(profiles(24, 9, { ...d, maps: 'varied' }).map((x) => x.seedOffset)).size, 24);
  assert(profiles(24, 9, d).every((p) => p.seedOffset === 0));
});
test('one large seeded population has a small final group without redrawing previous cases', () => {
  const partial = group({ pool: 10000, count: 12, offset: 9996 });
  assert.deepEqual(
    partial.lanes.map((p) => p.number),
    [9997, 9998, 9999, 10000]
  );
  assert.equal(
    partial.totals.reduce((a, b) => a + b),
    10000
  );
  for (const preset of Object.keys(presets)) assert.equal(group(defaults({ preset })).lanes.length, 9);
});
test('the same seed changes only the selected inputs', () => {
  const one = group().lanes,
    control = group({ adapt: false }).lanes;
  assert.deepEqual(
    one.map((x) => ({ ...x, adapt: false })),
    control
  );
  const skilled = group({ skills: [0, 0, 8] }).lanes;
  assert(skilled.every((p) => p.tier === 'Practiced'));
  assert.deepEqual(
    skilled.map((x) => x.initial),
    one.map((x) => x.initial)
  );
  const fewer = group({ bias: [-50, 0, 0, 0, 0, 0, 0] }).lanes;
  assert(
    fewer.every((p, i) => p.skill === one[i].skill && p.initial.precision <= one[i].initial.precision)
  );
  assert.notDeepEqual(group({ seed: 910 }).lanes, one);
});
test('relative weights allocate whole cases and random draws are independently repeatable', () => {
  const a = assign([1, 0, 4], 25, 'quota', 71);
  assert.equal(a.filter((v) => v === 2).length, 20);
  assert.equal(a.filter((v) => v === 0).length, 5);
  const b = assign([1, 0, 4], 100, 'draw', 71);
  assert(!b.includes(1));
  assert.deepEqual(b, assign([1, 0, 4], 100, 'draw', 71));
  assert.notDeepEqual(b, assign([1, 0, 4], 100, 'draw', 72));
});
test('the card planner import preserves each joint count and accepts no unknown identities', () => {
  const panel = {
    schema: 'the-gauntlet/panel/1',
    size: 20,
    source: {
      mode: 'custom',
      entries: [
        { card: 4, key: 'outfitter/4' },
        { card: 2, key: 'duelist/1' },
        { card: 4, key: 'outfitter/7' },
      ],
    },
    counts: [3, 6, 11],
  };
  const m = fromPlan(panel);
  const xs = profiles(m.pool, m.count, m);
  assert.deepEqual(
    panel.source.entries.map(({ key }) => xs.filter((x) => x.key + '/' + (x.cell + 1) === key).length),
    panel.counts
  );
  assert.throws(() => fromPlan({ ...panel, counts: [0, 0, 1] }));
  panel.source.entries[2].key = 'outfitter/4';
  assert.throws(() => fromPlan(panel));
  panel.source.entries[2].key = 'duelist/8';
  assert.throws(() => fromPlan(panel));
});
test('invalid audience settings fail before a game starts', () => {
  for (const input of [
    { pool: 10001 },
    { count: 13 },
    { offset: 1 },
    { steps: 2401 },
    { weights: Array(24).fill(0) },
    { seed: -1 },
    { method: 'estimate' },
    { adapt: 'yes' },
    { skills: [0, 0, 0] },
    { cells: [] },
    { bias: Array(7).fill(Infinity) },
  ]) {
    assert.throws(() => group(input), /Invalid/);
  }
  assert(!Object.hasOwn(validateMix({ ...defaults(), pilot: 'unexpected' }), 'pilot'));
});
const cue = (type, extra = {}) => ({ type, label: type, ...extra });
const individual = (adapt = true, persistence = 60) => ({
  ...group().lanes[0],
  skill: 35,
  setting: 1,
  accent: 3,
  adapt,
  initial: { precision: 48, discovery: 55, progress: 45, pace: 80, safety: 47, planning: 52, persistence },
});
test('a new discovery counts once, followed by learnable setbacks and bounded recovery', () => {
  const p = individual(),
    agent = {};
  const before = update(agent, p, [cue('start')], 0);
  assert.equal(before.tactic, 'pace');
  const first = update(agent, p, [cue('novelty', { key: 'hand' })], 1);
  const second = update(agent, p, [cue('novelty', { key: 'hand' })], 2);
  assert.equal(second.distinct, 1);
  assert.deepEqual(second.values, first.values);
  assert.equal(second.notes.length, 0);
  const hurt = update(agent, p, [cue('setback'), cue('setback')], 8);
  assert(hurt.switched && hurt.tactic === 'safety');
  assert(hurt.strain > 0);
  let last;
  for (let i = 9; i < 305; i++) last = update(agent, p, [cue('breakthrough')], i);
  assert(last.skill > before.skill);
  assert(last.strain < hurt.strain);
  assert(last.switches >= 2);
  assert.deepEqual(before.values, p.initial);
  for (const k of axes) {
    assert(last.values[k] >= 0 && last.values[k] <= 100);
    assert(Math.abs(last.values[k] - p.initial[k]) <= (k === 'persistence' ? 20 : 27));
  }
  assert.throws(() => update(agent, p, [cue('secret')], 307), /signal type/);
});
test('the fixed arm observes events without learning or changing goals', () => {
  const p = individual(false),
    a = {};
  const first = update(a, p, [cue('start')], 0);
  const last = update(a, p, [cue('practice'), cue('setback'), cue('novelty'), cue('finish')], 20);
  assert.deepEqual(last.values, first.values);
  assert.equal(first.skill, last.skill);
  assert.equal(last.switches, 0);
  assert.equal(last.distinct, 1);
  assert(last.strain > 0);
  assert.equal(last.choice.margin, 0.6);
  assert(last.choice.again);
});
function history(p, scenario) {
  const a = {};
  return scenario.map((c, i) => ({
    index: i,
    lanes: [
      {
        id: 0,
        name: p.name,
        step: i,
        ms: i * 100,
        plan: i ? { tap: ['Space'], hold: [], clicks: [], ms: 100 } : null,
        mind: update(
          a,
          p,
          c.map((x) => cue(x)),
          i
        ),
      },
    ],
  }));
}
test('a choice, a confirmed restart and a missing opportunity stay distinct', () => {
  const g = individual(false, 80),
    h = history(g, [['start'], ['finish'], ['start']]);
  assert.equal(outcomes(h.slice(0, 1)).unreached, 1);
  assert.equal(outcomes(h.slice(0, 2)).pending, 1);
  assert.equal(outcomes(h.slice(0, 2)).eligible, 0);
  const complete = outcomes(h);
  assert.equal(complete.confirmed, 1);
  assert.equal(complete.rows[0].decisions[0].confirmed, 2);
  assert.equal(h[1].lanes[0].mind.choice.confirmed, null);
  const end = history(individual(false, 59), [['start'], ['finish']]);
  assert.equal(end[1].lanes[0].mind.choice.margin, 0);
  end.push({ index: 2, lanes: [{ ...end[1].lanes[0], heldFrame: true }] });
  assert.equal(outcomes(end).stopped, 1);
  assert.equal(outcomes(end).rows[0].decisions.length, 1);
  assert.throws(() => history(g, [['start'], ['start']]), /restart/);
  assert.throws(() => history(g, [['finish']]), /attempt/);
  assert.throws(() => history(g, [['start'], ['finish'], ...Array(8).fill([])]), /Missing new start/);
});

const methods = [
  { name: 'Cover', motive: 'safety' },
  { name: 'Aim', motive: 'precision' },
  { name: 'Dash', motive: 'pace' },
];
test('practice is identical until each technique resolves, then the adaptive arm uses the evidence', () => {
  const learners = [{}, {}];
  const pair = (technique, signal, step) =>
    learners.map((agent, id) =>
      practice(
        agent,
        methods,
        { fixed: !!id, values: { safety: 55, precision: 50, pace: 43 }, tactic: 'progress' },
        { technique },
        signal,
        step
      )
    );
  const a = pair(undefined, null, 0);
  assert(a.every((x) => x.next === 0 && x.exploring));
  assert(pair(0, null, 1).every((x) => x.total === 0 && x.next === 0));
  const missed = pair(0, false, 2);
  assert(missed.every((x) => x.next === 1 && x.last.success === false));
  assert(pair(1, true, 3).every((x) => x.next === 2));
  const [learned, fixed] = pair(2, true, 4);
  assert(!learned.exploring);
  assert.equal(learned.total, 3);
  assert.equal(learned.next, 1);
  assert.equal(learned.prior, 0);
  assert.equal(fixed.next, 0);
  assert.deepEqual(
    a[0].rows.map((r) => r.trials),
    [0, 0, 0]
  );
  assert.throws(() => pair(undefined, true, 5), /technique result/);
  assert.throws(() => validMethods([methods[0], methods[0]]), /technique/);
});
test('game input only includes bounded coordinates and declared controls and techniques', () => {
  const s = {
    width: 800,
    height: 600,
    stepMs: 125,
    buttons: { retry: '#again' },
    personas: { techniques: methods },
  };
  const action = { point: { x: 40, y: 80 }, button: 'retry', technique: 0 };
  const p = inputPlan(action, s);
  assert.deepEqual(p.point, action.point);
  assert.equal(p.button, 'retry');
  assert.deepEqual(controlInputs(p), controlInputs({ ...p, technique: 1, reason: 'New label' }));
  assert.notDeepEqual(controlInputs(p), controlInputs({ ...p, point: null }));
  for (const bad of [
    { point: { x: 1, y: 601 } },
    { point: { x: NaN, y: 1 } },
    { button: 'other' },
    { button: 'toString' },
    { technique: 3 },
  ])
    assert.throws(() => inputPlan(bad, s));
});
test('only opposite modes with exactly matched starts can be compared', () => {
  const pair = [true, false].map((adapt) => {
    const p = individual(adapt, 78);
    const manifest = {
      id: String(adapt),
      gameHash: 'game',
      policyHash: 'policy',
      count: 1,
      seed: 42,
      steps: 2,
      revision: '1',
      stepMs: 100,
      viewport: { width: 400, height: 400 },
      personas: { config: { ...defaults(), adapt }, modelHash: 'model', lanes: [p] },
    };
    return { manifest, status: 'complete', history: history(p, [['start'], ['finish'], ['start']]) };
  });
  const [a, b] = pair;
  assert(twin(a.manifest, b.manifest));
  assert(!twin(a.manifest, a.manifest));
  for (const replacement of [
    { seed: 0 },
    { policyHash: 'changed' },
    { gameHash: 'changed' },
    { steps: 1 },
    { replayOf: 'old' },
    { personas: { ...a.manifest.personas, modelHash: 'changed' } },
  ])
    assert(!twin({ ...a.manifest, ...replacement }, b.manifest));
  assert.throws(() => matchReports(a, { ...b, status: 'stopped' }));
  b.history[1].lanes[0].plan.goal = 'Other message';
  b.history[2].lanes[0].plan.tap = ['Enter'];
  const m = matchReports(b, a);
  assert.equal(m.rows[0].firstInput, 2);
  assert.equal(m.rows[0].changed, 1);
  assert.equal(m.eligible, 1);
  const censored = { ...a, history: history(individual(), [['start'], [], []]) };
  assert.equal(matchReports(censored, b).eligible, 0);
});
const key = 'bb8dd2db-6a58-4f36-8286-5cd05ff0e9ec';
const study = linkStudy({ id: key, gameHash: 'f'.repeat(64) });
const self = {
  schema: SURVEY,
  source: 'self-report',
  ...study,
  consent: true,
  token: 'b0848ec7-a8da-4b3e-9ddb-1ab3acd1bc47',
  goal: 'safety',
  experience: 'new',
  enjoyment: '6',
  frustration: '3',
  intent: 'yes',
  again: 'no',
  reason: 'enough',
  week: 'pending',
};
test('consent, build, token and allowed categories must all match', () => {
  assert.deepEqual(response(self, study), self);
  for (const x of [
    { source: 'simulation' },
    { build: 'e'.repeat(64) },
    { consent: false },
    { token: 'id' },
    { study: 'unknown' },
    { goal: 'Pip' },
    { name: 'Name' },
    { enjoyment: 6 },
    { frustration: '9' },
    { week: 'maybe' },
  ]) {
    assert.throws(() => response({ ...self, ...x }, study));
  }
  assert.throws(() => linkStudy({ id: key, gameHash: 'invalid' }));
});
test('a follow-up is merged once in either order, with conflicts surfaced and nonresponse excluded', () => {
  const later = { ...self, week: 'no' };
  assert.deepEqual(combine([self], [later, self], study), [later]);
  assert.deepEqual(combine([], [{ schema: GROUP, responses: [later, self] }], study), [later]);
  assert.throws(() => combine([self], [{ ...later, frustration: '2' }], study), /conflicting/);
  assert.throws(() => combine([later], [{ ...self, week: 'yes' }], study), /conflicting/);
  const d = evidence([
    later,
    { ...self, token: key, enjoyment: 'skip', again: 'unavailable', intent: 'unsure' },
  ]);
  assert.equal(d.enjoyment.mean, 6);
  assert.equal(d.enjoyment.n, 1);
  assert.equal(d.enjoyment.hist[5], 1);
  assert.equal(d.again.yes, 0);
  assert.equal(d.again.eligible, 1);
  assert.equal(d.intent.yes, 1);
  assert.equal(d.week.eligible, 1);
  assert.equal(d.missing, 1);
  assert.equal(evidence([]).frustration.mean, null);
});
test('observed returns need explicit permission, a real opportunity and an eligible time window', () => {
  const day = 86400000;
  const opts = { optIn: true, events: [{ ms: 0, type: 'start' }], coveredThroughMs: day };
  const play = (events, over = {}) =>
    observedOutcomes({ ...opts, events: [...opts.events, ...events], ...over });
  assert.throws(() => play([], { optIn: false }));
  assert.throws(() => play([{ type: 'retry', ms: 20 }]));
  assert.throws(() =>
    play([
      { type: 'choice', ms: 50 },
      { type: 'leave', ms: 1 },
    ])
  );
  assert.equal(play([]).again, 'unknown');
  assert.equal(play([]).week, 'pending');
  assert.equal(play([{ type: 'leave', ms: 40 }]).again, 'unavailable');
  const returnable = [
    { type: 'choice', ms: 700 },
    { type: 'leave', ms: 900 },
  ];
  assert.equal(play(returnable).again, 'no');
  assert.equal(
    play([
      { type: 'choice', ms: 700 },
      { type: 'retry', ms: 800 },
    ]).again,
    'yes'
  );
  const visit = (ms, voluntary = true, available = true) =>
    play([...returnable, { type: 'visit', ms, voluntary }], {
      coveredThroughMs: 8 * day,
      followupAvailable: available,
    }).week;
  assert.equal(visit(day), 'yes');
  assert.equal(visit(7 * day), 'yes');
  assert.equal(visit(day - 1), 'no');
  assert.equal(visit(7 * day + 1), 'no');
  assert.equal(visit(day, false), 'no');
  assert.equal(visit(day, false, false), 'unavailable');
});

test('retry errors use the identical eligible subset and never train on the observed choices', () => {
  const bots = [
    { goal: 'safety', first: 'restarted' },
    { goal: 'safety', first: 'stopped' },
    { goal: 'pace', first: 'restarted' },
    { goal: 'other', first: 'pending' },
  ];
  const rows = [
    self,
    { ...self, goal: 'pace', again: 'yes', week: 'yes' },
    { ...self, goal: 'other', week: 'unavailable' },
    { ...self, again: 'unknown', intent: 'unsure' },
  ];
  const result = checkRetries(goalCounts(bots), rows);
  assert.equal(result.eligibleBots, 3);
  assert.equal(result.used, 2);
  assert.equal(result.unresolved, 1);
  assert.equal(result.missingGoal, 1);
  assert.equal(result.byGoal, 0.125);
  assert(Math.abs(result.pooled - 5 / 18) < 1e-12);
  assert.equal(checkRetries({}, rows).pooled, null);
  assert.equal(checkRetries(goalCounts(bots), []).byGoal, null);
  const [q] = returnGroups(rows);
  assert.equal(q.n, 4);
  assert.equal(q.week.eligible, 1);
  assert.equal(q.again.eligible, 3);
  assert.equal(q.intent.eligible, 3);
});
