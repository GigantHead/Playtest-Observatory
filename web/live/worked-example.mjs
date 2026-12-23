// A fictional worked example, isolated from study imports and downloads.
// No study uses this reserved identity. Rates are invented to show the interface.
import { freezeStudy, invitation } from '../engine/forecast.mjs';
import { ENTRY } from '../engine/participant.mjs';

export async function workedExample() {
  const profiles = ['speedrunner', 'strategist', 'completionist', 'solver'];
  const planners = [
    { id: 'native', label: 'Native', model: '' },
    { id: 'scout', label: 'Scout', model: '' },
  ];
  const outcomes = [
    [8, 5, 2, 8],
    [3, 7, 4, 7],
  ];
  const visits = Object.fromEntries(
    outcomes.map((rates, k) => [
      k + '-fresh',
      profiles.flatMap((persona, i) =>
        Array.from({ length: 10 }, (_, t) => ({
          persona,
          number: 10 * i + t + 1,
          seed: i * 10 + t,
          tier: 1,
          visits: 0,
          startSkill: 45,
          first: t === 9 ? 'pending' : t < rates[i] ? 'restarted' : 'stopped',
        }))
      ),
    ])
  );
  const f = await freezeStudy({
    planners,
    visits,
    profiles: 40,
    unsupported: [],
    fingerprints: ['a'.repeat(64), 'b'.repeat(64)],
    id: '00000000-0000-4000-8000-000000000000',
    build: '0'.repeat(64),
    engine: '1'.repeat(64),
    pilot: '2'.repeat(64),
    strategyRevision: '3'.repeat(64),
    config: { adapt: true, offset: 0, seed: 2, steps: 220, maps: 'varied' },
    board: 1,
    browser: 'Illustration',
    completed: '2000-01-01T00:00:00Z',
    checks: 3,
  });
  const players = Array.from({ length: 100 }, (_, i) => {
    const profile = profiles[i % 4],
      t = (i * 17) % 29;
    const again =
      i % 19 === 0 ? 'unavailable' : i % 10 === 3 ? 'unknown' : t < [13, 18, 10, 16][i % 4] ? 'yes' : 'no';
    const week = i % 5 === 0 ? 'pending' : t < 11 ? 'yes' : 'no';
    const row = {
      ...invitation(f),
      schema: ENTRY,
      consent: true,
      token:
        ((i * 71) % 256).toString(16).padStart(2, '0') +
        '000000-abcd-4000-8000-' +
        String(i).padStart(12, '0'),
      profile,
      firstVisit: i % 13 ? 'yes' : 'no',
      again,
      week,
    };
    return [
      { ...row, source: 'game-events' },
      {
        ...row,
        source: 'self-report',
        again: i % 9 === 1 ? 'yes' : again,
        enjoyment: (t % 7) + 1,
        frustration: (i % 7) + 1,
        secondary: null,
        after: i % 3 === 0 ? profiles[(i + 1) % 4] : profile,
        intent: i % 5 === 3 ? 'no' : 'yes',
        reason: ['learn', 'time', 'next', 'stuck', 'new'][t % 5],
        weekReason: week === 'pending' ? 'skip' : week === 'no' ? 'time' : 'improve',
      },
    ];
  }).flat();
  return { f, players, example: true, source: 'game-events', profile: null };
}
