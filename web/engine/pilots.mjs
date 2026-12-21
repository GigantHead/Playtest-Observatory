import { HEIGHT, noise, clamp, RADIUS, GEM_RADIUS, centerAt, round, thrust, vertical } from './course.mjs';
import { predict } from './network.mjs';

export const PROFILES = {
  mastery: {
    title: 'Precision practice',
    short: 'Precision',
    color: '#64e4c5',
    aim: 'Maintain clearance under pressure',
    values: [92, 55, 25, 78, 20, 30],
    weight: 'clearance',
  },
  explore: {
    title: 'Curious explorers',
    short: 'Discovery',
    color: '#ffbd70',
    aim: 'Take optional routes to crystals',
    values: [47, 39, 96, 62, 65, 60],
    weight: 'crystals',
  },
  strategy: {
    title: 'Deliberate planners',
    short: 'Strategy',
    color: '#bea6ff',
    aim: 'Plan crystal routes with safe exits',
    values: [42, 94, 70, 32, 40, 45],
    weight: 'planning',
  },
  relax: {
    title: 'Low-pressure flight',
    short: 'Relaxed',
    color: '#8abfff',
    aim: 'Favor simple, steady lines',
    values: [12, 25, 35, 12, 50, 70],
    weight: 'smoothness',
  },
  custom: {
    title: 'Custom audience',
    short: 'Custom',
    color: '#ef9dd8',
    aim: 'Test the declared mix of goals',
    values: [60, 60, 55, 50, 50, 50],
    weight: 'custom',
  },
};
export const TRAITS = [
  'Precision challenge',
  'Planning depth',
  'Discovery',
  'Retry tolerance',
  'Social play',
  'Story',
];
export const SKILLS = [
  { title: 'Newcomer', delay: 11, observation: 13, slip: 0.105, horizon: 21, cycles: 0, label: 'New' },
  { title: 'Practiced', delay: 7, observation: 6, slip: 0.036, horizon: 39, cycles: 0.65, label: 'Mid' },
  { title: 'Expert', delay: 4, observation: 2, slip: 0.008, horizon: 64, cycles: 1, label: 'Pro' },
];
export const CONTROLLERS = {
  search: 'Trajectory search',
  neural: 'Neural · original',
  adapted: 'Neural · mixed training',
  varied: 'Neural · varied profiles',
  guided: 'Neural · explicit goals',
  reflex: 'Reactive steering',
  direct: 'Gate chaser',
  random: 'Random controls',
  idle: 'No input',
};
export const LEARNED = ['neural', 'adapted', 'varied', 'guided'];
export const JOBS = {
  choice: 'Audience behavior',
  action: 'Timing margins',
  route: 'Optional routes',
  input: 'Control reversals',
  opening: 'First encounter',
  edges: 'Boundary stress',
  retry: 'Recovery',
};
const NAMES = [
  'Kite',
  'Nova',
  'Rook',
  'Pip',
  'Sol',
  'Echo',
  'Rune',
  'Sage',
  'Atlas',
  'Nix',
  'Moss',
  'Finn',
];
export function agents(config) {
  const { profiles, count, traits, controller, job, seed } = config;
  const columns = Math.floor(count / profiles.length);
  const extra = count % profiles.length,
    split = extra * (columns + 1);
  const output = [];
  for (let id = 0; id < count; id++) {
    const row = id < split ? Math.floor(id / (columns + 1)) : extra + Math.floor((id - split) / columns);
    const key = profiles[row],
      col = id < split ? id % (columns + 1) : (id - split) % columns;
    const p = PROFILES[key];
    const role = config.roster?.[id] ?? { name: NAMES[id], job, controller };
    const skill = role.job === 'opening' ? 0 : config.skill === 'mixed' ? col % 3 : Number(config.skill);
    const values = traits?.[key] || p.values;
    output.push({
      id,
      name: role.name,
      key,
      col,
      row,
      skill,
      values: [...values],
      theme: config.themes === 'paired' ? col : id,
      job: role.job,
      controller: role.controller,
      seed: (seed + col * 3959) % 2147483648,
    });
  }
  return output;
}

const sign = (z, dead = 2) => (z > dead ? 1 : z < -dead ? -1 : 0);
export const MOVE = ['Climb', 'Coast', 'Dive'];
const describe = (a, goal) => MOVE[a + 1] + ' · ' + goal;

// Explicit sensor properties. One gate in sight. No mutation IDs or future random inputs.
export function observe(s, level, a) {
  const k = SKILLS[a.skill],
    g = level.gates[s.gate];
  const local = Math.floor(s.stage / k.delay) + 1009 * s.gate + 101 * s.crossed;
  const jitter = (n) => (noise(a.seed, local, n) * 2 - 1) * k.observation;
  const dt = Math.ceil((g.x - s.x) / level.speed);
  const gemTicks = Math.ceil((g.gemX - s.x) / level.speed);
  const y = s.y + jitter(10) * 0.3;
  const sensed = centerAt(g, s.t) + jitter(11);
  const v = centerAt(g, s.t) - centerAt(g, s.t - 1);
  const preview = Math.min(dt, k.horizon);
  const projected = sensed + k.cycles * clamp(v * preview, -g.swing, g.swing);
  return {
    y,
    v: s.v,
    target: clamp(projected, 10, HEIGHT - 10),
    center: sensed,
    gate: s.gate + 1,
    gap: g.gap - RADIUS,
    dt,
    gemTicks,
    gemY: g.gemY + jitter(12) * 0.6,
    possible: !s.gem && gemTicks > 0,
    slip: noise(a.seed, local, 15) < k.slip,
    random: noise(a.seed, local, 16),
    seen: Math.max(0, s.crossed),
  };
}

// Reward for pursuing an optional route is separate from ability and the observation noise.
function objective(o, a) {
  const [precision, planning, discovery, tolerance] = a.values;
  if (!o.possible) return false;
  if (a.job === 'route') return true;
  if (a.job === 'action') return false;
  const risk = (80 * Math.abs(o.gemY - o.target)) / Math.max(12, o.dt - o.gemTicks) / 3.6;
  const fatigue = o.seen * (100 - tolerance) * 0.75;
  const motivation = discovery - precision * 0.27 + tolerance * 0.23 + 18;
  return motivation > 19 + risk * (0.4 + planning / 160) + fatigue;
}

function feedback(distance, velocity) {
  return sign(distance - velocity * 4.3, 5);
}

// Model-predictive control. Simulate three legal first actions, then use a
// cheap stabilizing policy through a bounded horizon. No peeking at game outcomes.
function lookahead(o, a) {
  return Math.max(1, Math.min(o.dt, Math.round(SKILLS[a.skill].horizon * (0.55 + a.values[1] * 0.006))));
}
function search(o, a, seek) {
  const k = SKILLS[a.skill];
  const [precision, , , tolerance] = a.values;
  const horizon = lookahead(o, a);
  const options = [];
  for (const first of [0, -1, 1]) {
    let y = o.y,
      v = o.v,
      cost = 0,
      last = first;
    for (let i = 1; i <= horizon; i++) {
      const toGem = seek && i <= o.gemTicks;
      const aim = toGem ? o.gemY : o.target;
      const move = (i - 1) % k.delay === 0 ? (i === 1 ? first : feedback(aim - y, v)) : null;
      if (move !== null) last = move;
      v = thrust(v, last);
      y = vertical(y, v);
      if (i === o.gemTicks && toGem) {
        const d = Math.abs(y - o.gemY);
        cost += d + (d > GEM_RADIUS ? 50 : 0);
      }
      if (i === o.dt) {
        const d = Math.abs(y - o.target);
        cost += d * (2 + precision / 40) + (d > o.gap ? 170 + 100 - tolerance : 0);
      }
      if (i === Math.min(k.delay, horizon) || i === horizon) {
        cost += Math.abs(aim - (y + v * 3.6)) * (i === horizon ? 0.55 : 0.35);
      }
      cost += Math.abs(v) * (0.01 + (100 - precision) * 0.0006);
    }
    options.push({ move: first, cost: round(cost) });
  }
  options.sort((u, v) => u.cost - v.cost);
  return { move: options[0].move, options, horizon };
}

export function decide(s, level, a) {
  const k = SKILLS[a.skill],
    o = observe(s, level, a);
  let goal = 'center on gate ' + o.gate;
  const guided = a.controller === 'guided';
  let horizon = guided ? lookahead(o, a) : 0;
  let seek = (guided || ['search', 'reflex'].includes(a.controller)) && objective(o, a);
  const net = LEARNED.includes(a.controller) ? predict(o, a.values, k, a.controller, seek, horizon) : null;
  if (net && !guided) seek = o.possible && net.route >= 0.5;
  let move = 0,
    options;
  let focus = seek ? o.gemY : o.target;
  if (a.controller === 'idle') goal = 'no-input baseline';
  else if (a.controller === 'random') {
    move = Math.floor(o.random * 3) - 1;
    goal = 'random baseline';
  } else if (a.controller === 'direct') {
    move = sign(o.center - o.y, 5);
    goal = 'follow gate ' + o.gate;
    focus = o.center;
  } else if (a.job === 'retry' && !o.seen && o.gate % 3 === 1) {
    move = 1;
    goal = 'probe recovery';
  } else if (a.job === 'edges' && o.dt > 30) {
    move = o.gate % 2 ? -1 : 1;
    goal = 'test boundary';
  } else if (a.job === 'input' && o.dt > 32) {
    move = ((s.stage / k.delay) | 0) % 2 ? -1 : 1;
    goal = 'reverse thrust';
  } else {
    if (seek) goal = 'target crystal';
    else if (o.seen) goal = 'recover gate ' + o.gate;
    else if (o.dt <= k.delay * 2) goal = 'clear gate ' + o.gate;
    if (a.controller === 'search') ({ move, options, horizon } = search(o, a, seek));
    else if (net) move = net.move;
    else move = feedback(focus - o.y, o.v);
  }
  const intended = move;
  if (o.slip && a.controller !== 'idle' && a.controller !== 'random') {
    move = move ? 0 : o.random < 0.5 ? -1 : 1;
    goal = 'simulated input slip';
  }
  const ticks = k.delay;
  return {
    move,
    intended,
    goal,
    label: describe(move, goal),
    ticks,
    horizon,
    gate: o.gate,
    offset: round(o.center - o.y),
    clearance: o.gap,
    toGate: o.dt,
    targetY: round(focus),
    shipY: round(o.y),
    crystalVisible: o.possible,
    seeking: seek,
    rationale: guided
      ? 'The profile rule chose ' +
        (seek ? 'a crystal detour' : 'the gate') +
        '. The network used this goal and a ' +
        horizon +
        '-tick planning horizon to choose ' +
        MOVE[intended + 1].toLowerCase() +
        '.'
      : net
        ? 'Local network selected ' +
          MOVE[intended + 1].toLowerCase() +
          ' from three inputs. Trained on search decisions, with a separate route prediction.'
        : a.controller === 'search' && options
          ? 'Lowest projected route cost across three controls over ' +
            horizon +
            ' ticks. ' +
            (seek ? 'Crystal detour accepted.' : 'Prefer the gate line.')
          : CONTROLLERS[a.controller] + ' · ' + JOBS[a.job] + '.',
    ...(guided
      ? { modelScores: net.scores.map(round), explicitGoal: true }
      : net
        ? { modelScores: net.scores.map(round), crystalScore: round(net.route) }
        : {}),
    ...(options ? { alternatives: options } : {}),
  };
}
