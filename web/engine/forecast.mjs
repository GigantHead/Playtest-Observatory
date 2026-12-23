// Only the fresh evaluation visit predicts a first-time player's voluntary
// choice. Practice and scheduled return visits never become retention labels.
import { activities, fields, valid, suitable, fingerprint, INVITE } from './participant.mjs';
import { rosterKeys } from './population.mjs';
export const FORECAST = 'the-gauntlet/forecast/1';
export const METHOD = 'first-free-retry/1';
export const MIN_BOTS = 3;
export const LIMITS = Object.freeze({ train: 20, test: 10 });
const keys = Object.keys(activities);
const count = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 100000;
const seed = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 2147483647;
const text = (s, n) => typeof s === 'string' && s.length <= n && !/[\0-\x1F\x7F]/.test(s);
const sortFields = (v) =>
  Array.isArray(v)
    ? v.map(sortFields)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sortFields(v[k])])
        )
      : v;
const hash = async (data) => {
  const bytes = new TextEncoder().encode(JSON.stringify(sortFields(data)));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
};
export function invitation(f) {
  return { schema: INVITE, study: f.study, build: f.build, lock: f.lock };
}
export function profileStatus(group) {
  if (!group.supported) return 'unsupported';
  if (!group.n) return 'absent';
  if (group.outcomes.some((c) => c.yes + c.no < MIN_BOTS)) return 'thin';
  return 'ready';
}
export const probability = (c) => (c.yes + 1) / (c.yes + c.no + 2);
export function coverage(f) {
  const rows = f.groups.map((g) => ({ ...g, status: profileStatus(g) }));
  const ready = rows.filter((g) => g.status === 'ready');
  const totals = f.controllers.map((_, i) =>
    ready.reduce(
      (acc, g) => {
        const c = g.outcomes[i];
        acc.yes += c.yes;
        acc.no += c.no;
        acc.open += c.open;
        return acc;
      },
      { yes: 0, no: 0, open: 0 }
    )
  );
  return { rows, ready, totals };
}
function shape(f) {
  fields(f, [
    'schema',
    'method',
    'study',
    'build',
    'pilot',
    'engine',
    'strategy',
    'browser',
    'completed',
    'board',
    'rosterSeed',
    'maps',
    'checks',
    'profiles',
    'steps',
    'controllers',
    'groups',
    'lock',
  ]);
  valid(
    f.schema === FORECAST &&
      f.method === METHOD &&
      suitable(f.study) &&
      [f.build, f.pilot, f.engine, f.strategy, f.lock].every(fingerprint),
    'forecast identity'
  );
  valid(
    typeof f.completed === 'string' &&
      Number.isFinite(Date.parse(f.completed)) &&
      text(f.completed, 40) &&
      text(f.browser, 90) &&
      seed(f.board) &&
      seed(f.rosterSeed) &&
      f.board !== f.rosterSeed &&
      ['shared', 'varied'].includes(f.maps),
    'forecast conditions'
  );
  valid(
    count(f.checks) &&
      f.checks >= 1 &&
      f.checks <= 8 &&
      count(f.steps) &&
      f.steps >= 1 &&
      f.steps <= 2400 &&
      count(f.profiles) &&
      f.profiles > 0,
    'forecast size'
  );
  valid(
    Array.isArray(f.controllers) &&
      f.controllers.length >= 2 &&
      f.controllers.length <= 7 &&
      f.controllers[0].id === 'native',
    'controller roster'
  );
  for (const p of f.controllers) {
    fields(p, ['id', 'model', 'label', 'fingerprint']);
    valid(
      typeof p.id === 'string' &&
        /^[a-z][a-z0-9_-]{0,38}$/.test(p.id) &&
        text(p.model, 150) &&
        text(p.label, 54) &&
        p.label.length > 0 &&
        fingerprint(p.fingerprint),
      'controller'
    );
  }
  valid(
    new Set(f.controllers.map((p) => p.fingerprint)).size === f.controllers.length,
    'duplicate controllers'
  );
  valid(Array.isArray(f.groups) && f.groups.length === keys.length, 'forecast profiles');
  let n = 0;
  for (const [i, g] of f.groups.entries()) {
    fields(g, ['profile', 'supported', 'n', 'outcomes']);
    valid(
      g.profile === keys[i] &&
        g.profile === rosterKeys[i] &&
        typeof g.supported === 'boolean' &&
        count(g.n) &&
        Array.isArray(g.outcomes) &&
        g.outcomes.length === f.controllers.length,
      'profile'
    );
    for (const row of g.outcomes) {
      fields(row, ['yes', 'no', 'open']);
      valid(
        [row.yes, row.no, row.open].every(count) && row.yes + row.no + row.open === g.n,
        'profile totals'
      );
    }
    n += g.n;
  }
  valid(n === f.profiles, 'player count');
  return f;
}
export async function verifyForecast(f) {
  shape(f);
  const { lock, ...inputs } = f;
  valid((await hash(inputs)) === lock, 'forecast fingerprint. Recover the original file');
  return f;
}
// The fingerprint detects accidental changes and links a response to an exact
// forecast. It does not establish authenticity or prove when a file was made.
export async function freezeStudy(s) {
  valid(
    s?.visits &&
      s.config?.adapt &&
      s.config.offset === 0 &&
      Array.isArray(s.planners) &&
      Array.isArray(s.fingerprints),
    'completed adaptive agent study'
  );
  valid(
    Array.isArray(s.unsupported) &&
      s.unsupported.every((x) => Number.isInteger(x) && x >= 1 && x <= keys.length),
    'partial persona list'
  );
  const controllers = s.planners.map((p, i) => ({ ...p, fingerprint: s.fingerprints[i] }));
  const groups = keys.map((profile, i) => ({
    profile,
    supported: !s.unsupported.includes(i + 1),
    n: 0,
    outcomes: controllers.map(() => ({ yes: 0, no: 0, open: 0 })),
  }));
  const index = new Map(groups.map((g) => [g.profile, g]));
  const baseline = s.visits['0-fresh'];
  for (const [i] of controllers.entries()) {
    const rows = s.visits[i + '-fresh'];
    valid(Array.isArray(rows) && rows.length === s.profiles, 'fresh visit coverage');
    for (const [k, row] of rows.entries()) {
      const g = index.get(row.persona),
        ref = baseline[k];
      valid(
        g &&
          row.visits === 0 &&
          row.number === k + 1 &&
          row.persona === ref.persona &&
          row.tier === ref.tier &&
          row.seed === ref.seed &&
          row.startSkill === ref.startSkill &&
          ['restarted', 'stopped', 'unreached', 'pending'].includes(row.first),
        'matched fresh player'
      );
      if (!i) g.n++;
      g.outcomes[i][row.first === 'restarted' ? 'yes' : row.first === 'stopped' ? 'no' : 'open']++;
    }
  }
  const data = {
    schema: FORECAST,
    method: METHOD,
    study: s.id,
    build: s.build,
    pilot: s.pilot,
    engine: s.engine,
    strategy: s.strategyRevision,
    browser: s.browser,
    completed: s.completed,
    board: s.board,
    rosterSeed: s.config.seed,
    maps: s.config.maps,
    checks: s.checks,
    profiles: s.profiles,
    steps: s.config.steps,
    controllers,
    groups,
  };
  return shape({ ...data, lock: await hash(data) });
}
