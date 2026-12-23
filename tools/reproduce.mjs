import { parseArgs } from 'node:util';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { archivedGame, openGame } from '../lib/bridge.mjs';

export async function reproduce(v) {
  if (!v.archive || !v.pilot || !v.game)
    throw Error('Pass --archive directory --game build.html --pilot profile.mjs');
  const original = await archivedGame(v.archive);
  const replay = original.report();
  const runs = resolve(v.runs ?? join(homedir(), '.playtest-observatory', 'game-runs'));
  const { count, seed } = replay.manifest;
  const second = await openGame({ ...v, count, seed, runs, replay, fast: true });
  let test;
  try {
    await second.control({ action: 'start' });
    await second.wait();
    test = second.report();
    if (test.status !== 'complete') throw Error(test.problem || 'Could not complete playback.');
    // Compare both persisted frames. The live tail can retain JS-only values
    // such as signed zero that have no distinct representation in a JSON archive.
    const written = await archivedGame(join(runs, test.manifest.id));
    const summary = {
      source: replay.manifest.id,
      reproduction: test.manifest.id,
      build: test.manifest.gameHash,
      pilot: test.manifest.policyHash,
      browser: test.manifest.browser,
      frames: replay.steps + 1,
      count,
      checked: 0,
      equal: 0,
      divergent: 0,
      held: 0,
      first: null,
    };
    for (let k = 0; k <= Math.min(test.steps, replay.steps); k++) {
      const [a, b] = await Promise.all([original.view(k), written.view(k)]);
      for (let id = 0; id < count; id++) {
        const x = a.frame.lanes[id],
          y = b.frame.lanes[id];
        if (x.step === y.step && x.step < k) {
          summary.held++;
          continue;
        }
        summary.checked++;
        const fields = [
          'step',
          'seed',
          'ms',
          'plan',
          'mind',
          'state',
          'events',
          'terminal',
          'status',
          'totals',
          'metrics',
          'alerts',
        ];
        const differences = fields.filter((field) => !isDeepStrictEqual(x[field], y[field]));
        if (!differences.length) summary.equal++;
        else {
          summary.divergent++;
          summary.first ??= { step: k, id, fields: differences };
        }
      }
    }
    summary.match =
      test.steps === replay.steps &&
      summary.divergent === 0 &&
      summary.checked + summary.held === summary.frames * summary.count;
    await writeFile(
      join(runs, summary.reproduction, 'reproduction.json'),
      JSON.stringify(summary, null, 2) + '\n',
      { flag: 'wx', mode: 0o600 }
    );
    return summary;
  } finally {
    await second.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: {
      game: { type: 'string' },
      pilot: { type: 'string' },
      archive: { type: 'string' },
      runs: { type: 'string' },
    },
  });
  const report = await reproduce(values);
  console.log(JSON.stringify(report, null, 2));
  if (!report.match) process.exitCode = 1;
}
