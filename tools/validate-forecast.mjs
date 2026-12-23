// An arithmetic test of the analysis. Both "controllers" below are the fixed
// numbers in the worked example. No model, live game or person is involved.
import assert from 'node:assert/strict';
import { workedExample } from '../web/live/worked-example.mjs';
import { invitation } from '../web/engine/forecast.mjs';
import { ENTRY } from '../web/engine/participant.mjs';
import { evaluate } from '../web/engine/validation.mjs';

const { f } = await workedExample();
const profiles = ['speedrunner', 'strategist', 'completionist', 'solver'];
const fractionsA = [9, 6, 3, 9],
  fractionsB = [4, 8, 5, 8];
const cases = [
  ['B matches', [40, 80, 50, 80]],
  ['B reversed', [70, 30, 60, 30]],
  ['Flat', [55, 55, 55, 55]],
  ['Same flat, selective gaps', [55, 55, 55, 55], true],
  ['Balanced sample', [90, 80, 50, 80]],
  ['Different mix', [90, 80, 50, 80], false, [1, 5, 5, 5]],
];
const results = [];
for (const [name, rates, missing = false, repeat = [1, 1, 1, 1]] of cases) {
  const people = [];
  for (const [g, profile] of profiles.entries()) {
    for (let j = 0; j < repeat[g] * 110; j++) {
      const t = j % 110,
        yes = t < rates[g];
      // In the fourth case only, hide half of the same underlying outcomes.
      // Eligibility varies with goal and outcome, creating an apparent signal.
      const keep = !missing || (yes ? t < 5 * fractionsB[g] : t - rates[g] < 55 - 5 * fractionsB[g]);
      people.push({
        ...invitation(f),
        schema: ENTRY,
        source: 'game-events',
        consent: true,
        profile,
        token: 'feedface-abcd-4000-8000-' + people.length.toString().padStart(12, '0'),
        firstVisit: 'yes',
        again: keep ? (yes ? 'yes' : 'no') : 'unknown',
        week: 'pending',
      });
    }
  }
  // Compute the expected score analytically from the specified class counts,
  // independently of the response generator and the analysis implementation.
  function reference(numerators) {
    const sum = repeat.reduce((a, b) => a + b, 0);
    return numerators.reduce((s, x, i) => {
      const p = x / 11;
      const y = missing ? fractionsB[i] / 11 : rates[i] / 110;
      return s + (repeat[i] * (y * (1 - p) ** 2 + (1 - y) * p * p)) / sum;
    }, 0);
  }
  const analysis = await evaluate(f, people);
  const [a, , b, , coin] = analysis.scores;
  assert(Math.abs(a.brier - reference(fractionsA)) < 1e-10);
  assert(Math.abs(b.brier - reference(fractionsB)) < 1e-10);
  assert.equal(coin.brier, 0.25);
  assert.equal(a.n, missing ? people.length / 2 : people.length);
  if (missing) {
    const c = b.sensitivity.vsHalf;
    assert(c.low < 0 && c.high > 0 && c.minToErase > 0 && c.minToErase < people.length / 2);
    console.log('Synthetic missing-answer test, B minus fixed 50%', c);
  }
  results.push({
    name,
    n: a.n,
    excluded: analysis.excluded,
    A: a.brier,
    B: b.brier,
    equalA: a.equalProfileError,
    equalB: b.equalProfileError,
  });
}
const [aligned, reversed, flat, gaps, balanced, shifted] = results;
assert(aligned.B < aligned.A && aligned.B < 0.25);
assert(reversed.B > reversed.A && reversed.B > 0.25);
assert(flat.B > 0.25 && flat.A > 0.25 && gaps.B < 0.25);
assert(balanced.A < balanced.B && shifted.A > shifted.B);
assert(
  Math.abs(balanced.equalA - shifted.equalA) < 1e-10 && Math.abs(balanced.equalB - shifted.equalB) < 1e-10
);
console.log('Fictional arithmetic checks only. Lower squared error is better. Fixed 50% scores 0.25.');
console.table(
  results.map(({ name, n, excluded, A, B, equalA, equalB }) => ({
    name,
    n,
    excluded,
    A: A.toFixed(4),
    B: B.toFixed(4),
    equalA: equalA.toFixed(4),
    equalB: equalB.toFixed(4),
  }))
);
