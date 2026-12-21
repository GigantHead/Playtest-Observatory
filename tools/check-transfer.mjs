import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { HZ, startState, tick, course, round } from '../web/engine/course.mjs';
import { settings } from '../web/engine/session.mjs';
import { agents, decide } from '../web/engine/pilots.mjs';
import { mean, difference } from '../web/engine/analysis.mjs';

const panels = (first, n) =>
  Array.from({ length: n }, (_, i) => agents(settings({ seed: first + i * 100003 })));
const everyone = new Set();
for (const [first, n] of [
  [10000, 64],
  [30000, 8],
  [70000, 64],
  [93000, 256],
  [14000, 24],
  [34000, 6],
  [86000, 128],
]) {
  for (const group of panels(first, n)) {
    const keys = new Set(group.map((a) => a.seed));
    assert.equal(keys.size, 3);
    for (const s of keys) {
      assert(!everyone.has(s));
      everyone.add(s);
    }
  }
}

function fly(a, build) {
  const s = startState(),
    level = course(a.seed, build);
  let remaining = 0,
    command = 0,
    crystals = 0,
    wins = 0,
    impacts = 0,
    firstTry = 0;
  const offers = new Set();
  const capture = () => ({
    crystals,
    offers: offers.size,
    firstTry,
    wins,
    impacts,
    finished: +s.finished,
    ticks: s.t,
  });
  const onEvent = (type, title, data) => {
    if (type === 'crystal' || type === 'bypass') {
      if (type === 'crystal') {
        crystals++;
        if (!offers.has(data.gate)) firstTry++;
      }
      offers.add(data.gate);
    }
    if (type === 'crash') impacts++;
    if (type === 'gate') wins++;
  };
  const budgets = {};
  while (!budgets.fixedTime || !budgets.fixedAttempts) {
    if (!s.wait && remaining === 0) {
      const decision = decide(s, level, a);
      command = decision.move;
      remaining = decision.ticks;
    }
    tick(s, level, command, onEvent);
    remaining = s.wait ? 0 : Math.max(0, remaining - 1);
    if (s.t === 75 * HZ || s.finished) budgets.fixedTime ??= capture();
    if (wins + impacts === 18) budgets.fixedAttempts ??= capture();
    assert(s.t <= 3600);
    if (s.finished) break;
  }
  assert.ok(budgets.fixedTime && budgets.fixedAttempts);
  assert.equal(s.score, 100 * wins + 35 * crystals);
  assert.equal(s.attempts, wins + impacts);
  assert.equal(s.gems, crystals);
  assert.equal(s.seen, offers.size);
  return budgets;
}

const raw = panels(93000, 256).map((lanes) =>
  lanes
    .filter((a) => a.key === 'explore')
    .map((a) => {
      const data = {};
      for (const controller of ['search', 'neural']) {
        for (const build of ['standard', 'rush'])
          data[controller + build] = fly({ ...a, controller }, build);
      }
      return data;
    })
);
const result = { blocks: raw.length, independentSeeds: raw.length * 3, flights: raw.length * 12 };
for (const budget of ['fixedTime', 'fixedAttempts']) {
  const summary = (result[budget] = {});
  for (const group of ['all', 0, 1, 2]) {
    const out = (summary[group] = {});
    for (const metric of [
      'crystals',
      'offers',
      'firstTry',
      'firstRate',
      'wins',
      'impacts',
      'finished',
      'ticks',
    ]) {
      const pairs = (out[metric] = {}),
        changes = {};
      for (const policy of ['search', 'neural']) {
        const [before, after] = ['standard', 'rush'].map((b) =>
          raw.map((panel) => {
            const observations = group === 'all' ? panel : [panel[group]];
            return mean(
              observations.map((row) => {
                const x = row[policy + b][budget];
                return metric === 'firstRate' ? (100 * x.firstTry) / x.offers : x[metric];
              })
            );
          })
        );
        changes[policy] = after.map((z, i) => z - before[i]);
        pairs[policy] = {
          before: round(mean(before)),
          after: round(mean(after)),
          ...difference(changes[policy]),
        };
      }
      pairs.paired = difference(changes.neural.map((z, i) => z - changes.search[i]));
    }
  }
  console.log(budget, summary.all.crystals);
}
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/transfer.json', JSON.stringify(result, null, 2) + '\n');
