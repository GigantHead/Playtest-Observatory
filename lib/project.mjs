// Only explicit local commands may load a trusted game pilot. Scoring files
// alone never loads a project, pilot, inference service or game.
import { readFile, writeFile, lstat, mkdir, copyFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, resolve } from 'node:path';
import { defaults, rosterKeys, validateMix, check } from '../web/engine/population.mjs';
import { fields } from '../web/engine/participant.mjs';
import { openGame } from './bridge.mjs';

export const version = JSON.parse(
  await readFile(new URL('../package.json', import.meta.url), 'utf8')
).version;
export const PROJECT = 'the-gauntlet/project/1';
export const single = { flag: 'wx', mode: 0o600 };
export const compact = (value) => JSON.stringify(value, null, 2) + '\n';
export async function loadJson(path, limit = 1_048_576) {
  const info = await lstat(path);
  check(info.isFile() && info.size <= limit, 'file. Use a regular JSON file within the size limit');
  try {
    return JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  } catch {
    throw Error('Could not read ' + path + ' as UTF-8 JSON.');
  }
}
export async function createFolder(path) {
  try {
    await mkdir(path, { mode: 0o700 });
  } catch (e) {
    if (e.code === 'EEXIST')
      throw Error('That directory already exists. Choose a new folder. Nothing was replaced.');
    throw e;
  }
}
export async function createProject(directory) {
  const root = resolve(directory);
  await createFolder(root);
  const config = defaults({ preset: 'all', steps: 125, count: 8, seed: 7575 });
  config.name = 'Delivery routes';
  config.pool = 16;
  config.maps = 'varied';
  config.weights = rosterKeys.map((k) =>
    Number(['speedrunner', 'strategist', 'completionist', 'pathfinder'].includes(k))
  );
  const manifest = {
    schema: PROJECT,
    game: 'garden.html',
    pilot: 'routes.mjs',
    audience: 'audience.json',
    board: 641,
    checks: 3,
    assertions: [{ metric: 'deliveries', min: 1, share: 0.75 }],
  };
  for (const file of [manifest.game, manifest.pilot]) {
    await copyFile(
      new URL('../examples/' + file, import.meta.url),
      join(root, file),
      constants.COPYFILE_EXCL
    );
  }
  const files = {
    'LICENSE-Gauntlet.txt': await readFile(new URL('../LICENSE', import.meta.url), 'utf8'),
    'gauntlet.json': compact(manifest),
    'audience.json': compact({ schema: 'the-gauntlet/audience/1', config }),
    '.gitignore':
      '.gauntlet/\nanswers/\n*.local.json\n.env*\nplayer-*.json\nplayer-check-in-*.html\ninvite.json\nforecast.json\ncheck-in.html\ngauntlet-*.json\ngauntlet-*.csv\n',
    'README.md': `# My Gauntlet playtest

The supplied Garden Courier demo is ready to run. From the parent project, replace
\`GAME\` below with this directory name and use the same CLI you used to initialize it.

1. Run \`gauntlet doctor GAME\` to check the local browser and pilot.
2. Run \`gauntlet scan GAME\` for a paired Native and Scout check. Open brief.html for priorities and the full AI prompt.
3. Run \`gauntlet open GAME\` to watch the agents and edit the audience.
4. Run \`gauntlet study GAME\` to compare fresh and returning players and export a forecast.
5. Read the study brief, then use Inspect comparisons in Agent studies to validate against players.

In gauntlet.json, point game to your standalone HTML test build and pilot to your trusted
local JavaScript pilot. Paths are relative to this folder. Replace the example delivery
assertion with a metric your pilot measures or set assertions to an empty array.
Export the audience from the live room and use it as audience.json with offset zero.

Keep .gauntlet and participant files private. A pilot runs with your Node permissions.
Only run projects you trust. The included game and pilot come from The Gauntlet under
Apache-2.0. See https://github.com/GigantHead/The-Gauntlet for documentation.
`,
  };
  for (const [key, content] of Object.entries(files)) await writeFile(join(root, key), content, single);
  return { root, game: manifest.game, profiles: config.pool };
}
const pathKey = (k) => typeof k === 'string' && k.trim() !== '' && !/[\x00-\x1f]/.test(k);
export async function readProject(directory) {
  const root = resolve(directory);
  const p = await loadJson(join(root, 'gauntlet.json'));
  fields(p, ['schema', 'game', 'pilot', 'audience', 'board', 'checks', 'assertions']);
  check(p.schema === PROJECT && [p.game, p.pilot, p.audience].every(pathKey), 'project file or path');
  const audience = await loadJson(resolve(root, p.audience));
  check(audience?.schema === 'the-gauntlet/audience/1', 'audience file. Export an audience in the studio');
  const config = validateMix(audience.config);
  check(
    config.adapt && config.offset === 0,
    'audience. Start at the first group and enable adaptive players'
  );
  check(
    Number.isInteger(p.board) && p.board >= 0 && p.board <= 2147483647 && p.board !== config.seed,
    'comparison board. Choose a different seed from the roster'
  );
  check(Number.isInteger(p.checks) && p.checks >= 1 && p.checks <= 8, 'checkpoints. Use 1 to 8');
  check(Array.isArray(p.assertions) && p.assertions.length <= 40, 'scan assertions');
  for (const a of p.assertions) {
    check(
      a &&
        typeof a.metric === 'string' &&
        a.metric.trim() &&
        a.metric.length <= 120 &&
        Object.keys(a).every((k) => ['min', 'max', 'metric', 'share'].includes(k)) &&
        (a.min !== undefined || a.max !== undefined) &&
        [a.min, a.max].every((v) => v === undefined || Number.isFinite(v)) &&
        !(a.min > a.max) &&
        Number.isFinite(a.share) &&
        a.share > 0 &&
        a.share <= 1,
      'assertion. Specify metric, min or max, and share in (0, 1]'
    );
  }
  const base = join(root, '.gauntlet');
  return {
    game: resolve(root, p.game),
    pilot: resolve(root, p.pilot),
    config,
    initialMix: config,
    board: p.board,
    checks: p.checks,
    assertions: p.assertions,
    base,
    runs: join(base, 'runs'),
    dir: join(base, 'library'),
  };
}

export async function diagnose(project) {
  const bridge = await openGame({ ...project, summarizeOnly: true, fast: true });
  try {
    const m = bridge.info();
    const { pool, count, steps, ...rest } = project.config;
    const mix = { ...rest, pool: 0, count: 1, steps: Math.min(5, steps) };
    await bridge.control({ action: 'start', mix });
    await bridge.wait();
    const r = bridge.report();
    if (r.status !== 'complete') throw Error(r.problem || 'The game did not complete the probe.');
    const first = r.history[0].lanes[0],
      last = r.history.at(-1).lanes[0];
    const metrics = Object.keys(last.metrics);
    const alerts = r.history.flatMap((x) => x.lanes[0].alerts);
    const missing = project.assertions.filter((x) => !metrics.includes(x.metric)).map((x) => x.metric);
    const unsupported = m.personas.unsupported
      .filter((n) => project.config.weights[n - 1])
      .map((n) => rosterKeys[n - 1]);
    return {
      title: m.title,
      game: m.gameHash,
      pilot: m.policyHash,
      browser: r.manifest.browser,
      node: process.version,
      ticks: r.steps,
      profiles: pool || count,
      groupSize: count,
      groups: Math.ceil((pool || count) / count),
      metrics,
      alerts: alerts.length,
      missing,
      unsupported,
      changed: JSON.stringify(first.metrics) !== JSON.stringify(last.metrics),
      warnings: [
        ...(!metrics.length ? ['No numeric metrics were observed during the probe.'] : []),
        ...(missing.length
          ? ['Some assertion metrics were absent at probe end. Verify their full-run values.']
          : []),
        ...(unsupported.length ? ['Some selected goals have only partial pilot support.'] : []),
        ...(alerts.length ? ['The pilot emitted alerts. Run a full scan before release.'] : []),
      ],
    };
  } finally {
    await bridge.close();
  }
}
