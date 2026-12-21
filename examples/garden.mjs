// A trusted policy module runs inside the local Node process. The page receives keyboard taps.
const names = ['Hazel', 'Yew', 'Sorrel', 'Briar', 'Mint', 'Basil', 'Clover', 'Sprout', 'Cedar'];
export const spec = {
  title: 'Garden Courier',
  revision: 'garden/1',
  question: 'Can three route policies collect all flowers and deliver them within 65 steps?',
  width: 768,
  height: 432,
  viewport: { width: 768, height: 432 },
  stepMs: 250,
  steps: 65,
  lanes: names.map((name, i) => ({
    name,
    seedOffset: i % 3,
    lens: 'Navigation',
    audience: ['Closest first', 'Mailbox first', 'Longest route'][Math.floor(i / 3)],
  })),
};
function routes(s) {
  const paths = new Map([[s.cell, []]]);
  const queue = [s.cell];
  while (queue.length) {
    const cell = queue.shift();
    for (const [key, d] of [
      ['ArrowUp', -s.width],
      ['ArrowLeft', -1],
      ['ArrowRight', 1],
      ['ArrowDown', s.width],
    ]) {
      const next = cell + d;
      if (paths.has(next) || s.terrain[next] !== '.' || Math.abs((next % s.width) - (cell % s.width)) > 1)
        continue;
      paths.set(next, [...paths.get(cell), key]);
      queue.push(next);
    }
  }
  return paths;
}
export function decide({ id, state: s, memory: m }) {
  const paths = routes(s);
  if (s.flowers.length && Math.floor(id / 3) === 1 && !m.sawMailbox) {
    if (s.cell === s.exit) m.sawMailbox = true;
    else
      return {
        tap: [paths.get(s.exit)[0]],
        goal: 'Inspect mailbox',
        reason: 'Try delivery before collecting.',
      };
  }
  if (!s.flowers.includes(m.target)) {
    const byLength = s.flowers.slice().sort((a, b) => paths.get(a).length - paths.get(b).length);
    m.target = s.flowers.length ? byLength[id >= 6 ? byLength.length - 1 : 0] : s.exit;
  }
  const path = paths.get(m.target);
  return {
    tap: [path[0]],
    goal: m.target === s.exit ? 'Deliver flowers' : 'Reach flower ' + m.target,
    reason: 'Shortest remaining walk to the selected target is ' + path.length + ' steps.',
  };
}
export function measure({ state: s }) {
  return {
    status: s.phase,
    terminal: s.phase === 'won',
    metrics: {
      flowers: 3 - s.flowers.length,
      steps: s.turn,
      bumps: s.bumps,
      delivered: Number(s.phase === 'won'),
    },
    alerts: s.phase === 'won' && s.flowers.length ? ['Delivery with missing flowers'] : [],
  };
}
