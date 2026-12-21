// Matched labels for the two goal experiments. See research/study/goal-plan.md.
import os from 'node:os';
import { Session } from '../web/engine/session.mjs';
import { noise } from '../web/engine/course.mjs';
import { SKILLS, decide, observe } from '../web/engine/pilots.mjs';
import { vector, goalInputs } from '../web/engine/features.mjs';
import { visitDecisions } from '../web/engine/profiles.mjs';
import { disjoint } from './check-profiles.mjs';

if (os.endianness() !== 'LE') throw Error('This training utility expects a little-endian machine.');
export const goalSplits = [
  [62000, 64],
  [21700, 20],
  [40300, 5],
];
disjoint(78300, 64, goalSplits);

const chunks = [];
for (const [start, blocks, validation] of [
  [21700, 20, 0],
  [40300, 5, 1],
]) {
  for (let i = 0; i < blocks; i++)
    for (const build of ['standard', 'rush']) {
      const run = new Session({ seed: start + 100003 * i, build }).advance(Infinity).snapshot();
      const data = [];
      visitDecisions(run, ({ s, level, a }, e) => {
        const o = observe(s, level, a);
        const u = (channel) => noise(a.seed, e.t * 13 + a.id, 300 + channel);
        const mix = Array.from({ length: 4 }, (_, j) => Math.floor(u(j) * 101)).concat([50, 50]);
        function change(j, k) {
          const v = mix.slice();
          v[j] = (v[j] + 1 + Math.floor(100 * u(k))) % 101;
          return v;
        }
        for (const values of [a.values, mix, change(1, 4), change([0, 2, 3][Math.floor(u(5) * 3)], 6)]) {
          const d = values === a.values ? e.data : decide(s, level, { ...a, values });
          data.push(
            ...vector(o, values, SKILLS[a.skill]),
            ...goalInputs(o, d.seeking, d.horizon),
            d.intended + 1,
            Number(d.seeking),
            validation
          );
        }
      });
      chunks.push(Buffer.from(Float32Array.from(data).buffer));
    }
}
process.stdout.write(Buffer.concat(chunks));
