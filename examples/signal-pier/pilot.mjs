// Signal Pier. The pilot uses the public observation and sends real key presses.
export const spec = {
  title: 'Signal Pier',
  revision: 'pier/1',
  question: 'Can the beacon light at both six and seven cells?',
  width: 800,
  height: 450,
  viewport: { width: 800, height: 450 },
  steps: 16,
  stepMs: 210,
  canvas: 'canvas',
  silent: true,
  personas: {
    preset: 'arcade',
    scope:
      'A short turn-based route choice. Only a speed objective, deliberate exploration, optimization and planning are exercised. No time pressure, combat, dialogue, persistent progression or social mechanics.',
    actions: [
      'Repeat a rhythm',
      'Sample both routes',
      'Chase two cells',
      'Take the fastest route',
      'Stay on the pier',
      'Plan the next step',
    ],
    unsupported: [2, 3, 4, 6, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24],
  },
};

export function decide({ state: s, mind }) {
  if (s.phase === 'lit')
    return { tap: ['KeyR'], goal: 'Replay', reason: 'The agent chose another attempt.' };
  if (s.charge >= s.limit)
    return {
      tap: ['Enter'],
      goal: 'Light the beacon',
      reason: 'The charge display reached its target.',
    };
  const cycle = mind.tactic === 'precision' || mind.tactic === 'discovery';
  const risky = cycle ? s.turn % 2 === 0 : mind.tactic !== 'safety' && s.bright;
  return {
    tap: [risky ? 'ArrowRight' : 'ArrowLeft'],
    goal: spec.personas.actions[mind.focus],
    reason: cycle
      ? 'Alternate the two routes.'
      : risky
        ? 'Two cells are available.'
        : 'Take the reliable single cell.',
  };
}

export function signals({ events }) {
  const observations = {
    start: { type: 'start', label: 'New crossing' },
    charged: { type: 'reward', axis: 'progress', label: 'Gathered cells' },
    miss: { type: 'setback', label: 'Slack water' },
    blocked: { type: 'setback', label: 'Beacon stayed dark' },
    lit: { type: 'finish', label: 'Ferry found the signal' },
  };
  return events.map((e) => observations[e.type]).filter(Boolean);
}

export function measure({ state: s, counts }) {
  return {
    metrics: {
      beacon: Number(s.phase === 'lit'),
      cells: s.charge,
      turns: s.turn,
      rejected: counts.blocked || 0,
    },
    status: s.phase === 'lit' ? 'Signal sent' : s.charge + ' cells',
    alerts: s.charge < 0 || s.charge > 7 ? ['Impossible charge'] : [],
  };
}
