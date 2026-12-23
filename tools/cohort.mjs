import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { openGame } from '../lib/bridge.mjs';
import { fromPlan, validateMix, check } from '../web/engine/population.mjs';
import { summarizeGroup, summarizePool } from '../web/engine/cohort.mjs';

const save = (file, data) =>
  writeFile(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
export async function runCohort(
  { game, pilot, runs, mix, matched = false, audience, expected, signal },
  progress = () => {},
  monitor = () => {}
) {
  check(game && pilot && (mix || audience), 'arguments. Provide --game HTML --pilot MODULE --mix JSON');
  if (!audience) check((await stat(mix)).size <= 12 * 1024 * 1024, 'mix size');
  const input = audience
    ? { schema: 'the-gauntlet/audience/1', config: audience }
    : JSON.parse(await readFile(mix, 'utf8'));
  const bridge = await openGame({ game, pilot, summarizeOnly: true, fast: true });
  const { personas, gameHash, policyHash, revision, stepMs, title } = bridge.info();
  if (expected)
    check(
      expected.gameHash === gameHash &&
        expected.policyHash === policyHash &&
        expected.personas.modelHash === personas.modelHash,
      'study files. Restart the server after updating files'
    );
  const base =
    input?.schema === 'the-gauntlet/audience/1'
      ? validateMix(input.config)
      : fromPlan(input, personas.config);
  const config = { ...base, offset: 0 };
  const folder = join(
    resolve(runs ?? join(homedir(), '.playtest-observatory', 'game-runs', 'cohorts')),
    randomUUID()
  );
  const total = config.pool || config.count;
  const plan = {
    schema: 'the-gauntlet/cohort/1',
    source: 'simulation',
    title,
    gameHash,
    policyHash,
    revision,
    stepMs,
    modelHash: personas.modelHash,
    model: personas.model,
    scope: personas.scope,
    matched,
    config,
    profiles: total,
    created: new Date().toISOString(),
  };
  const groups = [];
  const cancel = () => bridge.control({ action: 'stop' }).catch(() => {});
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await save(join(folder, 'plan.json'), plan);
    progress({ folder, total });
    for (let offset = 0; offset < total; offset += config.count) {
      const reports = [];
      for (const adapt of matched ? [true, false] : [config.adapt]) {
        signal?.throwIfAborted();
        await bridge.control({ action: 'start', mix: { ...config, offset, adapt } });
        monitor(() => {
          const r = bridge.report();
          return { adapt, offset, steps: r.steps, limit: config.steps, status: r.status };
        });
        await bridge.wait();
        signal?.throwIfAborted();
        const report = bridge.report();
        if (report.status !== 'complete') throw Error(report.problem || 'Incomplete group.');
        // openGame reuses its history array for the next group.
        reports.push({ ...report, history: report.history.slice() });
      }
      signal?.throwIfAborted();
      const summary = summarizeGroup(...reports);
      const file = 'group-' + String(groups.length + 1).padStart(5, '0') + '.json';
      await save(join(folder, file), summary);
      groups.push(summary);
      progress({ folder, file, done: Math.min(offset + config.count, total), total });
    }
    signal?.throwIfAborted();
    const result = {
      ...plan,
      completed: new Date().toISOString(),
      ...summarizePool(groups, config, matched),
    };
    await save(join(folder, 'summary.json'), result);
    return { folder, result };
  } finally {
    signal?.removeEventListener('abort', cancel);
    monitor(null);
    await bridge.close();
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values: v } = parseArgs({
    options: {
      game: { type: 'string' },
      pilot: { type: 'string' },
      runs: { type: 'string' },
      mix: { type: 'string' },
      matched: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    console.log(
      'node tools/cohort.mjs --game game.html --pilot pilot.mjs --mix gauntlet-audience.json [--matched] [--runs directory]\nRuns the entire pool from group one. One file per group, no screenshots. Use only trusted local game and pilot files.'
    );
  else {
    const { folder, result } = await runCohort(v, ({ folder, file, done, total }) =>
      console.log(file ? file + ' · ' + done + ' / ' + total : folder)
    );
    for (const key of ['adaptive', 'fixed'])
      if (result[key])
        console.log(
          key,
          result[key].restarted,
          'restarts /',
          result[key].eligible,
          'resolved first choices'
        );
    if (result.matched) console.log('Matched choices', result.matched);
    console.log(join(folder, 'summary.json'));
  }
}
