// Emit little-endian floats through a pipe for the optional NumPy trainer.
import os from 'node:os';
import { course, startState, tick, HZ } from '../web/engine/course.mjs';
import { settings } from '../web/engine/session.mjs';
import { agents, SKILLS, decide, observe } from '../web/engine/pilots.mjs';
import { vector } from '../web/engine/features.mjs';

const mixed = process.argv.includes('--mixed');
const sets = mixed
  ? {
      train: [14000, 24],
      validation: [34000, 6],
      test: [86000, 128],
      teacherTraining: [10000, 64],
      teacherValidation: [30000, 8],
      initialTest: [70000, 64],
      replication: [93000, 256],
    }
  : { train: [10000, 64], validation: [30000, 8], test: [70000, 64] };
const seen = new Set();
for (const [start, n] of Object.values(sets))
  for (let i = 0; i < n; i++) {
    const seeds = new Set(agents(settings({ seed: start + i * 100003 })).map((a) => a.seed));
    for (const s of seeds) {
      if (seen.has(s)) throw Error('Seed reused across blocks');
      seen.add(s);
    }
  }
if (os.endianness() !== 'LE') throw Error('This training utility expects a little-endian machine.');
const chunks = [];
for (const kind of ['train', 'validation']) {
  const [start, n] = sets[kind];
  for (let i = 0; i < n; i++) {
    const config = settings({ seed: start + i * 100003 });
    const data = [];
    for (const build of mixed ? ['standard', 'precise', 'swift', 'rush'] : ['standard'])
      for (const driver of mixed ? ['search', 'neural'] : ['search'])
        for (const a of agents(config)) {
          const s = startState(),
            level = course(a.seed, build);
          let wait = 0,
            move = 0;
          while (!s.finished && s.t < config.seconds * HZ) {
            if (!s.wait && wait <= 0) {
              const o = observe(s, level, a),
                d = decide(s, level, a);
              data.push(
                ...vector(o, a.values, SKILLS[a.skill]),
                d.intended + 1,
                +d.seeking,
                kind === 'train' ? 0 : 1
              );
              const active = driver === 'search' ? d : decide(s, level, { ...a, controller: driver });
              move = active.move;
              wait = active.ticks;
            }
            tick(s, level, move);
            wait = s.wait ? 0 : wait - 1;
          }
        }
    chunks.push(Buffer.from(Float32Array.from(data).buffer));
  }
}
process.stdout.write(Buffer.concat(chunks));
