import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readProject, createProject } from '../lib/project.mjs';
import { assertions, junit, scanRows } from '../lib/scan.mjs';
import { csv } from '../web/engine/csv.mjs';
import { forecastBundle, scoreFiles } from '../lib/player-files.mjs';
import { workedExample } from '../web/live/worked-example.mjs';
import { collection } from '../web/engine/participant.mjs';
import { invitation } from '../web/engine/forecast.mjs';

async function temp(t) {
  const home = await mkdtemp(join(tmpdir(), 'gauntlet-project-'));
  t.after(() => rm(home, { force: true, recursive: true, maxRetries: 3 }));
  return home;
}
test('project creation never writes through an existing folder and uses relative files', async (t) => {
  const root = join(await temp(t), 'sample');
  await createProject(root);
  const p = await readProject(root);
  assert.equal(p.pilot, join(root, 'routes.mjs'));
  assert.equal(p.config.pool, 16);
  assert.equal(p.config.count, 8);
  assert.equal(p.config.weights.filter(Boolean).length, 4);
  await writeFile(p.pilot, '// user changes');
  await assert.rejects(createProject(root), /already exists/);
  assert.equal(await readFile(p.pilot, 'utf8'), '// user changes');
  const path = join(root, 'gauntlet.json');
  const current = JSON.parse(await readFile(path, 'utf8'));
  for (const bad of [
    { extra: 0 },
    { checks: 10 },
    { board: p.config.seed },
    { pilot: '' },
    { game: 'a\0html' },
    { assertions: [{ min: 3, metric: 'score', share: 0 }] },
    { assertions: [{ metric: 'score', min: 1, max: 0, share: 0.8 }] },
    { assertions: [{ metric: 'score', share: 0.8 }] },
  ]) {
    await writeFile(path, JSON.stringify({ ...current, ...bad }));
    await assert.rejects(readProject(root), /Invalid /);
  }
});
test('metric checks never ignore missing results and require the specified player share', () => {
  const rows = [
    { number: 1, metrics: { points: 5, other: 0 } },
    { number: 2, metrics: { points: 2 } },
  ];
  const rules = [
    { metric: 'points', min: 3, share: 0.5 },
    { metric: 'points', max: 4, share: 0.51 },
    { metric: 'other', max: 1, share: 0.5 },
  ];
  const [pass, fail, missing] = assertions(rows, rules);
  assert(pass.ok);
  assert.deepEqual(pass.failed, [2]);
  assert.equal(fail.ok, false);
  assert.equal(missing.ok, false);
  assert.equal(missing.missing, 1);
  const result = { controllers: [{ label: '=value<>&"', alerts: 2, rows, checks: [pass, fail, missing] }] };
  const xml = junit(result);
  assert.match(xml, /failures="3"/);
  assert.match(xml, /&lt;&gt;&amp;&quot;/);
  assert.match(csv(scanRows(result)), /"'=value/);
});
test('exported files can be scored offline without a pilot. No codes or additional fields in aggregates', async (t) => {
  const root = await temp(t);
  const { f, players } = await workedExample();
  const pack = join(root, 'kit');
  await forecastBundle(f, pack);
  await assert.rejects(forecastBundle(f, pack), /already exists/);
  const forecast = join(pack, 'forecast.json');
  const file = join(root, 'collection.json');
  await writeFile(file, JSON.stringify(collection(invitation(f), players)));
  const packet = await scoreFiles({ forecast, inputs: [file], source: 'game-events' });
  const content = await readFile(join(packet.folder, 'report.json'), 'utf8');
  const table = await readFile(join(packet.folder, 'profiles.csv'), 'utf8');
  for (const row of players) assert(!(content + table).includes(row.token));
  assert.equal(JSON.parse(content).sources['game-events'], 100);
  await writeFile(file, JSON.stringify({ ...players[0], comment: 'ignored?' }));
  const output = join(root, 'must not exist');
  await assert.rejects(scoreFiles({ forecast, inputs: [file], output }), /fields/);
  await assert.rejects(access(output));
});
test('CLI handles unknown flags and bad projects without fetching or accepting remote options', async (t) => {
  const root = await temp(t);
  for (const args of [
    ['scan', '--online'],
    ['freeze', '--record'],
    ['score'],
    ['init'],
    ['doctor', root],
    ['init', root],
    ['scan', '--out', 'a', '--out', 'b'],
    ['xyz'],
    ['__proto__'],
  ]) {
    await assert.rejects(
      promisify(execFile)(process.execPath, ['bin/gauntlet.mjs', ...args, '--json'], { windowsHide: true }),
      (e) => {
        assert.equal(e.code, 1);
        assert(JSON.parse(e.stdout).error);
        return true;
      }
    );
  }
});
