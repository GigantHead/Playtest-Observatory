// A prediction is a falsifiable design assumption. No human outcomes enter this function.
import { Session } from './session.mjs';
import { PROBE_METRICS, STUDY_LENGTH, STUDY_SECONDS } from './probes.mjs';
import { HZ } from './course.mjs';

export const PILOTS = ['search', 'guided', 'varied', 'reflex'];
export const DIRECTIONS = { higher: 'Higher value', lower: 'Lower value' };

export function hypothesis(input) {
  if (
    !input ||
    !PILOTS.includes(input.controller) ||
    typeof input.metric !== 'string' ||
    !Object.hasOwn(PROBE_METRICS, input.metric) ||
    !['primary', 'contrast'].every(
      (k) => typeof input[k] === 'string' && Object.hasOwn(DIRECTIONS, input[k])
    )
  ) {
    throw Error('Select a supported pilot, a measure and one prediction for each audience.');
  }
  const { controller, metric, primary, contrast } = input;
  return { controller, metric, primary, contrast };
}

export function pick(pair, direction) {
  if (pair[0] === pair[1]) return null;
  return pair[1] > pair[0] === (direction === 'higher') ? 'B' : 'A';
}

export function units(value, metric) {
  return metric === 'idleTicks' ? value / HZ : value;
}

export function pilotFlight({ seed, skill }, values, controller, build) {
  return new Session(
    {
      seed,
      profiles: ['custom'],
      count: 1,
      traits: { custom: [...values, 50, 50] },
      controller,
      job: 'choice',
      skill,
      build,
      length: STUDY_LENGTH,
      seconds: STUDY_SECONDS,
    },
    false
  );
}

export function fly(setup, values, { controller, metric }) {
  return setup.builds.map((build) => {
    const [row] = pilotFlight(setup, values, controller, build).advance(Infinity).rows();
    return row[metric];
  });
}

// Caller supplies the already classified group and the four intake answers. Keep raw ticks for comparisons.
export function predictBehavior(setup, values, arm) {
  const h = setup.target?.hypothesis;
  if (!h || !['primary', 'contrast'].includes(arm)) return null;
  const checked = hypothesis(h);
  const matched = fly(setup, values, checked);
  const neutral = fly(setup, [50, 50, 50, 50], checked);
  return {
    version: 1,
    arm,
    matched,
    neutral,
    prediction: pick(matched, checked[arm]),
    control: pick(neutral, checked[arm]),
  };
}
