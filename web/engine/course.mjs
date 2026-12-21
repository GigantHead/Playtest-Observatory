// Sky Relay. All simulation quantities advance in fixed ticks. Rendering never changes state.
export const HZ = 30;
export const WIDTH = 384;
export const HEIGHT = 170;
export const SHIP_X = 76;
export const ENGINE = 'sky-relay/1';
export const BUILDS = {
  standard: {
    title: 'Original course',
    gap: 0,
    wait: 36,
    speed: 2,
    note: 'Moving gates and optional crystals.',
  },
  swift: {
    title: 'Quick recovery',
    gap: 0,
    wait: 6,
    speed: 2,
    note: 'One second less waiting after each crash.',
  },
  precise: {
    title: 'Narrow gates',
    gap: -7,
    wait: 36,
    speed: 2,
    note: 'Seven pixels less clearance on either side.',
  },
  wide: {
    title: 'Wide gates',
    gap: 9,
    wait: 36,
    speed: 2,
    note: 'Nine pixels more clearance on either side.',
  },
  rush: {
    title: 'Faster flight',
    gap: 0,
    wait: 36,
    speed: 2.7,
    note: '35% faster scroll with the same gates.',
  },
  double: {
    title: 'Fault · extra credit',
    gap: 0,
    wait: 36,
    speed: 2,
    note: 'Planted fault in the gate scoring path.',
    fault: 'credit',
  },
  wall: {
    title: 'Fault · blocked gate',
    gap: 0,
    wait: 36,
    speed: 2,
    note: 'Planted route obstruction.',
    fault: 'clearance',
  },
  stall: {
    title: 'Fault · stuck retry',
    gap: 0,
    wait: 36,
    speed: 2,
    note: 'Planted delay after a collision.',
    fault: 'retry',
  },
};
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const round = (x) => Math.round(x * 1000) / 1000;

// Independent indexed environmental samples keep the levels paired across different actions.
export function noise(seed, n, channel = 0) {
  let x = (seed ^ Math.imul(n + 23, 0x9e3779b9) ^ Math.imul(channel + 3, 0x632be5ab)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function course(seed, build = 'standard', length = 18) {
  if (!Object.hasOwn(BUILDS, build)) throw Error('Unknown course');
  if (
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 2147483647 ||
    !Number.isInteger(length) ||
    length < 1 ||
    length > 100
  )
    throw Error('Invalid course parameters');
  const spec = BUILDS[build],
    gates = [];
  let x = 0;
  for (let i = 0; i < length; i++) {
    const u = (j) => noise(seed, i, j);
    const span = Math.round(188 + 36 * u(1));
    x += span;
    const center = Math.round(50 + u(2) * 70);
    const swing = Math.round(4 + 18 * u(3));
    const side = center < 67 ? 1 : center > 103 ? -1 : u(4) < 0.5 ? -1 : 1;
    const gap = spec.fault === 'clearance' && i === 2 ? 1 : Math.round(19 + 10 * u(5)) + spec.gap;
    gates.push({
      id: i,
      x,
      span,
      center,
      swing,
      period: 86 + Math.round(u(6) * 68),
      phase: Math.floor(u(7) * 122),
      gap,
      gemX: x - Math.floor(45 + u(8) * 26),
      gemY: clamp(center + side * Math.round(43 + u(9) * 38), 17, HEIGHT - 17),
    });
  }
  return { ...spec, seed, build, gates, length };
}

export function centerAt(gate, t) {
  const q = ((t + gate.phase) % gate.period) / gate.period;
  return gate.center + gate.swing * (1 - 4 * Math.abs(0.5 - q));
}
export const RADIUS = 6;
export const GEM_RADIUS = 13;
export const thrust = (v, move) => v * 0.83 + move * 0.644;
export const vertical = (y, v) => clamp(y + v, 10, HEIGHT - 10);

export function startState() {
  return {
    t: 0,
    x: 0,
    y: HEIGHT / 2,
    v: 0,
    gate: 0,
    stage: 0,
    attempts: 0,
    idle: 0,
    wait: 0,
    retry: 0,
    crashes: 0,
    score: 0,
    gems: 0,
    firstGems: 0,
    seen: 0,
    gem: false,
    offered: false,
    close: 0,
    clearedAfterCrash: 0,
    firstClear: null,
    minClearance: null,
    lastMargin: null,
    finished: false,
    movement: 0,
    switches: 0,
    last: 0,
    crossed: 0,
    announced: false,
  };
}

export function tick(s, level, input, emit) {
  if (s.finished) return;
  s.t++;
  if (s.wait > 0) {
    s.wait--;
    s.idle++;
    s.retry++;
    if (!s.wait) emit?.('retry', 'Control restored', { gate: s.gate + 1, ticks: s.retry });
    return;
  }
  const g = level.gates[s.gate];
  if (!s.announced) {
    s.announced = true;
    emit?.('entry', 'Approaching gate ' + (g.id + 1), { gate: g.id + 1, gap: g.gap });
  }
  const before = s.y;
  s.v = thrust(s.v, input);
  s.y = vertical(s.y, s.v);
  s.movement += Math.abs(before - s.y);
  if (s.last && input && s.last !== input) s.switches++;
  if (input) s.last = input;
  s.x = Math.min(s.x + level.speed, g.x);
  s.stage++;
  if (!s.gem && s.x >= g.gemX && s.x - level.speed < g.gemX) {
    if (!s.offered) {
      s.seen++;
      s.offered = true;
    }
    const d = Math.abs(g.gemY - s.y);
    if (d <= GEM_RADIUS) {
      if (!s.crossed) s.firstGems++;
      s.gems++;
      s.gem = true;
      s.score += 35;
      emit?.('crystal', 'Crystal collected', { gate: g.id + 1, offset: round(d), points: 35 });
    } else {
      emit?.('bypass', 'Passed a crystal', { gate: g.id + 1, offset: round(d) });
    }
  }
  if (s.x < g.x) return;
  const center = centerAt(g, s.t);
  const margin = g.gap - RADIUS - Math.abs(s.y - center);
  s.lastMargin = round(margin);
  s.attempts++;
  if (margin < 0) {
    emit?.('crash', 'Clipped gate ' + (g.id + 1), {
      gate: g.id + 1,
      margin: round(margin),
      y: round(s.y),
      center: round(center),
      approach: s.stage,
      gap: g.gap,
      clearance: g.gap - RADIUS,
    });
    s.crashes++;
    s.crossed++;
    s.stage = 0;
    s.x = g.x - g.span;
    s.y = g.id ? level.gates[g.id - 1].center : HEIGHT / 2;
    s.v = 0;
    s.last = 0;
    s.retry = 0;
    s.wait = level.fault === 'retry' ? level.wait + 30 : level.wait;
    return;
  }
  if (s.crossed > 0) s.clearedAfterCrash++;
  s.minClearance = s.minClearance == null ? s.lastMargin : Math.min(s.minClearance, s.lastMargin);
  s.firstClear ??= s.t;
  if (margin < 4) s.close++;
  s.gate++;
  const earned = level.fault === 'credit' && s.gate === 2 ? 200 : 100;
  s.score += earned;
  emit?.('gate', 'Cleared gate ' + s.gate, {
    gate: s.gate,
    margin: round(margin),
    points: earned,
    retries: s.crossed,
  });
  s.gem = s.offered = s.announced = false;
  s.crossed = s.stage = 0;
  if (s.gate >= level.length) {
    s.finished = true;
    emit?.('finish', 'Relay complete', { ticks: s.t, score: s.score });
  }
}

export function metrics(s) {
  return {
    ticks: s.t,
    cleared: s.gate,
    attempts: s.attempts,
    crashes: s.crashes,
    score: s.score,
    crystals: s.gems,
    firstCrystals: s.firstGems,
    offers: s.seen,
    recoveries: s.clearedAfterCrash,
    idleTicks: s.idle,
    closeCalls: s.close,
    minMargin: s.minClearance,
    firstClear: s.firstClear,
    verticalTravel: round(s.movement),
    reversals: s.switches,
    finished: s.finished,
  };
}

// Observers have access to the level and expected rules. Policies never read the fault flag.
export function inspect(s, level, kind, data) {
  if ((kind === 'gate' || kind === 'crystal') && s.score !== s.gate * 100 + s.gems * 35)
    return {
      code: 'score',
      severity: 'S1',
      title: 'Score disagrees with rewards',
      expected: s.gate * 100 + s.gems * 35,
      observed: s.score,
      unit: 'points',
    };
  if (kind === 'entry' && 2 * data.gap < RADIUS * 2)
    return {
      code: 'opening',
      severity: 'S0',
      title: 'Opening smaller than ship',
      expected: RADIUS * 2,
      observed: data.gap * 2,
      unit: 'px minimum',
    };
  if (kind === 'retry' && data.ticks !== level.wait)
    return {
      code: 'recovery',
      severity: 'S1',
      title: 'Recovery outside declared delay',
      expected: level.wait,
      observed: data.ticks,
      unit: 'ticks',
    };
  return null;
}
