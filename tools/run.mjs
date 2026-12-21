import { parseArgs } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { Session, playback, settings, DEFAULT } from '../web/engine/session.mjs';
import { summarize, trial } from '../web/engine/analysis.mjs';
import { runCSV, eventsCSV, runReport, trialCSV } from '../web/engine/outputs.mjs';
import { rescue } from '../web/engine/rescue.mjs';
import { profileAudit } from '../web/engine/profiles.mjs';

const usage = `node tools/run.mjs [--config settings.json | --replay run.json]
  [--seed 127] [--build standard] [--controller search] [--job choice]
  [--profiles mastery,explore,strategy] [--count 9] [--seconds 75]
  [--compare rush --blocks 32] [--collision E1007]
  [--out artifacts/runs] [--fail-on-finding]
The output directory receives a fresh subdirectory for each command.
Exit status 2 indicates a measured rule violation when --fail-on-finding is set.`;

async function main() {
  const textKeys = [
    'config',
    'replay',
    'seed',
    'build',
    'controller',
    'job',
    'profiles',
    'count',
    'seconds',
    'compare',
    'blocks',
    'collision',
    'out',
  ];
  const { values: v } = parseArgs({
    options: {
      ...Object.fromEntries(textKeys.map((k) => [k, { type: 'string' }])),
      help: { type: 'boolean' },
      'fail-on-finding': { type: 'boolean' },
    },
  });
  if (v.help) {
    console.log(usage);
    return;
  }
  if (v.replay && textKeys.some((k) => !['replay', 'collision', 'out'].includes(k) && v[k] !== undefined))
    throw Error('Use only --collision, --out or --fail-on-finding with an existing recording.');
  if (v.blocks && !v.compare) throw Error('Use --blocks with --compare.');
  const load = async (name) => JSON.parse((await readFile(name, 'utf8')).replace(/^\uFEFF/, ''));
  let run;
  if (v.replay) run = await load(v.replay);
  else {
    const cfg = v.config ? await load(v.config) : {};
    if (
      !cfg ||
      typeof cfg !== 'object' ||
      Array.isArray(cfg) ||
      Object.keys(cfg).some((k) => !Object.hasOwn(DEFAULT, k))
    )
      throw Error('Expected a settings object with known configuration keys.');
    for (const key of ['seed', 'count', 'seconds']) if (v[key] != null) cfg[key] = Number(v[key]);
    for (const key of ['controller', 'job', 'build']) if (v[key] != null) cfg[key] = v[key];
    if (v.profiles) cfg.profiles = v.profiles.split(',');
    run = new Session(settings(cfg)).advance(Infinity).snapshot();
  }
  playback(run).verify(true);
  const alt = v.compare ? trial(run.config, v.compare, Number(v.blocks ?? 32)) : null;
  const branch = v.collision ? rescue(run, v.collision).summary : null;
  const dir = resolve(v.out ?? 'artifacts/runs');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const dest = join(dir, crypto.randomUUID());
  await mkdir(dest, { mode: 0o700 });
  const save = (file, value) =>
    writeFile(join(dest, file), typeof value === 'string' ? value : JSON.stringify(value) + '\n', {
      flag: 'wx',
      mode: 0o600,
    });
  await save('run.json', run);
  await save('settings.json', run.config);
  await save('pilots.csv', runCSV(run));
  await save('events.csv', eventsCSV(run));
  await save('report.md', runReport(run));
  const checks = run.config.profiles.slice(1);
  await save(
    'profiles.json',
    (checks.length ? checks : [undefined]).map((key) => profileAudit(run, key))
  );
  if (alt) {
    await save('comparison.json', alt);
    await save('pairs.csv', trialCSV(alt));
  }
  if (branch) await save('branch.json', branch);
  const stats = summarize(run.results);
  const flags =
    alt?.pairRecords.reduce(
      (sum, b) => sum + [...b.left, ...b.right].reduce((n, row) => n + row.findings.length, 0),
      0
    ) ?? 0;
  console.log(
    JSON.stringify(
      {
        id: run.id,
        status: run.status,
        verified: true,
        dir: dest,
        events: run.events.length,
        finished: stats.finished,
        flights: stats.n,
        alerts: stats.findings,
        pairedAlerts: flags,
        pairedFlights: alt ? alt.config.count * alt.repetitions * 2 : 0,
        branch: branch?.rescueTicks,
      },
      null,
      2
    )
  );
  if (v['fail-on-finding'] && (stats.findings || flags)) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
