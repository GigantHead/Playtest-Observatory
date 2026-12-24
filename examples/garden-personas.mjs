// The demo game receives arrow keys only. Only completed deliveries trigger a replay vote.
export const spec = {
  title: 'Garden Courier',
  revision: 'garden/1 · players/1',
  question: 'How do players revise their route after a new discovery or a detour?',
  width: 768,
  height: 432,
  viewport: { width: 768, height: 432 },
  stepMs: 260,
  steps: 156,
  personas: {
    preset: 'arcade',
    scope:
      'A local solo delivery puzzle. Pilots read the map, flower and mailbox positions and use real arrow keys. Teamwork, dialogue, combat, character building and other unavailable goals use simple route choices as substitutes.',
    actions: [
      'Trim route changes',
      'Inspect a new cell',
      'Pick a distant flower',
      'Race to the nearest flower',
      'Avoid narrow passages',
      'Plan the whole delivery',
    ],
    highlights: {
      win: 'delivery',
      reward: 'pickup',
      novelty: 'explore',
      practice: 'route',
      setback: 'obstacle',
    },
    unsupported: [2, 3, 4, 6, 8, 9, 11, 13, 14, 15, 18, 19, 21, 23, 24],
  },
};
function adj(s, c) {
  return [
    ['ArrowLeft', -1],
    ['ArrowRight', 1],
    ['ArrowUp', -s.width],
    ['ArrowDown', s.width],
  ]
    .map(([k, d]) => [k, c + d])
    .filter(([, n]) => s.terrain[n] === '.' && Math.abs((c % s.width) - (n % s.width)) <= 1);
}
function field(s, goal) {
  const q = [goal],
    d = new Map([[goal, 0]]);
  for (const a of q)
    for (const [, b] of adj(s, a))
      if (!d.has(b)) {
        d.set(b, d.get(a) + 1);
        q.push(b);
      }
  return (c) => d.get(c);
}
function bestRoute(s, cell, flowers, dist) {
  if (!flowers.length) return dist.get(s.exit)(cell);
  return Math.min(
    ...flowers.map(
      (f) =>
        dist.get(f)(cell) +
        bestRoute(
          s,
          f,
          flowers.filter((v) => v !== f),
          dist
        )
    )
  );
}
export function decide({ state: s, profile, mind: m, memory: b }) {
  if (s.phase === 'won')
    return { tap: ['KeyR'], goal: 'Deliver again', reason: m.driver + ' supported another visit.' };
  if (!s.turn) {
    b.target = null;
    b.last = null;
    b.visits = new Set();
    b.tried = false;
    b.dist = new Map([...s.flowers, s.exit].map((f) => [f, field(s, f)]));
  }
  const p = m.values,
    key = m.tactic;
  b.visits.add(s.cell);
  const direct = key === 'pace' || key === 'precision';
  if (!s.flowers.length) b.target = s.exit;
  else if (!s.flowers.includes(b.target)) {
    const scored = s.flowers.map((f) => {
      const length = b.dist.get(f)(s.cell);
      const next = bestRoute(
        s,
        f,
        s.flowers.filter((g) => g !== f),
        b.dist
      );
      const approach = key === 'progress' ? -length : direct ? length : length + (next * p.planning) / 100;
      return [f, approach + (key === 'discovery' && b.visits.has(f) ? 3 : 0)];
    });
    b.target = scored.sort((a, b) => a[1] - b[1])[0][0];
  }
  const remaining = b.dist.get(b.target),
    d = remaining(s.cell);
  const moves = adj(s, s.cell);
  if (key === 'discovery' && !b.tried && s.turn > 2 && p.discovery > 74 && s.turn < 17) {
    const move = moves.find(([, c]) => !b.visits.has(c) && remaining(c) >= d);
    if (move) {
      b.tried = true;
      b.last = move[0];
      return {
        tap: [move[0]],
        goal: 'Try a detour',
        reason: 'Check an unvisited square off the shortest route.',
      };
    }
  }
  const scores = moves.map(([tap, next]) => ({
    tap,
    next,
    score:
      remaining(next) * 4 +
      (tap === b.last ? -p.precision / 70 : 0) +
      (b.visits.has(next) ? p.discovery / 72 : 0) -
      (adj(s, next).length * p.safety) / 180,
  }));
  const action = scores.sort((a, b) => a.score - b.score)[0];
  b.last = action.tap;
  return {
    tap: [action.tap],
    goal: b.target === s.exit ? 'Reach the mailbox' : spec.personas.actions[m.focus],
    reason:
      'Target cell ' +
      b.target +
      ' is ' +
      d +
      ' away. ' +
      (key === 'planning'
        ? 'Compare remaining delivery lengths.'
        : 'Favor ' + key + ' when routes compete.'),
  };
}
export function signals({ state: s, events, plan }) {
  const cues = [];
  for (const e of events) {
    if (e.type === 'ready') cues.push({ type: 'start', label: 'Started a delivery' });
    if (e.type === 'blocked') cues.push({ type: 'setback', label: 'Blocked by the hedge' });
    if (e.type === 'picked') cues.push({ type: 'reward', label: 'Picked a flower', axis: 'progress' });
    if (e.type === 'delivery')
      cues.push(
        { type: 'breakthrough', label: 'Finished a delivery', axis: 'planning' },
        { type: 'finish', label: 'Delivered in ' + s.turn + ' moves' }
      );
  }
  if (plan?.goal === 'Try a detour')
    cues.push({ type: 'novelty', label: 'New side path', key: 'detour-' + s.cell });
  if (s.turn > 0 && s.turn % 6 === 0)
    cues.push({ type: 'practice', label: 'Six more moves', axis: 'planning' });
  if (s.turn > 0 && s.turn % 14 === 0)
    cues.push({
      type: 'novelty',
      label: 'Surveyed a new section',
      key: 'section-' + Math.floor(s.cell / 15),
    });
  return cues;
}
export function measure({ state: s, counts: c }) {
  return {
    metrics: {
      flowers: 3 - s.flowers.length,
      steps: s.turn,
      bumps: s.bumps,
      deliveries: c.delivery || 0,
      attempts: c.ready || 0,
    },
    status: s.phase,
  };
}
