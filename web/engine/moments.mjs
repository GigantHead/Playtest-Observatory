// The pilot chooses which events to translate. Store the first step of
// each pattern only. Labels, prompts and arbitrary game text stay out.
export const patterns = [
  'setback',
  'rough',
  'cluster',
  'recovery',
  'win',
  'novelty',
  'reward',
  'practice',
  'shift',
];
export function moments(history, seat) {
  const found = {};
  let success = false,
    waiting = false;
  for (const f of history) {
    const l = f.lanes[seat];
    if (!l || l.heldFrame || !l.mind) break;
    const mark = (k) => (found[k] ??= l.step);
    if (l.mind.switched) mark('shift');
    for (const n of l.mind.notes) {
      if (n.type === 'finish') return found;
      if (n.type === 'novelty') mark('novelty');
      if (n.type === 'setback') {
        mark('setback');
        if (!success) mark('rough');
        if (waiting) mark('cluster');
        waiting = true;
      }
      if (['practice', 'breakthrough', 'reward'].includes(n.type)) {
        mark(n.type === 'breakthrough' ? 'win' : n.type);
        if (waiting) mark('recovery');
        success = true;
        waiting = false;
      }
    }
    if (l.mind.choice) break;
  }
  return found;
}

export function validMoments(x, step) {
  return (
    !!x &&
    typeof x === 'object' &&
    !Array.isArray(x) &&
    Object.entries(x).every(
      ([k, v]) => patterns.includes(k) && Number.isInteger(v) && v >= 0 && v <= step
    ) &&
    (!['cluster', 'rough', 'recovery'].some((k) => x[k] != null) || Number.isInteger(x.setback)) &&
    ['cluster', 'rough', 'recovery'].every((k) => x[k] == null || x[k] >= x.setback)
  );
}
