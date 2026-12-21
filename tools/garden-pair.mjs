// Open a central crossing in the demo garden. Preserve the input code, flower positions and scoring.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function crossing(dest) {
  const original = await readFile(new URL('../examples/garden.html', import.meta.url), 'utf8');
  const before = "'..#...#...#....'",
    after = "'...............'";
  if (original.split(before).length !== 2)
    throw Error('The demonstration layout changed. Check the comparison.');
  const changed = original.replace(before, after);
  await mkdir(dirname(dest), { recursive: true });
  try {
    await writeFile(dest, changed, { flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST' || (await readFile(dest, 'utf8')) !== changed) throw e;
  }
  return dest;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await crossing('artifacts/examples/garden-crossing.html');
  console.log('Ready to compare the original garden and an open crossing.');
}
