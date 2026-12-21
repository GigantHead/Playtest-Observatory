import { mkdir, readFile, writeFile, readdir, unlink, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { playback, settings } from '../web/engine/session.mjs';
import { BUILDS } from '../web/engine/course.mjs';
import { PROFILES } from '../web/engine/pilots.mjs';
import { selectedCase, STUDY_LENGTH, STUDY_SECONDS } from '../web/engine/probes.mjs';
import { HZ } from '../web/engine/course.mjs';
import { summarize } from '../web/engine/analysis.mjs';
import { packet, checkReview } from '../web/engine/review.mjs';
import { protocol, classify } from '../web/engine/audiences.mjs';
import { predictBehavior } from '../web/engine/hypothesis.mjs';

const zip = promisify(gzip),
  unpack = promisify(gunzip);
const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);

export function validateRecording(run) {
  if (
    !uuid(run?.id) ||
    typeof run.created !== 'string' ||
    new Date(run.created).toISOString() !== run.created ||
    !['snapshot', 'stopped', 'complete'].includes(run.status)
  )
    throw Error('Invalid recording metadata.');
  const p = playback(run);
  p.verify(true);
  if (run.status === 'complete' && run.ticks < p.session.limit && !run.states.every((s) => s.finished))
    throw Error('Incomplete run.');
  return run;
}

export function feedback(v) {
  if (
    !v ||
    !uuid(v.participant) ||
    typeof v.audience !== 'string' ||
    !Object.hasOwn(PROFILES, v.audience) ||
    !Number.isInteger(v.seed) ||
    !Array.isArray(v.traits?.[v.audience]) ||
    typeof v.intended !== 'string' ||
    !Object.hasOwn(PROFILES, v.intended) ||
    (v.audience !== v.intended && v.prediction !== 'none') ||
    !['0', '1', '2'].includes(v.skill) ||
    !['AB', 'BA'].includes(v.order) ||
    !['A', 'B', 'both', 'neither', 'unsure', 'skip'].includes(v.choice) ||
    !['A', 'B', 'none'].includes(v.prediction) ||
    !Array.isArray(v.builds) ||
    v.builds.length !== 2 ||
    !v.builds.every((key) => typeof key === 'string' && Object.hasOwn(BUILDS, key) && !BUILDS[key].fault) ||
    !Array.isArray(v.outcomes) ||
    v.outcomes.length !== 2 ||
    !['control', 'challenge', 'discovery', 'clarity', 'recovery', 'other', 'unsure'].includes(v.reason)
  )
    throw Error('Invalid response.');
  const outcomes = v.outcomes.map((o) => {
    const out = {};
    for (const k of ['ticks', 'crashes', 'cleared', 'crystals', 'offers', 'firstCrystals', 'idleTicks']) {
      if (!Number.isSafeInteger(o[k]) || o[k] < 0 || o[k] > STUDY_SECONDS * HZ)
        throw Error('Invalid play data.');
      out[k] = o[k];
    }
    if (
      out.cleared > STUDY_LENGTH ||
      out.offers > STUDY_LENGTH ||
      out.offers < out.cleared ||
      out.firstCrystals > out.crystals ||
      out.crystals > out.offers ||
      out.idleTicks > out.ticks ||
      !out.ticks ||
      (out.ticks < STUDY_SECONDS * HZ && out.cleared !== STUDY_LENGTH)
    )
      throw Error('Invalid flight outcome.');
    if (
      ![null, 1, 2, 3, 4, 5, 6, 7].includes(o.enjoyment) ||
      ![null, 'low', 'fit', 'high'].includes(o.challenge)
    )
      throw Error('Invalid flight rating.');
    out.enjoyment = o.enjoyment;
    out.challenge = o.challenge;
    return out;
  });
  const target = v.target == null ? null : protocol(v.target);
  if (target) {
    if (
      v.audience !== 'custom' ||
      v.intended !== 'custom' ||
      v.selection != null ||
      v.prediction !== 'none'
    )
      throw Error('Invalid audience setup.');
    classify(target, v.traits.custom);
  }
  const { seed, traits } = settings({
    seed: v.seed,
    traits: target ? {} : v.traits,
    profiles: [v.audience],
  });
  if (target) traits.custom = v.traits.custom.slice();
  const forecast = target?.hypothesis
    ? predictBehavior(
        { target, seed, builds: v.builds, skill: v.skill },
        traits.custom,
        classify(target, traits.custom)
      )
    : null;
  if (!isDeepStrictEqual(forecast, v.forecast ?? null))
    throw Error('The pre-play forecast does not match these settings.');
  const selection = selectedCase(v.selection, seed, v.builds);
  if (
    selection &&
    (v.intended !== selection.plan.profile || (selection.plan.skill !== v.skill && v.prediction !== 'none'))
  )
    throw Error('Response differs from planned comparison.');
  return {
    schema: 'playtest-observatory/response-v1',
    created: new Date().toISOString(),
    participant: v.participant,
    audience: v.audience,
    intended: v.intended,
    skill: v.skill,
    order: v.order,
    builds: v.builds,
    selection,
    choice: v.choice,
    prediction: v.prediction,
    ...(target ? { target } : {}),
    ...(forecast ? { forecast } : {}),
    reason: v.reason,
    seed,
    traits,
    outcomes,
  };
}

export class Library {
  constructor(root) {
    this.root = root;
  }
  path(kind, id, suffix = '.json') {
    if (!uuid(id) || !['play', 'rating', 'review'].includes(kind)) throw Error('Invalid record ID.');
    return join(this.root, kind + '-' + id + suffix);
  }
  async init() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    return this;
  }
  async list(kind) {
    const results = [];
    for (const f of await readdir(this.root)) {
      if (!f.startsWith(kind + '-') || !f.endsWith('.json')) continue;
      const id = f.slice(kind.length + 1, -5);
      if (!uuid(id)) continue;
      try {
        const record = JSON.parse(await readFile(this.path(kind, id), 'utf8'));
        results.push({ ...record, file: id });
      } catch {
        /* A partially written file will be picked up on refresh. */
      }
    }
    return results.sort((a, b) => b.created.localeCompare(a.created));
  }
  async put(kind, data) {
    const id = randomUUID();
    const options = { flag: 'wx', mode: 0o600 };
    let meta;
    if (kind === 'play') {
      const r = validateRecording(data);
      const packed = await zip(JSON.stringify(r), { level: 5 });
      meta = {
        id: r.id,
        created: r.created,
        config: settings(r.config),
        status: r.status,
        ticks: r.ticks,
        summary: summarize(r.results),
        bytes: packed.byteLength,
      };
      await writeFile(this.path(kind, id, '.gz'), packed, options);
    } else if (kind === 'review') {
      const r = await this.get(data.file);
      const source = ['local', 'pasted', 'grok', 'openai', 'ollama'].includes(data.source)
        ? data.source
        : 'pasted';
      meta = {
        created: new Date().toISOString(),
        recording: data.file,
        source,
        review: checkReview(data.review, packet(r)),
      };
    } else if (kind === 'rating') meta = feedback(data);
    else throw Error('Invalid record kind.');
    await writeFile(this.path(kind, id), JSON.stringify(meta), options);
    return { ...meta, file: id };
  }
  async get(id) {
    const body = await readFile(this.path('play', id, '.gz'));
    const raw = await unpack(body, { maxOutputLength: 24 * 1024 * 1024 });
    return JSON.parse(raw);
  }
  async remove(kind, id) {
    const file = this.path(kind, id);
    await stat(file);
    if (kind === 'play') {
      await unlink(this.path(kind, id, '.gz'));
      for (const r of await this.list('review')) {
        if (r.recording === id) await unlink(this.path('review', r.file));
      }
    }
    await unlink(file);
  }
}
