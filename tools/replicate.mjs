// Rebuild the simulation evidence into the ignored artifacts directory and compare results.
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
for (const [cmd, file] of [
  ['benchmark', 'benchmark'],
  ['check-transfer', 'transfer'],
  ['evaluate-mixed', 'mixed-results'],
  ['check-rescue', 'rescue'],
  ['check-profiles', 'profiles'],
  ['check-goals', 'goals'],
  ['check-joint', 'joint'],
]) {
  const child = spawnSync(process.execPath, ['tools/' + cmd + '.mjs'], { stdio: 'inherit' });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, cmd + ' failed');
  const expected = await readFile('research/study/' + file + '.json', 'utf8');
  const actual = await readFile('artifacts/' + file + '.json', 'utf8');
  assert.deepEqual(JSON.parse(actual), JSON.parse(expected), 'Output changed for ' + cmd);
  console.log('Confirmed', file);
}
