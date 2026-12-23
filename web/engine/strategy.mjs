// Policy contract for strategic decisions. The pilot alone owns mechanical inputs.
import { axes, aims, labels, check, clamp } from './population.mjs';
export const goals = axes.slice(0, 6);
export const cues = ['identity', 'novelty', 'strain', 'practice', 'momentum', 'memory', 'routine'];
export const reasonNames = [
  'Starting preferences',
  'Curiosity',
  'Recent difficulty',
  'Practice',
  'Recent progress',
  'Earlier visits',
  'Repetition',
];
export const decisionSchema = {
  type: 'object',
  properties: { goal: { type: 'string', enum: goals }, cue: { type: 'string', enum: cues } },
  additionalProperties: false,
  required: ['goal', 'cue'],
};
export const instruction = [
  'Choose the next short-term goal for ONE simulated game player, staying true to their interests.',
  'precision = technique, discovery = investigate, progress = collect, pace = speed, safety = survive, planning = prepare.',
  'Read priorities (0-100), skill, recent experience and any previous visits. Evidence counts favorable and unfavorable signals under each goal. Higher strain means struggling. Routine means repetition.',
  'Practice records are resolved moves, with discounted prior practice included. Pick a goal, which can match the current one. Pick a cue that supports it. Only use memory if prior visits exist.',
  'Reply with one JSON object only. goal must be one of ' +
    goals.join(', ') +
    '. cue must be one of ' +
    cues.join(', ') +
    '.',
].join(' ');
export function decision(value, packet) {
  check(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === 2 &&
      goals.includes(value.goal) &&
      cues.includes(value.cue) &&
      (value.cue !== 'memory' || packet.previous?.visits > 0),
    'strategy decision'
  );
  return { goal: value.goal, cue: value.cue };
}
const tenths = (v) => Math.round(v * 10) / 10;
const rounded = (v) => tenths(clamp(v));
const goalMap = (fn) => Object.fromEntries(goals.map((k, i) => [k, fn(k, i)]));
const counted = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1000000;
const pair = (p) => Array.isArray(p) && p.length === 2 && p.every(counted);
const six = (fn) => goals.map(fn);
export function checkVisit(r, techniques) {
  check(
    r &&
      counted(r.visits) &&
      r.visits >= 1 &&
      ['restarted', 'stopped', 'unreached', 'pending'].includes(r.first) &&
      Number.isFinite(r.skill) &&
      r.skill >= 0 &&
      r.skill <= 100 &&
      Array.isArray(r.values) &&
      r.values.length === 7 &&
      r.values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100) &&
      goals.includes(r.favorite) &&
      Array.isArray(r.seen) &&
      r.seen.length <= 128 &&
      r.seen.every((x) => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x)) &&
      Array.isArray(r.evidence) &&
      r.evidence.length === 6 &&
      r.evidence.every(pair) &&
      Array.isArray(r.trials) &&
      r.trials.length === techniques &&
      r.trials.every((p) => pair(p) && p[0] <= p[1] && p[1] <= 24),
    'visit data'
  );
  // Project fields explicitly. Unknown data must never become part of a provider request.
  const { visits, first, skill, values, favorite, seen, evidence, trials } = r;
  return structuredClone({ visits, first, skill, values, favorite, seen, evidence, trials });
}
// Resume long-term traits but start a fresh attempt. Motor memory and opinions
// fade between visits. No timer, unreconciled input, score or retry is restored.
export function recall(agent, profile, r, methods) {
  if (!r) return;
  const m = agent.state;
  for (const [i, k] of axes.entries())
    m.values[k] = rounded(profile.initial[k] + 0.55 * (r.values[i] - profile.initial[k]));
  m.skill = rounded(profile.skill + 0.7 * (r.skill - profile.skill));
  m.focus = goals
    .map((k, i) => ({ i, n: m.values[k] + (k === r.favorite ? 4 : 0) + (i === profile.accent ? 5 : 0) }))
    .sort((a, b) => b.n - a.n)[0].i;
  m.lastReason = 'Recalled earlier practice';
  if (methods?.length)
    agent.trials = methods.map(({ name, motive }, i) => ({
      name,
      motive,
      success: r.trials[i][0],
      trials: r.trials[i][1],
    }));
}
function fadeGoodBad(row) {
  const n = row[0] + row[1];
  const weight = n ? Math.min(0.65, 24 / n) : 0;
  return row.map((x) => Math.round(x * weight));
}
function fadeAttempts({ success, trials }) {
  const n = Math.min(24, Math.round(trials * 0.7));
  return [trials ? Math.round((success * n) / trials) : 0, n];
}
export function newLife(r) {
  return {
    prior: r,
    history: six(() => 0),
    evidence: r ? r.evidence.map((p) => [...p]) : six(() => [0, 0]),
    first: 'unreached',
    last: null,
    lastChoice: null,
    count: 0,
    switches: 0,
    rejected: 0,
    hold: null,
  };
}
// Credit the goal that led to the observation, never one selected afterwards.
export function experience(life, m) {
  if (life.last !== null) {
    const row = life.evidence[life.last];
    if (m.notes.some((n) => ['setback', 'stalled'].includes(n.type))) row[1]++;
    else if (m.notes.some((n) => ['reward', 'novelty', 'practice', 'breakthrough'].includes(n.type)))
      row[0]++;
  }
  if (m.choice?.attempt === 1) life.first = m.choice.again ? 'pending' : 'stopped';
  if (life.first === 'pending' && m.restarts > 0) life.first = 'restarted';
}
export function remember(life, agent, hash) {
  const prior = life.prior;
  const history = life.history;
  const favorite = goals[history.indexOf(Math.max(...history))];
  const seen = [...new Set([...(prior?.seen ?? []), ...Array.from(agent.seen || [], hash)])].slice(-128);
  return {
    visits: (prior?.visits || 0) + 1,
    first: life.first,
    skill: agent.state.skill,
    values: axes.map((k) => agent.state.values[k]),
    favorite,
    seen,
    evidence: life.evidence.map(fadeGoodBad),
    trials: (agent.trials || []).map(fadeAttempts),
  };
}
export function plannerPacket(profile, m, life, trials = []) {
  const r = life.prior;
  return {
    persona: profile.key,
    level: profile.tier,
    current: m.tactic,
    lastPlan: life.lastChoice?.goal ?? null,
    attempt: m.visits,
    practice: trials.map((t) => ({ motive: t.motive, successes: t.success, tries: t.trials })),
    skill: m.skill,
    priorities: Object.fromEntries(axes.map((k) => [k, m.values[k]])),
    interest: m.interest,
    strain: m.strain,
    momentum: m.momentum,
    routine: m.routine,
    recent: m.notes.map((n) => n.type).slice(-4),
    evidence: goalMap((k, i) => life.evidence[i].slice()),
    previous: r
      ? { visits: r.visits, first: r.first, favorite: r.favorite, skill: r.skill, known: r.seen.length }
      : null,
  };
}
// Inputs for an optional portable six-output linear policy. Bias is column zero.
export const inputs = [
  'bias',
  ...axes,
  'skill',
  'interest',
  'strain',
  'momentum',
  'routine',
  'visited',
  ...goals.map((k) => 'evidence-' + k),
];
const posterior = ([yes, no]) => (yes + 1) / (yes + no + 2);
export function features(p) {
  return [
    1,
    ...axes.map((k) => p.priorities[k] / 100),
    p.skill / 100,
    p.interest / 100,
    p.strain / 100,
    p.momentum / 100,
    p.routine / 100,
    Number(!!p.previous),
    ...goals.map((k) => posterior(p.evidence[k])),
  ];
}
export function validateWeights(file) {
  check(
    file?.schema === 'the-gauntlet/linear/1' &&
      JSON.stringify(file.inputs) === JSON.stringify(inputs) &&
      JSON.stringify(file.goals) === JSON.stringify(goals) &&
      Array.isArray(file.weights) &&
      file.weights.length === goals.length &&
      file.weights.every(
        (r) =>
          Array.isArray(r) &&
          r.length === inputs.length &&
          r.every((v) => Number.isFinite(v) && Math.abs(v) <= 100)
      ),
    'local policy matrix'
  );
  return file.weights;
}
export function localDecision(p, weights) {
  // Scout uses a preference prior, current signals and a bounded exploration
  // bonus over each goal's observed successes. No training data or downloads.
  const x = features(p);
  const signal = [
    p.skill * 0.12,
    p.interest * 0.35 + p.routine * 0.24,
    p.momentum * 0.16,
    -p.strain * 0.31,
    p.strain * 0.69,
    p.routine * 0.32,
  ];
  const scores = goals.map((k, i) => {
    if (weights) return weights[i].reduce((s, w, j) => s + w * x[j], 0);
    const row = p.evidence[k];
    return (
      0.72 * p.priorities[k] + signal[i] + 32 * (posterior(row) - 0.5) + 16 / Math.sqrt(1 + row[0] + row[1])
    );
  });
  const i = scores.indexOf(Math.max(...scores)),
    goal = goals[i];
  const cue = weights
    ? 'identity'
    : i === 4 && p.strain > 18
      ? 'strain'
      : i === 1 && p.interest > 22
        ? 'novelty'
        : i === 5 && p.routine > 18
          ? 'routine'
          : p.previous?.favorite === goal
            ? 'memory'
            : p.evidence[goal][0] > 2
              ? 'practice'
              : 'identity';
  return { goal, cue };
}
// Each slot has at most one call. Prefer a meaningful event in its first
// quarter, otherwise use the deadline. This depends only on the game clock.
export function checkpoint(life, m, index, steps, checks) {
  if (!checks || !index || index >= steps || life.count >= checks || m.choice || m.pending !== null)
    return false;
  const width = steps / checks,
    start = Math.floor(life.count * width);
  if (index <= start) return false;
  return (
    index >= start + Math.max(1, Math.min(40, Math.floor(width / 4))) ||
    m.notes.some((n) => ['start', 'setback', 'stalled', 'breakthrough', 'novelty'].includes(n.type))
  );
}
export function applyStrategy(life, m, decisionAtStep, index, stepMs) {
  const native = m.tactic;
  if (m.choice || m.notes.some((n) => n.type === 'start') || index >= life.hold?.until) life.hold = null;
  if (decisionAtStep) {
    life.count++;
    life.lastChoice = decisionAtStep;
    if (decisionAtStep.goal) {
      life.hold = { goal: decisionAtStep.goal, until: index + Math.max(1, Math.round(10000 / stepMs)) };
    } else {
      life.rejected++;
      life.hold = null;
    }
  }
  if (life.hold) {
    m.tactic = life.hold.goal;
    m.focus = goals.indexOf(m.tactic);
    m.goal = aims[m.focus];
  }
  m.switched = null;
  if (life.last !== null && m.focus !== life.last) {
    m.switched = { from: labels[life.last], to: labels[m.focus] };
    life.switches++;
  }
  m.switches = life.switches;
  life.last = m.focus;
  life.history[m.focus]++;
  m.strategy = {
    native,
    until: life.hold?.until ?? null,
    calls: life.count,
    missed: life.rejected,
    ...(decisionAtStep ? { decision: decisionAtStep } : {}),
    ...(life.hold ? { cue: life.lastChoice.cue } : {}),
    visits: life.prior?.visits || 0,
  };
}
