import { playback } from './session.mjs';
import { decide, PROFILES, TRAITS } from './pilots.mjs';

// A controlled contrast. Only planning depth differs. Ability varies independently in columns.
export const challengePair = {
  profiles: ['mastery', 'strategy'],
  count: 6,
  traits: { mastery: [90, 20, 70, 80, 50, 50], strategy: [90, 90, 70, 80, 50, 50] },
  audience:
    'People who seek demanding execution and frequent retries. Compare quick reactions with advance planning.',
  question:
    'At equally high appetite for precision, does planning depth change which crystal routes pilots take?',
};

// Revisit each decision just before its command takes effect. The visitor must not mutate replay state.
export function visitDecisions(run, visit) {
  const tape = playback(run);
  const seen = new Set();
  for (const e of run.events) {
    if (e.type !== 'decision') continue;
    const lane = tape.seek(e.t - 1).lanes[e.agent];
    const id = [e.agent, lane.s.gate, lane.s.crossed].join('/');
    const first = e.data.crystalVisible && !seen.has(id);
    if (first) seen.add(id);
    visit(lane, e, first);
  }
}

const counts = () => ({
  n: 0,
  intent: 0,
  applied: 0,
  offers: 0,
  routes: 0,
  leftOnly: 0,
  rightOnly: 0,
  retries: 0,
});
function compare(row, left, right, first, e) {
  const inputs = left.intended !== right.intended;
  const route = first && left.seeking !== right.seeking;
  row.n++;
  row.intent += Number(inputs);
  row.applied += Number(left.move !== right.move);
  if (first) {
    row.offers++;
    if (route) {
      row.routes++;
      row[left.seeking ? 'leftOnly' : 'rightOnly']++;
    }
  }
  if ((inputs || route) && !row.example) {
    row.example = {
      event: e.id,
      source: e.agent,
      left: left.intended,
      right: right.intended,
      leftRoute: left.seeking,
      rightRoute: right.seeking,
      first,
    };
  }
}
export function defaultContrast(config) {
  return config.profiles[1] ?? (config.profiles[0] === 'explore' ? 'mastery' : 'explore');
}

// Change profile values, never the person controlling the reference trajectory or the seeing conditions.
// Include all sampled decisions. They are correlated observations, not independent trials.
export function profileAudit(run, contrast = defaultContrast(run.config)) {
  const c = run.config,
    primary = c.profiles[0];
  if (!Object.hasOwn(PROFILES, contrast) || primary === contrast)
    throw Error('Choose a different comparison profile.');
  const left = c.traits[primary],
    right = c.traits[contrast] ?? PROFILES[contrast].values;
  const dimensions = TRAITS.map((name, i) => ({ name, from: left[i], to: right[i], ...counts() }));
  const swaps = dimensions.map((d, i) => left.map((v, j) => (j === i ? d.to : v)));
  const groups = new Map(),
    total = counts();
  visitDecisions(run, ({ a, s, level }, e, first) => {
    const key = [a.controller, a.job, a.skill].join('/');
    if (!groups.has(key))
      groups.set(key, { controller: a.controller, job: a.job, skill: a.skill, ...counts() });
    const evaluate = (values) => decide(s, level, { ...a, values });
    const x = evaluate(left),
      y = evaluate(right);
    for (const row of [total, groups.get(key)]) {
      compare(row, x, y, first, e);
      if (first && s.crossed) row.retries++;
    }
    for (const [i, d] of dimensions.entries()) {
      if (d.from === d.to) continue;
      compare(d, x, evaluate(swaps[i]), first, e);
      if (first && s.crossed) d.retries++;
    }
  });
  return {
    schema: 'playtest-observatory/profile-audit-v1',
    run: run.id,
    ticks: run.ticks,
    primary,
    contrast,
    flown: c.profiles.includes(contrast),
    left,
    right,
    total,
    groups: [...groups.values()],
    dimensions,
  };
}
