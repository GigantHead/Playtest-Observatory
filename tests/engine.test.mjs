import test from 'node:test';
import assert from 'node:assert/strict';
import { HZ, BUILDS, course, startState, tick } from '../web/engine/course.mjs';
import { CONTROLLERS, JOBS, agents, decide } from '../web/engine/pilots.mjs';
import { Session, playback, settings, SCHEMA } from '../web/engine/session.mjs';
import { csv, eventsCSV, runReport, runCSV } from '../web/engine/outputs.mjs';

test('input sequences reproduce states at arbitrary seek targets', () => {
  const s = new Session();
  const timeline = new Map();
  for (const n of [0, 1, 31, 218, 819, 2018, 2250]) {
    s.advance(n - s.t);
    timeline.set(s.t, s.snapshot().states);
  }
  const saved = JSON.parse(JSON.stringify(s.snapshot()));
  const replay = playback(saved);
  assert.ok(replay.verify(true));
  for (const t of [31, 819, 218, 0, 2250, 1, 2018, 218, 819]) {
    const r = replay.seek(t).snapshot();
    assert.deepEqual(r.states, timeline.get(t));
    assert.deepEqual(
      r.events,
      saved.events.filter((e) => e.t <= t)
    );
  }
});
test('an interrupted recording stays distinct from a full test', () => {
  const s = new Session();
  s.advance(100);
  const r = s.snapshot();
  s.advance(2);
  s.stop();
  assert.equal(r.ticks, 100);
  assert.equal(r.status, 'snapshot');
  assert.equal(s.snapshot().status, 'stopped');
  assert.equal(s.advance(10).t, 102);
  assert.ok(playback(r).verify(true));
  assert.throws(() => playback({ ...r, status: 'complete' }).verify());
});
test('corruption in an action, state, policy evidence, or ID is rejected', () => {
  const r = new Session().advance(100).snapshot();
  for (const mutate of [
    (v) => (v.events[0].id = 'bogus'),
    (v) => (v.events[0].data.move = 5),
    (v) => v.states[0].x++,
    (v) => v.results[0].ticks--,
    (v) => (v.pilots[0].name = 'Renamed'),
    (v) => (v.events[0].data.rationale = 'Different'),
    (v) => v.events.splice(0, 1),
    (v) => (v.schema = SCHEMA + 'x'),
    (v) => (v.created = 'invalid'),
    (v) => (v.config.extra = 'unexpected'),
  ]) {
    const v = structuredClone(r);
    mutate(v);
    assert.throws(() => playback(v).verify(true));
  }
});
test('all controllers and supported jobs return bounded evidence', () => {
  for (const controller of Object.keys(CONTROLLERS))
    for (const job of Object.keys(JOBS)) {
      if (
        ['neural', 'adapted', 'guided', 'varied'].includes(controller) &&
        !['opening', 'choice'].includes(job)
      )
        continue;
      const s = new Session({ controller, job, seconds: 7 }).advance(Infinity);
      const r = s.snapshot();
      assert.ok(playback(r).verify(true));
      for (const e of r.events.filter((e) => e.type === 'decision')) {
        assert.ok([-1, 0, 1].includes(e.data.move));
        assert.ok(e.data.rationale);
        if (e.data.modelScores) assert.ok(Math.abs(e.data.modelScores.reduce((a, b) => a + b) - 1) < 0.002);
      }
    }
});
test('waiting blocks steering, finishing blocks all subsequent steps', () => {
  const l = course(42, 'standard', 1),
    s = startState();
  s.wait = 2;
  tick(s, l, 1);
  tick(s, l, 1);
  assert.equal(s.x, 0);
  assert.equal(s.idle, 2);
  s.finished = true;
  const end = { ...s };
  tick(s, l, 1);
  assert.deepEqual(s, end);
});
test('identical sessions agree with and without logging, including horizons', () => {
  for (const build of Object.keys(BUILDS)) {
    const a = new Session({ build, seed: 88 }).advance(Infinity);
    const b = new Session({ build, seed: 88 }, false).advance(10000);
    assert.deepEqual(a.rows(), b.rows());
    assert.ok(a.ended);
    assert.ok(a.t <= 75 * HZ);
    for (const r of a.rows()) {
      assert.equal(r.crashes + r.cleared, r.attempts);
      assert.ok(r.crystals <= r.offers);
      assert.ok(r.idleTicks <= r.ticks);
      if (build !== 'double') assert.equal(r.score, r.cleared * 100 + r.crystals * 35);
    }
  }
});
test('detect planted violations, including triggered and untriggered retries', () => {
  for (const [build, code] of [
    ['double', 'score'],
    ['wall', 'opening'],
    ['stall', 'recovery'],
  ]) {
    const s = new Session({ build }).advance(Infinity);
    const alerts = s.events.filter((x) => x.type === 'finding');
    assert.ok(alerts.length > 0);
    for (const e of alerts) {
      assert.equal(e.data.code, code);
      const source = s.events[Number(e.data.source.slice(1)) - 1];
      assert.equal(source.t, e.t);
      assert.equal(source.agent, e.agent);
    }
    if (build === 'stall') assert.ok(alerts.length < 9);
    assert.ok(playback(s.snapshot()).verify(true));
  }
  for (const build of ['standard', 'precise', 'swift', 'wide', 'rush']) {
    const r = new Session({ build }).advance(Infinity).rows();
    assert.ok(!r.some((x) => x.findings.length));
  }
});
test('all panel sizes preserve every requested profile and paired columns', () => {
  for (let count = 1; count <= 12; count++)
    for (let k = 1; k <= Math.min(3, count); k++) {
      const config = settings({ count, profiles: settings().profiles.slice(0, k) });
      const a = agents(config);
      assert.equal(a.length, count);
      assert.deepEqual([...new Set(a.map((x) => x.key))], config.profiles);
      for (const x of a)
        for (const y of a)
          if (x.col === y.col) {
            assert.equal(x.seed, y.seed);
            assert.equal(x.skill, y.skill);
          }
    }
});
test('validate counts, dimensions and identifiers at the boundary', () => {
  for (const v of [
    { seed: NaN },
    { seconds: Infinity },
    { profiles: ['unknown'] },
    { build: 'toString' },
    { count: 1 },
    { count: 13 },
    { traits: { mastery: [0] } },
    { profiles: ['relax', 'relax'] },
    { controller: 'neural', job: 'edges' },
  ])
    assert.throws(() => settings(v));
  assert.throws(() => course(2, '__proto__'));
});
test('the same policy sees no feature identifying a hidden score mutation', () => {
  const s = startState(),
    a = agents(settings())[0];
  for (let step = 0; step < 80; step++) {
    assert.deepEqual(decide(s, course(a.seed), a), decide(s, course(a.seed, 'double'), a));
    tick(s, course(a.seed), 0);
  }
});
test('exports clearly mark the source and preserve the event count', () => {
  const r = new Session({ seconds: 6 }).advance(Infinity).snapshot();
  assert.match(runReport(r), /Synthetic play/);
  assert.match(runReport(r), /Human question/);
  assert.equal(runCSV(r).trim().split('\n').length, r.pilots.length + 1);
  assert.equal(eventsCSV(r).trim().split('\n').length, r.events.length + 1);
  assert.ok(csv([{ x: '=formula()', y: ' a"b' }]).includes("'=formula()"));
});

test('individual roles survive replay, and changing names alone has no behavioral effect', async () => {
  const { rosterDraft, parseRoster, describePanel } = await import('../web/engine/roster.mjs');
  const { trial } = await import('../web/engine/analysis.mjs');
  const { packet, checkReview } = await import('../web/engine/review.mjs');
  const standard = settings({ count: 3, seconds: 20 });
  const base = agents(standard).map((a, i) => ({
    controller: a.controller,
    job: a.job,
    name: 'Comet' + (i + 1),
  }));
  assert.deepEqual(
    new Session(standard).advance(Infinity).rows(),
    new Session({ ...standard, roster: base }).advance(Infinity).rows()
  );
  const roster = parseRoster(
    JSON.stringify([base[0], { ...base[1], controller: 'adapted' }, { ...base[2], job: 'retry' }]),
    3
  );
  const cfg = settings({ ...standard, roster, build: 'stall' }),
    r = new Session(cfg).advance(Infinity).snapshot();
  assert.equal(describePanel(cfg), 'Individual assignments');
  assert(playback(r).verify(true));
  assert.equal(r.pilots[1].controller, 'adapted');
  assert.equal(r.pilots[2].job, 'retry');
  assert.ok(r.results[2].findings.includes('recovery'));
  assert.deepEqual(trial(cfg, 'standard', 2).interactions, {});
  const p = packet(r);
  assert.doesNotMatch(p.draft, /Comet|Fault/);
  assert.throws(
    () =>
      checkReview(
        {
          run: p.runID,
          verdict: 'investigate',
          evidence: [p.ids[1]],
          observation: 'Measured.',
          next: 'Repeat.',
        },
        p
      ),
    /rule finding/
  );
  assert.ok(rosterDraft(settings({ count: 12 })).draft.length <= 1000);
  for (const item of [
    { name: '<tag>' },
    { name: base[1].name },
    { controller: 'neural', job: 'retry' },
    { job: 'execute' },
    { controller: 'random', job: 'edges' },
    { extra: 'text' },
  ]) {
    assert.throws(() => parseRoster(JSON.stringify([{ ...base[0], ...item }, ...base.slice(1)]), 3));
  }
  assert.throws(() => parseRoster('[]', 3));
  assert.throws(() => parseRoster('bad', 3));
});

test('alternative controls replay the collision before searching and leave the recording unchanged', async () => {
  const { rescue } = await import('../web/engine/rescue.mjs');
  const run = new Session().advance(650).snapshot();
  const copy = structuredClone(run);
  const r = rescue(run, 'E1007');
  assert.equal(r.summary.rescueTicks, 10);
  assert.equal(r.observed.frames.length, 10);
  assert.equal(r.observed.margin, -3.281);
  assert.equal(r.alternative.margin, 11.024);
  assert.equal(r.summary.alternative[0].t, 588);
  assert.equal(r.summary.alternative[0].move, 0);
  assert.deepEqual(run, copy);
  const late = run.events.find((e) => e.type === 'crash' && rescue(run, e.id).summary.windows.length > 1);
  assert(late);
  assert.equal(rescue(run, late.id, 1).alternative, null);
  assert.throws(() => rescue(run, 'E1'));
  assert.throws(() => rescue(run, 'E1007', 8));
  const wall = new Session({ build: 'wall' }).advance(950).snapshot();
  const blocked = wall.events.find((e) => e.type === 'crash' && e.data.gate === 3);
  const result = rescue(wall, blocked.id);
  assert(!result.alternative);
  result.summary.windows.forEach((win, i) => {
    assert.equal(win.tested, 3 ** (i + 1));
    assert.equal(win.clears, 0);
  });
});
