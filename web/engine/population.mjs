// Explicit scenario assumptions, not psychometric scores. Numbers are starting
// priorities on 0..100. Skill, preferences, and game seeds use separate draws.
export const axes = ['precision', 'discovery', 'progress', 'pace', 'safety', 'planning', 'persistence'];
export const labels = ['Technique', 'Discovery', 'Progress', 'Speed', 'Safety', 'Planning', 'Persistence'];
export const tiers = ['Learning', 'Familiar', 'Practiced'];
export const aims = [
  'Perfect the timing',
  'Try something new',
  'Gather rewards',
  'Push the pace',
  'Protect the run',
  'Plan the next move',
];
// The last string specifies the extra priority for each of the three approaches
// on the research card. The ordered setting changes commitment, not human ability.
const recipes = [
  ['speedrunner', 73, 72, 23, 96, 32, 74, 79, '104'],
  ['duelist', 95, 42, 42, 50, 42, 66, 93, '052'],
  ['alchemist', 44, 92, 78, 47, 37, 72, 76, '512'],
  ['outfitter', 57, 43, 94, 47, 60, 75, 75, '452'],
  ['strategist', 51, 45, 59, 57, 70, 95, 72, '534'],
  ['hotshot', 77, 65, 33, 94, 20, 35, 56, '350'],
  ['pathfinder', 41, 97, 50, 42, 45, 61, 62, '152'],
  ['lorekeeper', 35, 88, 71, 26, 54, 77, 62, '251'],
  ['roleplayer', 55, 77, 68, 29, 42, 64, 61, '201'],
  ['completionist', 59, 60, 98, 36, 58, 76, 91, '152'],
  ['builder', 60, 72, 81, 39, 54, 87, 78, '125'],
  ['optimizer', 71, 54, 78, 77, 37, 94, 79, '351'],
  ['rival', 86, 40, 60, 84, 38, 67, 84, '305'],
  ['lifeline', 58, 44, 55, 51, 91, 73, 74, '425'],
  ['host', 49, 71, 47, 64, 59, 54, 51, '132'],
  ['caretaker', 40, 62, 75, 22, 87, 69, 49, '251'],
  ['solver', 68, 74, 48, 39, 61, 96, 82, '514'],
  ['thrill-seeker', 67, 84, 38, 76, 19, 51, 57, '135'],
  ['virtuoso', 98, 29, 50, 68, 60, 55, 92, '304'],
  ['instigator', 37, 99, 24, 73, 12, 40, 57, '315'],
  ['ghost', 81, 48, 33, 29, 90, 83, 80, '041'],
  ['survivor', 54, 61, 71, 30, 98, 82, 70, '541'],
  ['driver', 85, 60, 42, 89, 41, 54, 73, '301'],
  ['coach', 47, 47, 79, 41, 68, 93, 73, '523'],
];
export const rosterKeys = recipes.map((r) => r[0]);
export const presets = {
  arcade: ['Arcade regulars', [1, 2, 3, 4, 5, 6, 10, 19, 22]],
  mastery: ['Challenge seekers', [1, 2, 2, 6, 13, 19, 19, 21, 23]],
  progress: ['Build experimenters', [3, 3, 4, 4, 5, 10, 11, 12, 17]],
  curiosity: ['Explorers & tinkerers', [3, 7, 7, 8, 9, 11, 17, 20, 20]],
  relaxed: ['Low-pressure play', [7, 8, 9, 14, 15, 16, 16, 21, 22]],
  all: ['Across the deck', recipes.map((_, i) => i + 1)],
};
export const MAX_POOL = 10000;
export const mixSeed = (seed, key) => {
  let n = (seed ^ Math.imul(key + 1, 0x9e3779b1)) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return (n ^ (n >>> 15)) >>> 0;
};
export function stream(seed) {
  let i = 0;
  return () => mixSeed(seed, i++) / 4294967296;
}
export const clamp = (v, a = 0, b = 100) => Math.min(b, Math.max(a, v));
export const sum = (xs) => xs.reduce((s, x) => s + x, 0);
export function check(ok, part) {
  if (!ok) throw Error('Invalid ' + part + '.');
}
const integer = (n, max, min = 0) => Number.isSafeInteger(n) && n >= min && n <= max;
const weights = (xs, n, max = 1e6) =>
  Array.isArray(xs) && xs.length === n && xs.every((x) => integer(x, max)) && sum(xs) > 0;
export function defaults({ preset = 'arcade', seed = 737, steps = 600, count = 9 } = {}) {
  check(Object.hasOwn(presets, preset), 'preset');
  const [name, ids] = presets[preset];
  return {
    name,
    seed,
    steps,
    count,
    pool: 0,
    offset: 0,
    adapt: true,
    maps: 'shared',
    method: 'quota',
    spread: 10,
    skills: [3, 4, 2],
    bias: axes.map(() => 0),
    weights: recipes.map((_, i) => ids.filter((id) => id === i + 1).length * 10),
    cells: recipes.map(() => Array(9).fill(1)),
  };
}
export function validateMix(x, limit = 12) {
  check(x && typeof x === 'object' && !Array.isArray(x), 'audience');
  const out = {};
  for (const k of Object.keys(defaults())) out[k] = x[k];
  const {
    name,
    seed,
    steps,
    count,
    pool,
    offset,
    adapt,
    maps,
    method,
    spread,
    skills,
    bias,
    weights: w,
    cells,
  } = out;
  check(
    typeof name === 'string' &&
      name.trim().length > 0 &&
      name.length <= 56 &&
      !/[\u0000-\u001f\u007f]/.test(name),
    'audience name'
  );
  out.name = name.trim();
  check(integer(seed, 2147483647), 'seed');
  check(integer(steps, 2400, 1), 'run length');
  check(integer(count, Math.min(limit, 12), 1), 'screen count');
  check(
    integer(pool, MAX_POOL) &&
      (pool === 0 || pool >= count) &&
      integer(offset, (pool || count) - 1) &&
      offset % count === 0,
    'population or group'
  );
  check(
    typeof adapt === 'boolean' && ['shared', 'varied'].includes(maps) && ['quota', 'draw'].includes(method),
    'experiment'
  );
  check(integer(spread, 35) && weights(skills, 3), 'skill distribution');
  check(
    Array.isArray(bias) && bias.length === axes.length && bias.every((n) => integer(n, 50, -50)),
    'preference shifts'
  );
  check(
    weights(w, recipes.length) &&
      Array.isArray(cells) &&
      cells.length === recipes.length &&
      cells.every((a) => weights(a, 9)),
    'player distribution'
  );
  return structuredClone(out);
}
function shuffle(xs, random) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}
// Whole paired choices stay together when sampling. A quota uses integer remainders,
// with seeded tie breaks. Profile and skill quotas are assigned independently.
export function assign(weights, size, method, seed) {
  const rand = stream(seed),
    total = sum(weights);
  if (method === 'draw')
    return Array.from({ length: size }, () => {
      let t = rand() * total;
      for (let j = 0; j < weights.length; j++) if ((t -= weights[j]) < 0) return j;
      throw Error('Invalid draw.');
    });
  const base = weights.map((w) => Math.floor((w * size) / total));
  const order = shuffle(
    weights.map((w, i) => ({ i, r: (w * size) % total })),
    rand
  ).sort((a, b) => b.r - a.r);
  for (const { i } of order.slice(0, size - sum(base))) base[i]++;
  return shuffle(
    base.flatMap((n, i) => Array(n).fill(i)),
    rand
  );
}
export function buildRoster(raw, cards, limit = 12) {
  const config = validateMix(raw, limit);
  const { seed, count, method, pool, offset, bias, spread, cells } = config;
  const size = pool || count;
  const draws = assign(config.weights, size, method, mixSeed(seed, 1));
  const levels = assign(config.skills, size, method, mixSeed(seed, 2));
  const totals = recipes.map(() => 0),
    seen = recipes.map(() => 0);
  for (const c of draws) totals[c]++;
  const ways = totals.map((n, i) => assign(cells[i], n, method, mixSeed(seed, i + 3)));
  const lanes = [];
  for (let j = 0; j < Math.min(size, offset + count); j++) {
    const i = draws[j],
      cell = ways[i][seen[i]++];
    if (j < offset) continue;
    const card = cards[i],
      [key, ...data] = recipes[i];
    check(card?.slug === key && card.id === i + 1, 'card order');
    const variant = Math.floor(cell / 3),
      setting = cell % 3,
      accent = Number(data.pop()[variant]);
    const identity = mixSeed(seed, j + 51),
      random = stream(identity);
    const initial = Object.fromEntries(
      axes.map((k, f) => {
        const jitter = Math.round((random() + random() - 1) * spread);
        const leaning = accent === f ? 18 : 0;
        const commitment = k === 'persistence' ? (setting - 1) * 14 : 0;
        return [k, clamp(data[f] + jitter + leaning + bias[f] + commitment)];
      })
    );
    const tier = levels[j];
    const skill = clamp([24, 53, 80][tier] + Math.round((random() + random() - 1) * spread), 5, 98);
    lanes.push({
      key,
      number: j + 1,
      card: card.id,
      cell,
      variant,
      setting,
      accent,
      identity,
      name: card.name,
      audience: card.title,
      lens: card.ways[variant][0],
      knob: card.knob[setting + 1],
      tier: tiers[tier],
      skill,
      initial,
      adapt: config.adapt,
      seedOffset: config.maps === 'shared' ? 0 : (mixSeed(seed, j + 50000) % 2147483646) + 1 - seed,
    });
  }
  return { config, lanes, totals };
}
// Import only the allocation of explicit card cases. No expression, source URL,
// participant label, external file path or controller from the plan is executed.
export function fromPlan(p, prior = defaults()) {
  check(
    p?.schema === 'the-gauntlet/panel/1' && ['deck', 'coverage', 'custom'].includes(p.source?.mode),
    'plan. Use a deck, one-card or custom card grid'
  );
  const entries = p.source.entries;
  check(
    Array.isArray(entries) &&
      entries.length > 0 &&
      entries.length <= 216 &&
      weights(p.counts, entries.length, MAX_POOL) &&
      sum(p.counts) === p.size &&
      integer(p.size, MAX_POOL, 1),
    'plan totals'
  );
  const rows = recipes.map(() => Array(9).fill(0)),
    seen = new Set();
  entries.forEach(({ card, key }, i) => {
    check(integer(card, 24, 1) && typeof key === 'string' && !seen.has(key), 'card identity');
    const k = Number(key.split('/')[1]) - 1;
    check(integer(k, 8) && key === rosterKeys[card - 1] + '/' + (k + 1), 'card case');
    seen.add(key);
    rows[card - 1][k] = p.counts[i];
  });
  const x = {
    ...prior,
    name: 'Imported card mix',
    method: 'quota',
    offset: 0,
    pool: p.size,
    count: Math.min(prior.count, p.size),
    weights: rows.map(sum),
    cells: rows.map((row) => (sum(row) ? row : Array(9).fill(1))),
  };
  return validateMix(x);
}
