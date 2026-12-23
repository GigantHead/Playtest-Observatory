import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { rosterKeys } from '../web/engine/population.mjs';
import { MODEL } from '../web/engine/motivation.mjs';
const source = new URL('../research/personas/', import.meta.url);
// Parse only the checked-in data. Never evaluate a user-supplied plan as code.
const file = await readFile(new URL('cards.js', source), 'utf8');
const pinned = await Promise.all(
  ['population', 'motivation'].map((k) => readFile(new URL('../web/engine/' + k + '.mjs', import.meta.url)))
);
export const version = {
  model: MODEL,
  modelHash: createHash('sha256').update(file).update(pinned[0]).update(pinned[1]).digest('hex'),
};
export const cards = JSON.parse(file.replace(/^window\.CARDS\s*=\s*/, '').replace(/;\s*$/, '')).map(
  ({ id, name, title, slug, area, kind, alt, loves, dislikes, likes, bio, ways, knob, ask, voice }, i) => {
    if (id !== i + 1 || slug !== rosterKeys[i]) throw Error('Invalid linked persona.');
    return {
      id,
      name,
      title,
      slug,
      area,
      kind,
      alt,
      loves,
      dislikes,
      likes,
      bio,
      ways,
      knob,
      ask,
      voice,
      art: '/portraits/' + String(id).padStart(2, '0') + '-' + slug + '.webp',
    };
  }
);
if (cards.length !== 24) throw Error('Missing player cards.');
const files = new Map(cards.map((c) => [c.art, new URL('art/' + c.art.split('/').pop(), source)]));
for (const name of ['inter-latin-400-normal.woff2', 'space-grotesk-latin-700-normal.woff2'])
  files.set('/fonts/' + name, new URL('fonts/' + name, source));
export function cardAsset(path) {
  return files.get(path);
}
