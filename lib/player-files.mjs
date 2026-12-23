import { readdir, writeFile, mkdir, lstat } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { loadJson, compact, createFolder, single } from './project.mjs';
import { checkIn } from '../web/live/check-in.mjs';
import { invitation, verifyForecast, coverage, freezeStudy } from '../web/engine/forecast.mjs';
import { evaluate, tableRows } from '../web/engine/validation.mjs';
import { suitable, valid } from '../web/engine/participant.mjs';
import { csv } from '../web/engine/csv.mjs';

export async function exportFiles(folder, contents) {
  await mkdir(dirname(folder), { recursive: true, mode: 0o700 });
  await createFolder(folder);
  for (const [name, body] of Object.entries(contents)) {
    valid(/^[a-zA-Z0-9][A-Za-z0-9_.-]*$/.test(name), 'output filename');
    await writeFile(join(folder, name), body, single);
  }
}
export async function forecastBundle(f, out) {
  await verifyForecast(f);
  const invite = invitation(f);
  await exportFiles(resolve(out), {
    'forecast.json': compact(f),
    'invite.json': compact(invite),
    'check-in.html': checkIn(invite),
    'coverage.csv': csv(tableRows(await evaluate(f, []))),
    'README.txt':
      [
        'The Gauntlet | First free retry',
        'Keep this folder private. Record the study plan and save the forecast before considering any player answers.',
        'Only check-in.html is for volunteers. Confirm consent and explain retention, withdrawal and who will see the files.',
        'Use invite.json with the game SDK if participants separately consent to event recording.',
        'A copy of forecast.json is needed to score answers. Use exactly this build and one study per volunteer.',
        'Do not combine self-reports with in-game behavior. A scheduled bot visit does not measure voluntary return.',
        'Read docs/validation.md in the release before inviting anyone.',
        'Study ' + f.study,
        'Fingerprint ' + f.lock,
      ].join('\n') + '\n',
  });
  return {
    study: f.study,
    lock: f.lock,
    ready: coverage(f).ready.map((g) => g.profile),
    profiles: f.profiles,
    folder: resolve(out),
  };
}
export async function freeze(project, id, output) {
  valid(suitable(id), 'study ID');
  const { openGame } = await import('./bridge.mjs');
  const { readStudy } = await import('./agent-studies.mjs');
  const game = await openGame(project);
  try {
    const f = await freezeStudy(await readStudy(project.runs, id, game.info()));
    return await forecastBundle(f, output || join(project.base, 'forecasts', id));
  } finally {
    await game.close();
  }
}
async function responses(paths) {
  const inputs = [];
  let bytes = 0;
  for (const path of paths) {
    const stats = await lstat(path);
    const names = stats.isDirectory()
      ? (await readdir(path))
          .filter((n) => n.toLowerCase().endsWith('.json'))
          .sort()
          .map((n) => join(path, n))
      : [path];
    valid(
      names.length && inputs.length + names.length <= 50000,
      'response count. Use a folder of JSON responses or a saved collection'
    );
    for (const file of names) {
      bytes += (await lstat(file)).size;
      valid(bytes <= 32 * 1024 ** 2, 'input size. Use batches under 32 MB');
      inputs.push(await loadJson(file, 32 * 1024 ** 2));
    }
  }
  return inputs;
}
export async function scoreFiles({ forecast, inputs, output, source, profile }) {
  valid(forecast && inputs?.length, 'input. Supply --forecast file.json and --responses folder-or-file');
  const f = await verifyForecast(await loadJson(forecast));
  const records = await responses(inputs);
  const result = await evaluate(f, records, { source, profile });
  const folder = resolve(output || join(dirname(forecast), 'report-' + randomUUID()));
  await exportFiles(folder, { 'report.json': compact(result), 'profiles.csv': csv(tableRows(result)) });
  return { folder, result };
}
