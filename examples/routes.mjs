// Garden Courier starter pilot. Copy just this file and garden.html.
// The policy knows the visible grid. It never changes game state directly.
export const spec = {
  title: 'Garden Courier',
  revision: 'routes/1',
  question: 'When a player changes goals, does the route change too?',
  width: 768,
  height: 432,
  viewport: { width: 768, height: 432 },
  stepMs: 220,
  steps: 125,
  personas: {
    preset: 'arcade',
    scope:
      'A solo flower delivery puzzle with a visible map. Players can explore, optimize a route or collect rewards. No combat, racing physics, story, teams or progression.',
    actions: [
      'Keep straight',
      'Explore a side trail',
      'Collect the nearest flower',
      'Cut the trip short',
      'Prefer open junctions',
      'Plan the entire route',
    ],
    highlights: { reward: 'pickup', novelty: 'fork', practice: 'route', setback: 'obstacle' },
    unsupported: [2, 3, 4, 6, 8, 9, 11, 13, 14, 15, 18, 19, 21, 23, 24],
  },
};
function neighbors(s, c) {
  return [
    ['ArrowLeft', c - 1],
    ['ArrowRight', c + 1],
    ['ArrowUp', c - s.width],
    ['ArrowDown', c + s.width],
  ].filter(([, n]) => s.terrain[n] === '.' && Math.abs((c % s.width) - (n % s.width)) <= 1);
}
function distances(s, goal) {
  const queue = [goal],
    d = new Map([[goal, 0]]);
  for (const c of queue) {
    for (const [, next] of neighbors(s, c))
      if (!d.has(next)) {
        d.set(next, d.get(c) + 1);
        queue.push(next);
      }
  }
  return d;
}
function trip(b, from, flowers, end) {
  if (!flowers.length) return b.dist.get(end).get(from);
  return Math.min(
    ...flowers.map(
      (f) =>
        b.dist.get(f).get(from) +
        trip(
          b,
          f,
          flowers.filter((x) => x !== f),
          end
        )
    )
  );
}
function destination(s, b, tactic) {
  if (!s.flowers.length) return s.exit;
  const value = (f) => {
    const here = b.dist.get(f).get(s.cell);
    if (tactic === 'discovery') return -here;
    if (tactic === 'pace' || tactic === 'planning')
      return (
        here +
        trip(
          b,
          f,
          s.flowers.filter((t) => t !== f),
          s.exit
        )
      );
    return here;
  };
  return [...s.flowers].sort((a, z) => value(a) - value(z))[0];
}
export function decide({ state: s, mind, memory: b }) {
  if (s.phase === 'won')
    return { tap: ['KeyR'], goal: 'Another delivery', reason: 'The player chose a retry.' };
  if (!s.turn) {
    b.dist = new Map([...s.flowers, s.exit].map((f) => [f, distances(s, f)]));
    b.seen = new Set();
    b.goal = null;
    b.last = null;
    b.sideTrips = 0;
  }
  const t = mind.tactic;
  b.seen.add(s.cell);
  // Re-evaluate the destination when the goal changes, including mid-trip.
  if (t !== b.goal || !s.flowers.includes(b.target)) b.target = destination(s, b, t);
  b.goal = t;
  const map = b.dist.get(b.target),
    d = map.get(s.cell);
  let moves = neighbors(s, s.cell).filter(([, next]) => map.get(next) < d);
  if (t === 'discovery' && b.sideTrips < 2 && s.flowers.length) {
    const side = neighbors(s, s.cell).find(([, next]) => !b.seen.has(next) && map.get(next) >= d);
    if (side) {
      moves = [side];
      b.sideTrips++;
    }
  }
  const utility = ([key, next]) => {
    if (t === 'precision') return Number(key === b.last);
    if (t === 'safety') return neighbors(s, next).length;
    if (t === 'discovery') return Number(!b.seen.has(next));
    if (t === 'planning') return -trip(b, next, s.flowers, s.exit);
    return 0;
  };
  const [key] = moves.sort((a, z) => utility(z) - utility(a))[0];
  b.last = key;
  return {
    tap: [key],
    goal: spec.personas.actions[mind.focus],
    reason: 'Heading for cell ' + b.target + ' with ' + d + ' moves left on the direct path.',
  };
}
// Signals describe events, never player ratings. The vote to continue belongs
// to the engine. A new attempt only counts after the game confirms it.
export function signals({ state: s, events }) {
  const cues = [];
  for (const e of events) {
    if (e.type === 'ready') cues.push({ type: 'start', label: 'New delivery' });
    if (e.type === 'picked') cues.push({ type: 'reward', axis: 'progress', label: 'Picked a flower' });
    if (e.type === 'blocked') cues.push({ type: 'setback', label: 'Hit a hedge' });
    if (e.type === 'delivery') cues.push({ type: 'finish', label: 'Delivered in ' + s.turn + ' moves' });
  }
  if (s.turn && neighbors(s, s.cell).length >= 3)
    cues.push({ type: 'novelty', key: 'junction-' + s.cell, label: 'Found a junction' });
  if (s.turn && s.turn % 14 === 0)
    cues.push({ type: 'practice', axis: 'planning', label: 'Practiced the route' });
  return cues;
}
export function measure({ state: s, counts }) {
  return {
    metrics: {
      flowers: 3 - s.flowers.length,
      steps: s.turn,
      bumps: s.bumps,
      deliveries: counts.delivery || 0,
      attempts: counts.ready || 0,
    },
    status: s.phase,
    alerts: s.terrain[s.cell] !== '.' ? ['Player position outside the walkable map'] : [],
  };
}
