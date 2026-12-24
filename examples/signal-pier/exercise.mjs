// Run explicitly with Node. Each exercise gets two new projects and its own private output folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, resolve, dirname } from 'node:path';
import { readFile, mkdir, mkdtemp, writeFile, lstat, realpath } from 'node:fs/promises';
import { assemble } from './report.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const text = (file) => readFile(file, 'utf8');
const json = async (file) => JSON.parse(await text(file));

async function installation() {
  // In a checkout, use its CLI. In the separate exercise, use the installed package.
  let root;
  try {
    root = dirname(dirname(createRequire(import.meta.url).resolve('the-gauntlet/project')));
  } catch {
    root = resolve(here, '../..');
  }
  let pkg;
  try {
    pkg = await json(join(root, 'package.json'));
  } catch {}
  if (pkg?.name !== 'the-gauntlet')
    throw Error('Install The Gauntlet first. See README.md in the exercise.');
  return { cli: join(root, 'bin/gauntlet.mjs'), version: pkg.version };
}

const { cli, version } = await installation();
const base = join(here, '.gauntlet');
await mkdir(base, { recursive: true });
assert(
  (await lstat(base)).isDirectory() && (await realpath(base)) === join(await realpath(here), '.gauntlet'),
  'Use a local .gauntlet folder'
);
const out = await mkdtemp(join(base, 'pier-'));
const source = await text(join(here, 'pier.html'));
const rule = 'if (s.charge >= limit)';
assert.equal(source.split(rule).length, 2, 'The exercise expects the original Signal Pier win rule.');
const before = source.replace(rule, 'if (s.charge > limit)');
assert.equal(before.length, source.length - 1);
console.log('The Gauntlet ' + version + ' · Signal Pier');
console.log('Isolated projects in ' + out);
async function run(name, game, code) {
  const path = join(out, name);
  const target = join(path, 'checks');
  const save = (file, s) => writeFile(join(path, file), s, { flag: 'wx' });
  await mkdir(path);
  for (const file of ['pilot.mjs', 'audience.json', 'gauntlet.json'])
    await save(file, await text(join(here, file)));
  await save('pier.html', game);
  const res = spawnSync(process.execPath, [cli, 'scan', path, '--out', target, '--record'], {
    stdio: 'inherit',
    windowsHide: true,
    shell: false,
  });
  if (res.error) throw res.error;
  assert.equal(res.status, code, 'Unexpected ' + name + ' scan result. Check the CLI output above.');
  const report = await json(join(target, 'summary.json'));
  assert.equal(report.record, true);
  assert.equal(report.ok, code === 0);
  assert.deepEqual(
    report.controllers.map((c) => c.id),
    ['native', 'scout']
  );
  assert.equal(report.profiles, 16);
  assert((await text(join(target, 'junit.xml'))).includes('failures="' + (code === 0 ? '0' : '4') + '"'));
  assert.equal((await text(join(target, 'players.csv'))).trim().split(/\r?\n/).length, 33);
  return { path, report };
}
console.log('\n1 / 2 · Expected gameplay failure (exit 2). Exact six should be blocked.');
const broken = await run('broken', before, 2);
console.log('\n2 / 2 · Expected pass (exit 0). Six and seven should work.');
const fixed = await run('fixed', source, 0);
assert.equal(await text(join(here, 'pier.html')), source);
const report = await assemble(broken, fixed);
const file = join(out, 'Signal Pier.html');
await writeFile(file, report, { flag: 'wx' });
console.log('\nExercise passed. Open the offline report in your browser.\n' + file);
