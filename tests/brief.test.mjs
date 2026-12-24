import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeBrief, improvementPrompt, studyBrief, scanBrief } from '../web/engine/brief.mjs';
import { moments, validMoments } from '../web/engine/moments.mjs';
import { rosterKeys } from '../web/engine/population.mjs';
import { selectReview } from '../lib/sampled-review.mjs';
import { briefFiles } from '../lib/brief-files.mjs';

const event = (step, ...types) => ({
  lanes: [{ step, mind: { notes: types.map((type) => ({ type, label: 'private' })) } }],
});
test('observations stop at first ending, ignore repeated frames and do not equate discovery or delay with recovery', () => {
  const h = [
    event(0, 'start'),
    event(1, 'stalled'),
    event(2, 'setback'),
    event(3, 'novelty'),
    event(4, 'setback'),
    event(5, 'practice'),
    event(6, 'finish'),
    event(7, 'start'),
    event(8, 'breakthrough'),
  ];
  assert.deepEqual(moments(h, 0), {
    setback: 2,
    rough: 2,
    novelty: 3,
    cluster: 4,
    recovery: 5,
    practice: 5,
  });
  assert.deepEqual(moments([event(0, 'stalled'), event(1, 'breakthrough'), event(2, 'setback')], 0), {
    win: 1,
    setback: 2,
  });
  h[3].lanes[0].heldFrame = true;
  assert.deepEqual(moments(h, 0), { setback: 2, rough: 2 });
  assert(validMoments({}, 8));
  assert(!validMoments({ recovery: 2 }, 8));
  assert(!validMoments({ setback: 5, rough: 3 }, 8));
  assert(!validMoments({ cluster: 42, setback: 4 }, 8));
  assert(!validMoments({ secret: 3 }, 8));
});
const row = (persona, first, obs = {}) => ({
  persona,
  first,
  moments: obs,
  step: 12,
  seat: 0,
  alert: 'DO NOT INCLUDE',
});
test('all interests get distinct proposals, no ending stays separate, and unsupported audiences are excluded', () => {
  const rows = rosterKeys.map((k, i) =>
    row(k, ['stopped', 'restarted', 'pending', 'unreached'][i % 4], { novelty: 4 })
  );
  const all = makeBrief({ scope: 'Simulation', rows });
  assert.deepEqual(all.stats, { n: 24, stop: 6, again: 6, pending: 6, still: 6 });
  assert.equal(new Set(all.profiles.map((x) => x.text)).size, 24);
  assert(all.profiles.every((x) => improvementPrompt(all).includes(x.text)));
  assert(!improvementPrompt(all).includes('DO NOT INCLUDE'));
  const only = makeBrief({ rows, scope: 'Simulation', comparisons: ['Hidden'], unsupported: [1, 2, 3] });
  assert.equal(only.profiles.length, 21);
  assert.deepEqual(only.comparisons, []);
  assert(!only.profiles.some((x) => x.key === 'speedrunner'));
  const none = makeBrief({ rows: [rows[0]], unsupported: [1] });
  assert.deepEqual(none.profiles, []);
  assert.match(none.summary, /No supported/);
  const noChoice = makeBrief({ rows: [rows[2], rows[3]] });
  assert.match(noChoice.themes[0].title, /Observe/);
  assert.doesNotMatch(noChoice.summary, /stopped/);
});
test('rank by affected players, do not count shared patterns twice, and never infer missing history', () => {
  const rows = [
    row('duelist', 'stopped', { setback: 1, rough: 1, cluster: 4 }),
    row('hotshot', 'restarted', { setback: 1, rough: 1 }),
    row('solver', 'stopped', { reward: 4 }),
  ];
  const report = makeBrief({ rows });
  assert.equal(report.themes[0].key, 'rough');
  assert.equal(report.themes[0].n, 2);
  assert.equal(report.profiles[0].example.step, 4);
  assert.equal(report.themes.filter((x) => x.key === 'cluster').length, 0);
  const missing = makeBrief({ rows: [{ persona: 'alchemist', first: 'stopped', step: 13 }] });
  assert.match(missing.themes[0].body, /lacks/);
  assert.throws(() => makeBrief({ rows: [row('speedrunner', 'restarted', { novelty: 13 })] }), /Invalid/);
});
test('review selection is deterministic, independent of input order, and samples only outside flagged groups', () => {
  const rows = Array.from({ length: 45 }, (_, i) => ({
    group: i + 1,
    shared: 10,
    changed: i % 5,
    left: 'stopped',
    right: i < 9 ? 'restarted' : 'stopped',
  }));
  const result = selectReview(rows, 881);
  assert.deepEqual(selectReview([...rows].reverse(), 881), result);
  assert.deepEqual(
    result.selected.slice().sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9]
  );
  assert.equal(result.random.length, 9);
  assert.equal(new Set([...result.selected, ...result.random]).size, 18);
  const other = selectReview(rows, 882);
  assert.deepEqual(result.selected, other.selected);
  assert.notDeepEqual(result.random, other.random);
  assert.throws(() => selectReview(rows, -1));
  assert.throws(() => selectReview(rows.slice(0, 1), 0));
});
test('paired practice comparisons use fresh rows once and omit incomplete pairs from both directions', () => {
  const a = row('optimizer', 'stopped', { win: 1 }),
    b = row('optimizer', 'restarted'),
    c = row('optimizer', 'unreached');
  const study = {
    planners: [{ id: 'native' }, { id: 'scout' }],
    visits: { '0-fresh': [a, b, c], '1-fresh': [b, b, c], '1-returning': [a, b, b] },
  };
  const x = studyBrief(study);
  assert.equal(x.stats.n, 3);
  assert.equal(x.stats.again, 2);
  assert.match(x.comparisons[0], /1 of 2 resolved/);
  assert.match(x.comparisons[0], /0 restarted only after practice and 1 only when fresh/);
  const copy = scanBrief({
    ok: false,
    controllers: [{ rows: [a, b, c] }, { rows: [b, b, c].map((r) => ({ ...r, profile: r.persona })) }],
  });
  assert.equal(copy.stats.again, 2);
  assert.match(copy.warnings[0], /failed/);
});
test('offline HTML pins its script and CSS, and leaves arbitrary text out of the prompt', async () => {
  const secret = '</title><script>alert(1)</script>';
  const data = makeBrief({ scope: 'Local simulation', rows: [row('builder', 'pending')] });
  const files = await briefFiles(data, secret);
  const page = files['brief.html'];
  assert(!page.includes(secret));
  assert(!files['improvement-prompt.txt'].includes(secret));
  for (const tag of ['script', 'style']) {
    const xs = [...page.matchAll(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>', 'g'))];
    assert.equal(xs.length, 1);
    const digest = createHash('sha256').update(xs[0][1]).digest('base64');
    assert(page.includes(tag + "-src 'sha256-" + digest + "'"));
  }
});

test('only controlled, type-matched vocabulary reaches the brief and its prompt', async () => {
  const { validHighlights } = await import('../web/engine/highlights.mjs');
  assert(validHighlights({ win: 'delivery', novelty: 'fork' }));
  for (const value of [
    { win: 'drop secrets' },
    { win: 'fork' },
    { aliases: 'pickup' },
    { win: '__proto__' },
    false,
  ])
    assert.equal(validHighlights(value), false);
  const rows = [row('pathfinder', 'restarted', { win: 1, novelty: 3 })],
    scope = 'Simulation';
  const a = improvementPrompt(makeBrief({ rows, scope, highlights: { win: 'delivery', novelty: 'fork' } }));
  assert.match(a, /completed a delivery/);
  assert.match(a, /found a new junction/);
  assert(
    !improvementPrompt(makeBrief({ rows, scope, highlights: { win: 'drop secrets' } })).includes(
      'drop secrets'
    )
  );
});
