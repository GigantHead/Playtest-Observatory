/* Node 20+. All tests use the checked-in aggregate files and local images. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { bundle } from './bundle.mjs';
globalThis.window = globalThis;
for (const file of [
  'cards',
  'polls',
  'survey',
  'titles',
  'experience',
  'session',
  'sparse',
  'questions',
  'tally',
  'panel',
  'view',
])
  await import('./' + file + '.js');
const sources = CARDS.flatMap((card) => [
  Panel.source({ mode: 'coverage', card }),
  ...View.group(card).map((poll) => Panel.source({ mode: 'poll', card, poll })),
  ...[65, 75, 85].map((threshold) =>
    Panel.source({ mode: 'survey', card, survey: SURVEY.sets[card.id - 1], threshold })
  ),
]);
for (let i = 0; i < 5; i++)
  for (const kind of ['motives', 'items'])
    sources.push(Panel.source({ mode: 'title', titleChoice: [TITLES, i, kind] }));
const total = (xs) => xs.reduce((a, b) => a + b, 0);
const all = Panel.source({ mode: 'deck', mix: CARDS });
const settings = { size: 1000, repeats: 3, method: 'quota', seed: 412 };

test('The deck has 24 complete cards, matching portraits, and working cross-references', async () => {
  assert.equal(CARDS.length, 24);
  assert.equal(new Set(CARDS.map((c) => c.name)).size, 24);
  assert.equal(new Set(CARDS.map((c) => c.slug)).size, 24);
  assert.equal(new Set(CARDS.flatMap((c) => c.evidence.map((e) => e.url))).size, 118);
  for (const [i, c] of CARDS.entries()) {
    assert.equal(c.id, i + 1);
    assert.notEqual(c.id, c.other);
    assert.ok(CARDS[c.other - 1]);
    for (const key of [
      'loves',
      'likes',
      'dislikes',
      'bio',
      'voice',
      'ask',
      'stop',
      'limit',
      'measure',
      'compare',
      'alt',
    ])
      assert.ok(c[key].length > 8);
    assert.equal(c.ways.length, 3);
    assert.equal(c.knob.length, 4);
    assert.ok(View.group(c).length);
    assert.ok(c.evidence.length >= 3);
    for (const x of [...View.group(c), ...c.evidence]) {
      assert.equal(new URL(x.url).protocol, 'https:');
      assert.ok(['index', 'page'].includes(x.access));
    }
    const path = new URL('./' + View.portrait(c).match(/src="([^"]+)"/)[1], import.meta.url);
    assert.ok((await stat(path)).size > 60000);
    const img = await readFile(path);
    assert.equal(img.toString('ascii', 8, 12), 'WEBP');
    assert.equal(img.toString('ascii', 12, 16), 'VP8 ');
    assert.deepEqual([img.readUInt16LE(26), img.readUInt16LE(28)], [1254, 1254]);
    assert.match(View.front(c), /Loves/);
    assert.match(View.back(c), /Ask a player/);
  }
});
test('Preserve every opt-in poll as its own distribution', () => {
  assert.equal(POLLS.length, 42);
  assert.equal(new Set(POLLS.map((p) => p.url)).size, 42);
  for (const p of POLLS) {
    assert.equal(p.labels.length, p.counts.length);
    assert.equal(total(p.counts), p.n);
    assert.equal(new Set(p.labels).size, p.labels.length);
    const src = Panel.source({ card: CARDS[p.id - 1], mode: 'poll', poll: p });
    assert.deepEqual(Panel.plan(src, { ...settings, size: p.n }).counts, p.counts);
    assert.ok(src.entries.every((e) => !e.policy));
  }
  const test = Panel.plan(
    Panel.source({ card: CARDS[1], mode: 'poll', poll: View.group(CARDS[1])[0] }),
    settings
  );
  // The remainders are 0.5477, 0.7093, 0.7430. The last two cells round up.
  assert.deepEqual(test.counts, [67, 758, 175]);
});
test('Survey summaries retain both margins, counts and all cutoff choices', () => {
  const count = [...SURVEY.sets, ...SURVEY.transfer.map((t) => t.earlier)];
  assert.equal(count.length, 27);
  for (const s of count) {
    assert.ok(s[65].n >= s[75].n && s[75].n >= s[85].n);
    for (const t of [65, 75, 85]) {
      const g = s[t];
      assert.equal(total(g.cells), g.n);
      for (let i = 0; i < 3; i++) {
        assert.equal(total(g.cells.slice(i * 3, i * 3 + 3)), g.rows[i]);
        assert.equal(total(g.cells.filter((_, j) => j % 3 === i)), g.cols[i]);
      }
      assert.ok(g.interval[0] <= g.cells[8] / g.n && g.interval[1] >= g.cells[8] / g.n);
      const tv =
        total(
          g.cells.map((x, i) =>
            Math.abs(x / g.n - (g.rows[Math.floor(i / 3)] * g.cols[i % 3]) / (g.n * g.n))
          )
        ) / 2;
      assert.ok(Math.abs(tv - g.tv) < 0.00000051);
    }
  }
  assert.equal(SURVEY.sets[5][75].n, 180);
  assert.deepEqual(SURVEY.sets[5][75].cells, [7, 8, 10, 8, 23, 46, 9, 28, 41]);
  assert.equal(SURVEY.transfer.filter((x) => x.joint < x.product).length, 1);
});
test('Every fixed quota is a floor or ceiling of its target, including sparse populations', () => {
  for (const src of [...sources, all]) {
    for (const n of [1, 7, 9, 101, 999, 1000, 10000]) {
      for (const seed of [0, 19, 4294967295]) {
        const p = Panel.plan(src, { ...settings, size: n, seed });
        assert.equal(total(p.counts), n);
        assert.ok(p.counts.every((x, i) => Math.abs(x - (n * src.entries[i].weight) / src.total) < 1));
        assert.ok(p.counts.every((x, i) => src.entries[i].weight > 0 || x === 0));
        assert.ok(p.maxGap < 1 / n + 1e-12);
      }
    }
  }
});
test('A 50,000-pair plan has distinct trial seeds and stable nested identities', () => {
  const p = Panel.plan(all, { size: 10000, method: 'quota', repeats: 5, seed: 0 });
  const seeds = new Set(),
    profiles = new Map(),
    orders = new Map();
  for (const t of Panel.trials(p)) {
    assert.ok(!seeds.has(t.trialSeed));
    seeds.add(t.trialSeed);
    const old = profiles.get(t.profile);
    if (old) {
      assert.equal(t.profileSeed, old.profileSeed);
      assert.equal(old.cell, t.cell);
      assert.notEqual(old.order, t.order);
      assert.equal(old.repeat + 1, t.repeat);
    } else assert.equal(t.repeat, 1);
    profiles.set(t.profile, t);
    orders.set(t.cell, (orders.get(t.cell) || 0) + (t.order === 'AB' ? 1 : -1));
  }
  assert.equal(seeds.size, p.trials);
  assert.equal(profiles.size, p.size);
  assert.equal(new Set([...profiles.values()].map((t) => t.profileSeed)).size, p.size);
  assert.equal(orders.size, 216);
  for (const imbalance of orders.values()) assert.ok(Math.abs(imbalance) <= 1);
});
test('User-supplied joint counts preserve correlations and do not mix in poll answers', () => {
  const pattern = Panel.parseMatrix('6, 0, 0\n0,3,0\n0,0,1\n');
  const src = Panel.source({
    mode: 'custom',
    mix: [
      { card: CARDS[3], counts: pattern },
      { card: CARDS[1], counts: [0, 0, 0, 0, 0, 0, 0, 0, 10] },
    ],
    context: 'Scenario, local',
  });
  const p = Panel.plan(src, settings);
  assert.deepEqual(p.counts.filter(Boolean), [300, 150, 50, 500]);
  const d = JSON.parse(Panel.json(p, CARDS));
  assert.equal(d.pairs.length, 3000);
  assert.equal(d.briefs.length, 2);
  assert.ok(!d.source.url);
  assert.ok(d.source.entries.every((e) => e.policy));
  assert.equal(Panel.csv(p).trim().split('\r\n').length, 3001);
});
test('Repeatable random draws follow proportions and retain zero weights', () => {
  const a = [0, 50, 30, 20].map((weight) => ({ weight }));
  const results = a.map(() => 0);
  for (let seed = 0; seed < 400; seed++) {
    const v = Panel.allocate(a, 1000, 'draw', seed);
    assert.equal(total(v), 1000);
    assert.deepEqual(v, Panel.allocate(a, 1000, 'draw', seed));
    v.forEach((w, i) => (results[i] += w));
  }
  assert.equal(results[0], 0);
  results.forEach((n, i) => assert.ok(Math.abs(n / 400000 - a[i].weight / 100) < 0.003));
});
test('Reject malformed counts and unsafe exports', () => {
  for (const raw of ['1,2,3', '1 2 3\n4 -5 6\n7 8 9', '1,,2,3\n4,5,6\n7,8,9', '1,2,3\n4,5,6\n7,8,9.5']) {
    assert.throws(() => Panel.parseMatrix(raw));
  }
  assert.throws(() =>
    Panel.source({ mode: 'custom', context: 'test', mix: [{ card: CARDS[1], counts: Array(9).fill(0) }] })
  );
  assert.throws(() => Panel.source({ mode: 'custom', context: '', mix: [] }));
  for (const diff of [
    { repeats: 0 },
    { size: 0 },
    { size: 2.5 },
    { size: 10001 },
    { size: 10000, repeats: 6 },
    { seed: -1 },
    { method: 'invalid' },
  ])
    assert.throws(() => Panel.plan(all, { ...settings, ...diff }));
  const src = Panel.source({ mode: 'coverage', card: CARDS[3], context: '=1+1, "example"' });
  const line = Panel.csv(Panel.plan(src, { ...settings, size: 1 })).split('\n')[1];
  assert.ok(line.includes('"\'=1+1, ""example"""'));
});
test('The distributable is self-contained, has notices, and does not expose local paths', async () => {
  const html = await bundle();
  assert.equal((html.match(/data:image\/webp;base64/g) || []).length, 24);
  assert.equal((html.match(/data:font\/woff2;base64/g) || []).length, 2);
  assert.doesNotMatch(html, /<script src=|file:\/\/\/|[a-z]:\\{1,2}Users\\|https?:\/\/localhost/i);
  assert.match(html, /SIL Open Font License/);
  assert.match(html, /Apache License/);
});
test('A Souls poll keeps both usual-play choices together and separates ability claims', () => {
  const card = CARDS[1];
  const raw = View.group(card)[2];
  assert.deepEqual(raw.counts, [9, 25, 33, 169, 59, 231]);
  assert.equal(total(raw.counts.slice(2)), 492);
  const s = Panel.source({ mode: 'poll', card, poll: raw });
  assert.deepEqual(Panel.plan(s, settings).counts, [17, 48, 63, 321, 112, 439]);
  assert.equal(s.kind, 'answers');
  assert.ok(s.entries.every((e) => !e.policy));
  const coach = CARDS[23];
  const baseball = Panel.source({ mode: 'poll', card: coach, poll: View.group(coach)[1] });
  assert.deepEqual(Panel.plan(baseball, settings).counts, [331, 346, 73, 250]);
});
test('Responses stay paired across 24 neutral prompts and 36 order combinations', () => {
  assert.equal(QUESTIONS.length, 24);
  for (const c of CARDS) {
    const q = QUESTIONS[c.id - 1];
    assert.equal(q.id, c.id);
    assert.equal(q.options.length, 3);
    assert.equal(new Set(q.options).size, 3);
    assert.ok(q.options.every((o) => o.length > 10));
    assert.ok(q.situation.endsWith('?') && q.question.endsWith('?'));
    const orders = new Set();
    for (let block = 0; block < 6; block++) {
      const pos = [new Set(), new Set()];
      for (let j = 0; j < 6; j++) {
        const indices = Tally.orders(c.id, 6 * block + j);
        orders.add(JSON.stringify(indices));
        indices.forEach((ord, i) => {
          assert.deepEqual([...ord].sort(), [0, 1, 2]);
          pos[i].add(ord.join(''));
        });
      }
      assert.deepEqual(
        pos.map((s) => s.size),
        [6, 6]
      );
    }
    assert.equal(orders.size, 36);
    let tally = Tally.empty();
    for (let j = 0; j < 25; j++)
      for (let n = 0; n <= j; n++) tally = Tally.record(tally, Math.floor(j / 5), j % 5);
    const data = Tally.report(c, q, 'Test only', tally);
    assert.deepEqual(data.eligible, [1, 2, 3, 6, 7, 8, 11, 12, 13]);
    assert.equal(data.included, 63);
    assert.equal(data.denominator, 325);
    assert.equal(data.denominator, data.included + data.other + data.unsure);
    const s = Panel.source({ mode: 'ask', card: c, tally: data, context: data.audience });
    assert.equal(s.total, 63);
    assert.equal(s.entries.length, 9);
    assert.deepEqual(Panel.plan(s, { ...settings, size: 63 }).counts, data.eligible);
    assert.throws(() => Panel.source({ mode: 'ask', card: c, tally: data, context: 'wrong audience' }));
  }
  assert.throws(() => Tally.record(Tally.empty(), 4, 5));
  assert.throws(() => Tally.record(Tally.empty(), 0, null));
  assert.throws(() => Tally.report(CARDS[0], QUESTIONS[1], 'Test only', Tally.empty()));
});
test('Resampling operates at the original size and keeps the resampled weights in both formats', () => {
  const src = Panel.source({
    mode: 'custom',
    context: 'synthetic checks',
    mix: [{ card: CARDS[0], counts: [2, 0, 0, 0, 4, 0, 0, 0, 3] }],
  });
  let sawBlank = false;
  for (let seed = 0; seed < 100; seed++) {
    const p = Panel.plan(src, { ...settings, method: 'bootstrap', seed });
    const larger = Panel.plan(src, { ...settings, method: 'bootstrap', size: 5000, seed });
    assert.deepEqual(p.bootstrap, larger.bootstrap);
    assert.equal(total(p.bootstrap.weights), 9);
    assert.equal(total(p.counts), 1000);
    assert.ok(p.bootstrap.weights.every((v, i) => !v || src.entries[i].weight > 0));
    if (p.bootstrap.absent) sawBlank = true;
    assert.ok(p.maxGap <= 1 / 1000);
  }
  assert.ok(sawBlank);
  const plan = Panel.plan(src, { ...settings, method: 'bootstrap', size: 9, repeats: 1 });
  assert.deepEqual(plan.counts, plan.bootstrap.weights);
  assert.match(Panel.csv(plan), /resampled_weight/);
  assert.deepEqual(JSON.parse(Panel.json(plan, CARDS)).bootstrap, plan.bootstrap);
  assert.throws(() => Panel.plan(all, { ...settings, method: 'bootstrap' }));
  assert.throws(() => Panel.plan(src, { ...settings, method: 'bootstrap', seed: -5 }));
});
test('The title study reproduces the uncertainty and all model summaries without generating pilots', () => {
  assert.equal(total(TITLES.n), 894);
  assert.deepEqual(TITLES.n, [135, 159, 46, 114, 440]);
  for (const key of ['motives', 'items']) {
    TITLES[key].forEach((counts, i) => {
      assert.equal(total(counts), TITLES.n[i]);
      const src = Panel.source({ mode: 'title', titleChoice: [TITLES, i, key] });
      const p = Panel.plan(src, { ...settings, size: TITLES.n[i] });
      assert.deepEqual(p.counts, counts);
      assert.equal(src.kind, 'scores');
      assert.deepEqual(JSON.parse(Panel.json(p, CARDS)).briefs, []);
      assert.ok(!src.entries.some((e) => e.card || e.policy));
    });
  }
  assert.equal(TITLES.items[0][8], 74);
  assert.equal(total([TITLES.items[0][2], TITLES.items[0][5]]), 39);
  assert.equal(TITLES.checks.length, 7);
  const main = TITLES.checks[0];
  assert.equal((100 * (1 - main.loss[3] / main.loss[0])).toFixed(1), '14.5');
  assert.equal((100 * (1 - main.loss[1] / main.loss[0])).toFixed(1), '9.4');
  for (const q of TITLES.checks) {
    assert.equal(q.byGame.length, 5);
    for (let j = 0; j < 4; j++) {
      const row = q.byGame.map((y) => y[j]);
      assert.ok(Math.abs(total(row) / 5 - q.equal[j]) < 0.0000002);
      if (!q.complete)
        assert.ok(Math.abs(total(row.map((s, i) => s * TITLES.n[i])) / 894 - q.loss[j]) < 0.0000002);
      const [est, se, lo, hi] = q.contrasts[j];
      assert.ok(
        Math.abs(est - 1.959964 * se - lo) < 0.0000003 && Math.abs(est + 1.959964 * se - hi) < 0.0000003
      );
    }
  }
});
test('The experience check retains 1,551 unscreened rows and possible omissions', () => {
  const d = EXPERIENCE;
  assert.equal(d.n - d.removals, 1518);
  assert.equal(total(d.enjoymentCounts), d.n);
  assert.equal(d.enjoymentCounts[18], 608);
  assert.equal(Object.keys(d.tables).length, 10);
  for (const table of Object.values(d.tables)) {
    assert.equal(total(table.cells), d.n);
    assert.equal(total(table.upper.map((x) => x.k)), 1322);
  }
  for (const g of d.groups) {
    for (const t of [1, 2, 3]) {
      const all = g.rates.map((r) => r[t]);
      assert.equal(total(all.map((x) => x.n)), d.n);
      assert.equal(total(all.map((x) => x.k)), d.rates[t - 1].k);
      for (const row of all) {
        assert.ok(row.lo <= row.share && row.share <= row.hi);
        assert.equal(row.canVanish, false);
      }
    }
  }
  assert.ok(d.groups[0].rates[0][2].hi < d.groups[0].rates[1][2].lo);
});

test('The 40-session check keeps mixed answers and holds out complete sessions', () => {
  assert.deepEqual([SESSIONS.sessions, SESSIONS.reports, SESSIONS.final, SESSIONS.two], [40, 747, 32, 307]);
  assert.ok(SESSIONS.tableMatches);
  assert.equal(total(Object.values(SESSIONS.raw).map((x) => x[0])), 747);
  assert.equal(total(Object.values(SESSIONS.collapsed).map((x) => x[0])), 747);
  for (const [word, r] of Object.entries(SESSIONS.variation)) {
    assert.equal(
      r.total,
      total(
        Object.entries(SESSIONS.raw)
          .filter(([k]) => k.split(' + ').includes(word))
          .map(([, pair]) => pair[0])
      )
    );
    assert.equal(total(r.transitions), 707);
    assert.ok(r.any >= r.mixed);
  }
  assert.equal(SESSIONS.variation.engagement.mixed, 35);
  assert.equal(SESSIONS.raw['confusion + engagement'][0], 97);
  assert.equal(SESSIONS.raw['engagement + frustration'][0], 28);
  for (const w of ['confusion', 'engagement', 'frustration']) {
    for (const penalty of ['0.01', '0.05', '0.2']) {
      const root = SESSIONS.forecasts[w][penalty];
      assert.deepEqual([root.n, root.late.n, root.sessions], [627, 507, 40]);
      const follow = SPARSE[w][penalty];
      assert.deepEqual([follow.n, follow.late.n, follow.late.sessions], [467, 348, 36]);
      for (const v of [root, root.late, follow, follow.late]) {
        assert.equal(v.loss.length, 7);
        assert.ok(v.loss.every((p) => Number.isFinite(p) && p >= 0 && p <= 1));
        for (const [key, i, j] of [
          ['fixed', 2, 3],
          ['through', 2, 5],
          ['spacing', 1, 2],
          ['recency', 3, 2],
        ]) {
          if (!v[key]) continue;
          assert.ok(Math.abs(v.loss[i] - v.loss[j] - v[key].delta) < 2e-8);
          assert.equal(total(v[key].counts), v.sessions);
        }
      }
      for (const v of [SPARSE.enjoyment[penalty], SESSIONS.forecasts.enjoyment[penalty]]) {
        assert.equal(v.n, 32);
        for (const [i, x] of v.mae.entries()) assert.ok(x >= 0 && v.mse[i] >= x * x - 1e-7);
      }
    }
  }
  const f = SESSIONS.forecasts.engagement['0.05'];
  assert.deepEqual(f.through.counts, [32, 0, 8]);
  assert.equal(((100 * f.through.delta) / f.loss[2]).toFixed(1), '34.1');
  assert.ok(SESSIONS.forecasts.frustration['0.05'].fixed.delta < 0);
  assert.equal(SPARSE.engagement['0.05'].spacing.counts[0], 26);
  assert.ok(SPARSE.enjoyment['0.05'].mae[2] < SPARSE.enjoyment['0.05'].mae[3]);
});

test('Each change of situation preserves paired answers without borrowing a setting tally', () => {
  for (const c of CARDS) {
    const q = QUESTIONS[c.id - 1];
    assert.ok(q.change.length > 35 && q.watch.length > 35);
    let cells = Tally.empty();
    for (const [a, b] of [
      [0, 2],
      [0, 2],
      [2, 2],
      [1, 1],
      [1, 4],
      [3, 2],
    ])
      cells = Tally.record(cells, a, b);
    const tally = Tally.report(c, q, 'Test only', cells, 'shift');
    assert.deepEqual(tally.rowLabels, tally.columnLabels);
    assert.equal(tally.included, 4);
    assert.equal(tally.other, 1);
    assert.equal(tally.unsure, 1);
    const src = Panel.source({ card: c, context: 'Test only', tally, mode: 'shift' });
    const roster = Panel.plan(src, settings);
    assert.deepEqual(roster.counts, [0, 0, 500, 0, 250, 0, 0, 0, 250]);
    assert.equal(src.entries[2].first, q.options[0]);
    assert.equal(src.entries[2].second, q.options[2]);
    assert.equal(src.entries[2].setting, c.ways[2][0]);
    assert.ok(Panel.csv(roster).includes(q.change));
    assert.throws(() => Panel.source({ card: c, context: 'Test only', tally, mode: 'ask' }));
    assert.throws(() => Tally.report(c, q, 'Test only', cells, 'any'));
  }
});
