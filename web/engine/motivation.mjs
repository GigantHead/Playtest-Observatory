import { axes, labels, aims, clamp, check } from './population.mjs';

// A transparent, bounded rule learner. A score above zero means the policy
// attempts to play again at a real ending. None of these values is a probability.
export const MODEL = 'motives/1';
const tactics = axes.slice(0, -1);
const short = (n) => {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? 0 : v;
};
const score = (n) => short(clamp(n));
const cueTypes = ['start', 'practice', 'breakthrough', 'reward', 'novelty', 'setback', 'stalled', 'finish'];
function vote(profile, m) {
  const p = m.values;
  const items = [
    ['Persistence', short((p.persistence - 59) * 0.62)],
    ['Practice paying off', short((m.skill - profile.skill) * 0.48)],
    ['New options', short(m.interest * p.discovery * 0.0014)],
    ['Progress', short(m.momentum * (0.08 + p.progress * 0.0011))],
    ['Recent friction', short(-m.strain * (0.56 - p.persistence * 0.0019))],
    ['Repetition', short(-m.routine * (0.1 + p.discovery * 0.0015))],
    ['Time already spent', short(-8 * (m.finished || 0))],
  ];
  // Keep this decomposed for the decision audit. No data from future attempts.
  const margin = short(items.reduce((s, [, n]) => s + n, 0));
  const top = items
    .filter(([, n]) => (margin >= 0 ? n > 0 : n < 0))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  return { margin, reason: top?.[0] || 'At threshold', terms: items };
}
function rank(m, profile) {
  const p = m.values;
  const bonuses = {
    precision: (m.skill - profile.skill) * 0.24 + m.momentum * 0.11,
    discovery: m.interest * 0.32 + m.routine * 0.29,
    progress: m.momentum * 0.16 + m.interest * 0.12,
    pace: m.momentum * 0.19 - m.strain * 0.28,
    safety: m.strain * 0.83,
    planning: m.strain * 0.31 + m.routine * 0.21,
  };
  return tactics
    .map((key, id) => ({
      id,
      value:
        p[key] * 0.76 +
        profile.initial[key] * 0.24 +
        (profile.adapt ? bonuses[key] : 0) +
        (id === profile.accent ? 5 : 0),
    }))
    .sort((a, b) => b.value - a.value);
}
function setup(profile) {
  const m = {
    values: { ...profile.initial },
    skill: profile.skill,
    visits: 0,
    finished: 0,
    restarts: 0,
    strain: 0,
    routine: 0,
    momentum: 0,
    interest: 0,
    switches: 0,
    turn: 0,
    choice: null,
    pending: null,
    practiced: 0,
    distinct: 0,
    lastReason: 'Starting priorities',
    lastAt: 0,
    latestChoice: null,
  };
  m.focus = rank(m, profile)[0].id;
  return m;
}
const display = (s) => String(s ?? '').slice(0, 104);
export function update(agent, profile, events, step) {
  agent.state ??= setup(profile);
  const m = agent.state;
  agent.seen ??= new Set();
  const active = profile.adapt;
  const notes = [];
  function add(key, points) {
    if (active) {
      const home = profile.initial[key];
      const range = key === 'persistence' ? 20 : 27;
      m.values[key] = score(clamp(m.values[key] + points, home - range, home + range));
    }
  }
  let ending = null;
  const before = m.focus;
  check(Array.isArray(events) && events.length <= 96, 'learning signals');
  for (const event of events) {
    check(event && cueTypes.includes(event.type), 'signal type');
    const { type, label, axis } = event;
    if (axis != null) check(tactics.includes(axis), 'signal motive');
    if (type === 'novelty') {
      const id = display(event.key || label);
      check(id, 'discovery ID');
      if (agent.seen.has(id)) continue;
      agent.seen.add(id);
      m.distinct++;
    }
    // Salient experience moves the policy. Forget part of earlier evidence
    // on a new observation, not every animation frame.
    if (active && type !== 'finish')
      for (const k of axes) add(k, (profile.initial[k] - m.values[k]) * 0.087);
    if (type === 'start') {
      check(!m.visits || m.pending !== null, 'unrequested restart');
      if (m.pending !== null) {
        m.restarts++;
        m.latestChoice.confirmed = step;
        m.pending = null;
      }
      m.visits++;
      m.strain = score(m.strain * 0.52);
      m.routine = score(m.routine * 0.56);
      m.momentum = score(m.momentum * 0.5);
    }
    if (type === 'practice' || type === 'breakthrough') {
      const big = type === 'breakthrough';
      m.practiced++;
      m.momentum = score(m.momentum * 0.86 + (big ? 17 : 5));
      m.strain = score(m.strain - (big ? 5 : 2));
      m.interest = score(m.interest * 0.93);
      m.routine = score(m.routine + (big ? -3 : 2));
      if (active) {
        const gain =
          ((100 - m.skill) * (big ? 0.009 : 0.005) * (1 + m.values.precision / 200)) /
          (1 + m.practiced / 35);
        m.skill = score(m.skill + gain);
        add(axis || 'precision', big ? 1.6 : 0.24);
        add('persistence', big ? 0.6 : 0.11);
        add('safety', big ? -0.7 : -0.32);
        add('pace', big ? 0.6 : 0.18);
      }
    }
    if (type === 'reward') {
      m.strain = score(m.strain - 2);
      m.momentum = score(m.momentum * 0.86 + 9);
      m.routine = score(m.routine - 1);
      add(axis || 'progress', 1.4);
      add('persistence', 0.4);
    }
    if (type === 'novelty') {
      m.interest = score(m.interest * 0.78 + 24);
      m.routine = score(m.routine * 0.35);
      add('discovery', 3);
      add(axis || 'planning', 2.5);
      add('persistence', 0.9);
    }
    if (type === 'setback' || type === 'stalled') {
      const missed = type === 'setback';
      m.strain = score(m.strain + (missed ? 28 : 11));
      m.momentum = score(m.momentum * 0.42);
      m.routine = score(m.routine + (missed ? 6 : 18));
      m.interest = score(m.interest * 0.63);
      add('pace', missed ? -6 : -2);
      add('safety', missed ? 9 : 2);
      add('planning', missed ? 4 : 3);
      add('discovery', missed ? -3 : 6);
      add('precision', m.values.persistence > 73 ? 3 : -1);
      add('persistence', -(missed ? 6 : 3) * (1.25 - profile.initial.persistence / 125));
    }
    if (type === 'finish') ending = display(label) || 'Attempt complete';
    notes.push({ type, label: display(label) || type });
  }
  const [best, ...rest] = rank(m, profile);
  const old = [best, ...rest].find((x) => x.id === before);
  if (
    active &&
    notes.length &&
    best.id !== before &&
    step - m.turn >= 3 + profile.setting * 3 &&
    best.value - old.value >= 3 + profile.setting * 2
  ) {
    m.focus = best.id;
    m.switches++;
    m.turn = step;
  }
  if (notes.length) {
    const prominent =
      notes.find((e) => e.type === 'setback' || e.type === 'stalled') ||
      notes.find((e) => e.type === 'novelty' || e.type === 'breakthrough') ||
      notes.at(-1);
    m.lastReason = prominent.label;
    m.lastAt = step;
  }
  // The fixed-preference control keeps motor skill and priorities constant, sees
  // the same events and still makes a choice using its initial persistence.
  const decision = vote(profile, active ? m : { ...m, strain: 0, routine: 0, momentum: 0, interest: 0 });
  m.choice = null;
  if (ending !== null) {
    check(m.visits === m.finished + 1 && m.pending === null, 'end without active attempt');
    m.finished++;
    const again = decision.margin > 0;
    m.choice = { ...decision, again, at: step, outcome: ending, attempt: m.finished, confirmed: null };
    m.latestChoice = m.choice;
    if (again) m.pending = step;
  }
  if (m.pending !== null && step - m.pending > 6)
    throw Error('Missing new start after a retry input. Check the controller.');
  const switched = before === m.focus ? null : { from: labels[before], to: labels[m.focus] };
  // Emit a copy so later updates can never rewrite earlier evidence.
  return structuredClone({
    ...m,
    notes,
    switched,
    margin: decision.margin,
    driver: decision.reason,
    goal: aims[m.focus],
    tactic: tactics[m.focus],
    fixed: !active,
  });
}

export function summarize(history, id) {
  const rows = history.map((f) => f.lanes[id]).filter((l) => l && !l.heldFrame && l.mind);
  if (!rows.length) return null;
  const end = rows.at(-1),
    start = rows[0],
    m = end.mind;
  const decisions = rows.filter((l) => l.mind.choice).map((row) => ({ ...row.mind.choice, ms: row.ms }));
  const began = rows.filter((l) => l.mind.notes.some((n) => n.type === 'start'));
  for (let i = 0; i < decisions.length; i++) {
    const next = began[i + 1];
    if (decisions[i].again && next && next.step > decisions[i].at) decisions[i].confirmed = next.step;
  }
  const first = decisions[0];
  return {
    id,
    first: !first
      ? 'unreached'
      : !first.again
        ? 'stopped'
        : first.confirmed == null
          ? 'pending'
          : 'restarted',
    name: end.name,
    card: end.audience,
    variant: end.lens,
    seed: end.seed,
    ms: end.ms,
    status: end.status,
    initial: start.mind.values,
    values: m.values,
    skillGain: short(m.skill - start.mind.skill),
    switches: m.switches,
    visits: m.visits,
    finished: m.finished,
    restarts: m.restarts,
    decisions,
    discoveries: m.distinct,
    peakStrain: Math.max(...rows.map((l) => l.mind.strain)),
    metrics: end.metrics,
    totals: end.totals,
  };
}
export function outcomes(history) {
  const rows = (history[0]?.lanes ?? []).map((_, id) => summarize(history, id)).filter(Boolean);
  const tally = (key) => rows.filter((row) => row.first === key).length;
  const confirmed = tally('restarted'),
    stopped = tally('stopped'),
    pending = tally('pending');
  return {
    rows,
    confirmed,
    stopped,
    pending,
    unreached: tally('unreached'),
    eligible: confirmed + stopped,
  };
}
