import { studyPlan, exampleValues } from './transfer.mjs';
import { pilotFlight } from './hypothesis.mjs';
import { ARMS, classify } from './audiences.mjs';

// One clock, three interest settings and two builds. Only compare actual inputs on active ticks.
export function pairedStudy(input, skill, within = null) {
  const plan = studyPlan(input);
  const h = plan.target.hypothesis;
  if (!h || !['0', '1', '2'].includes(skill)) throw Error('Pick a hypothesis and a familiarity level.');
  if (
    within &&
    (!ARMS.includes(within.arm) ||
      !Array.isArray(within.pair) ||
      within.pair.length !== 2 ||
      !within.pair.every((values) => classify(plan.target, values) === within.arm))
  )
    throw Error('Choose two settings in the same audience.');
  const profiles = ARMS.map((arm, i) => ({
    arm: within ? ['first', 'second'][i] : arm,
    values: within ? within.pair[i].slice() : exampleValues(plan.target, arm),
  }));
  profiles.push({ arm: 'midpoint', values: [50, 50, 50, 50] });
  if (profiles.some((p) => !p.values)) throw Error('Each audience needs an exclusive profile.');
  const lanes = profiles.flatMap((p) => plan.builds.map((build, side) => ({ ...p, build, side })));
  const fresh = () => lanes.map((l) => pilotFlight({ ...plan, skill }, l.values, h.controller, l.build));

  // Scan ahead for navigation markers. This pass does not write to the experiment or the live lanes.
  const probes = fresh();
  const splits = [null, null];
  let end = 0;
  while (!probes.every((s) => s.ended)) {
    end++;
    const moves = probes.map((s) => {
      const l = s.lanes[0];
      if (s.ended || l.s.wait) {
        s.advance();
        return null;
      }
      s.advance();
      return l.decision.data.move;
    });
    for (const j of [0, 1]) {
      const a = moves[j],
        b = moves[j + 2];
      if (!splits[j] && a != null && b != null && a !== b) splits[j] = end;
    }
  }

  let sims = fresh(),
    tick = 0;
  const seek = (to) => {
    if (!Number.isInteger(to) || to < 0 || to > end) throw Error('Time is outside the recorded flights.');
    if (to < tick) {
      sims = fresh();
      tick = 0;
    }
    for (const s of sims) s.advance(to - tick);
    tick = to;
    return sims.map((s, i) => ({
      ...lanes[i],
      lane: s.lanes[0],
      done: s.ended,
      score: s.rows()[0][h.metric],
    }));
  };
  return { end, splits, lanes, seek };
}
