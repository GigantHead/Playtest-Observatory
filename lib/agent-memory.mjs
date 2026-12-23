import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, unlink, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { check } from '../web/engine/population.mjs';
import { checkVisit } from '../web/engine/strategy.mjs';

export const digest = (data) => createHash('sha256').update(data).digest('hex');
const identity = (obj) => digest(JSON.stringify(obj));
const safeKey = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const fields = ['card', 'identity', 'key', 'cell', 'tier', 'skill', 'initial', 'number'];
const playerKey = (p) => identity(fields.map((k) => p[k]));
const schema = 'the-gauntlet/visits/1';
const maxRows = 10000;

// A bank holds separate records for individual generated players on a single
// build, pilot and model. A different board does not change player identity.
export function bankFor(base, meta, policy) {
  const { gameHash, policyHash, personas } = meta;
  const namespace = identity([
    schema,
    gameHash,
    policyHash,
    personas.modelHash,
    policy.fingerprint,
    policy.bank,
  ]);
  const folder = join(base, 'agent-memory'),
    file = join(folder, namespace + '.json');
  const keys = personas.lanes.map(playerKey),
    count = personas.techniques?.length || 0;
  check(new Set(keys).size === keys.length, 'duplicate player');
  async function load() {
    let txt;
    try {
      check((await stat(file)).size < 160 * 1024 * 1024, 'memory size');
      txt = await readFile(file, 'utf8');
    } catch (e) {
      if (e.code === 'ENOENT') return { schema, namespace, revision: null, people: {} };
      throw e;
    }
    const r = JSON.parse(txt);
    check(
      r?.schema === schema &&
        r.namespace === namespace &&
        typeof r.revision === 'string' &&
        /^[a-f0-9-]{36}$/.test(r.revision) &&
        r.people &&
        typeof r.people === 'object' &&
        !Array.isArray(r.people) &&
        Object.keys(r.people).length <= maxRows &&
        Object.keys(r.people).every(safeKey),
      'memory file'
    );
    return r;
  }
  function extract(r) {
    return keys.map((k) => (Object.hasOwn(r.people, k) ? checkVisit(r.people[k], count) : null));
  }
  async function read() {
    const r = await load();
    return { entries: extract(r), revision: r.revision };
  }
  // Optimistic, per-lineup conflict detection. A stopped or replayed run
  // never reaches here. Cooperating writers cannot replace a newer visit.
  async function change(previous, next) {
    check(Array.isArray(previous) && previous.length === keys.length, 'memory snapshot');
    check(!next || (Array.isArray(next) && next.length === keys.length), 'visit count');
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const lock = file + '.lock',
      id = randomUUID(),
      tmp = file + '.' + id + '.tmp';
    try {
      await writeFile(lock, id, { flag: 'wx', mode: 0o600 });
    } catch (e) {
      if (e.code === 'EEXIST') throw Error('This memory bank is busy. Leave the current visit unchanged.');
      throw e;
    }
    try {
      const r = await load();
      const before = extract(r);
      check(
        identity(before) === identity(previous),
        'memory conflict. Another session updated these players'
      );
      keys.forEach((k, i) => {
        if (!next) delete r.people[k];
        else {
          const entry = checkVisit(next[i], count);
          check(entry.visits === (before[i]?.visits || 0) + 1, 'visit sequence');
          r.people[k] = entry;
        }
      });
      check(Object.keys(r.people).length <= maxRows, 'bank size. Choose another memory bank');
      r.revision = id;
      if (Object.keys(r.people).length === 0) {
        await unlink(file).catch((e) => {
          if (e.code !== 'ENOENT') throw e;
        });
      } else {
        await writeFile(tmp, JSON.stringify(r), { flag: 'wx', mode: 0o600 });
        await rename(tmp, file);
      }
      return r.revision;
    } finally {
      await unlink(tmp).catch(() => {});
      await unlink(lock);
    }
  }
  return { read, change, namespace };
}
