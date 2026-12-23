import { readFile } from 'node:fs/promises';
import { check, mixSeed } from '../web/engine/population.mjs';
import {
  newLife,
  recall,
  checkVisit,
  remember,
  experience,
  plannerPacket,
  checkpoint,
  applyStrategy,
  decision,
} from '../web/engine/strategy.mjs';
import { bankFor, digest } from './agent-memory.mjs';

export const method = 'the-gauntlet/planner/1';
const revision = digest(
  (
    await Promise.all(
      [
        '../web/engine/strategy.mjs',
        './agent-runtime.mjs',
        './agent-transport.mjs',
        './agent-catalog.mjs',
        './agent-memory.mjs',
      ].map((f) => readFile(new URL(f, import.meta.url), 'utf8'))
    )
  )
    .map((s) => s.replaceAll('\r\n', '\n'))
    .join('\n')
);
const workKey = (d, checks) => digest(JSON.stringify([method, d.fingerprint, checks]));
const isNative = (spec) => spec.id === 'native';
const bankLabel = (s) => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$/.test(s);
export function planSettings(raw, catalog, meta, preview = false) {
  if (raw == null) return null;
  const config = meta.personas.config;
  check(config.adapt === true, 'learning mode. Choose adaptive for assisted or returning players');
  const { id, model = '', checks = 4, memory = 'off', bank = 'Default', board = null } = raw;
  const p = catalog.list().find((p) => p.id === id);
  check(
    p &&
      Number.isSafeInteger(checks) &&
      checks >= 1 &&
      checks <= 8 &&
      bankLabel(bank) &&
      ['off', 'read', 'save'].includes(memory) &&
      typeof model === 'string' &&
      (board === null || (Number.isInteger(board) && board >= 0 && board <= 2147483647)),
    'agent settings'
  );
  const settings = { id, model: model || p.model, checks: isNative(p) ? 0 : checks, memory, bank, board };
  if (p.remote && !preview) {
    const c = raw.confirm;
    check(
      c &&
        c.host === p.host &&
        c.model === settings.model &&
        c.max === checks * meta.count &&
        c.provider === id,
      'remote approval. Review model, recipient and maximum requests for this run'
    );
  }
  return isNative(p) && memory === 'off' && board === null ? null : settings;
}

export async function memoryAction(catalog, base, meta, body) {
  const plan = planSettings(body.plan, catalog, meta, true);
  check(plan && plan.memory !== 'off', 'memory mode');
  const { details } = await catalog.prepare(plan.id, plan.model, { preview: true });
  const bank = bankFor(base, meta, { ...plan, fingerprint: workKey(details, plan.checks) });
  const { entries, revision: token } = await bank.read();
  const signature = digest(JSON.stringify([bank.namespace, token, entries, meta.personas.lanes]));
  if (body.action === 'forget') {
    check(signature === body.signature, 'memory selection. Inspect these players again before clearing');
    await bank.change(entries, null);
    return { cleared: entries.filter(Boolean).length };
  }
  return {
    signature,
    entries: entries.map(
      (r) =>
        r && {
          visits: r.visits,
          skill: r.skill,
          favorite: r.favorite,
          first: r.first,
          known: r.seen.length,
          trials: r.trials,
          values: r.values,
        }
    ),
  };
}
export function boardFor(manifest, p) {
  const board = manifest.strategy?.board;
  if (board == null) return manifest.seed + (p.seedOffset ?? 0);
  return manifest.personas.config.maps === 'shared'
    ? board
    : (mixSeed(board, p.number - 1 + 50000) % 2147483646) + 1;
}
export async function makeRuntime({ plan, catalog, base, meta, replay, signal }) {
  const saved = replay?.manifest.strategy;
  if (!plan && !saved) return null;
  const { personas } = meta,
    methods = personas.techniques;
  let spec, bank, choose;
  if (saved) {
    check(
      saved.schema === method &&
        saved.revision === revision &&
        Array.isArray(saved.prior) &&
        saved.prior.length === meta.count,
      'replay planner version'
    );
    spec = structuredClone(saved);
    spec.prior = spec.prior.map((r) => (r === null ? null : checkVisit(r, methods?.length || 0)));
  } else {
    const p = await catalog.prepare(plan.id, plan.model, { signal });
    choose = p.choose;
    const fingerprint = workKey(p.details, plan.checks);
    const profile = { ...plan, ...p.details, fingerprint };
    if (plan.memory !== 'off') bank = bankFor(base, meta, profile);
    const prior = bank ? (await bank.read()).entries : personas.lanes.map(() => null);
    spec = { schema: method, revision, ...profile, prior };
  }
  const lives = spec.prior.map(newLife);
  let chain = Promise.resolve(),
    offline = false;
  const progress = {
    requested: 0,
    accepted: 0,
    failed: 0,
    skipped: 0,
    busy: null,
    elapsed: 0,
    memory: saved ? 'replay' : spec.memory === 'save' ? 'pending' : spec.memory,
  };
  const failures = ['format', 'unavailable', 'http', 'timeout', 'cancelled', 'disconnected', 'skipped'];
  function schedule(packet, index, id) {
    const task = chain.then(async () => {
      if (offline || signal.aborted) {
        progress.skipped++;
        return { at: index, error: 'skipped', ms: 0 };
      }
      progress.busy = id;
      progress.requested++;
      const t = performance.now();
      try {
        const response = await choose(packet, signal);
        const ms = Math.round(performance.now() - t);
        progress.elapsed += ms;
        if (response.error) {
          check(failures.includes(response.error), 'planner status');
          progress.failed++;
          // No fallback to another endpoint. Stop issuing requests after a
          // failed call. Native play continues with clearly marked gaps.
          offline = true;
        } else progress.accepted++;
        return { at: index, ms, ...response };
      } finally {
        progress.busy = null;
      }
    });
    chain = task.catch(() => {});
    return task;
  }
  return {
    spec,
    progress,
    signals(lane, events, model) {
      const life = lives[lane.id],
        r = life.prior;
      if (r && !lane.agent.state) {
        model.update(lane.agent, lane.profile, [], 0);
        recall(lane.agent, lane.profile, r, methods);
      }
      if (!r) return events;
      // Never send, save or restore raw discovery labels in a memory bank.
      return events.filter(
        (e) =>
          e?.type !== 'novelty' || !r.seen.includes(digest(String(e.key || e.label || '').slice(0, 104)))
      );
    },
    async choose(lane, m, index, terminal) {
      const { id, profile } = lane,
        life = lives[id];
      experience(life, m);
      let choice = null;
      // Input reproduction consumes decisions from the recorded clock only,
      // including interruptions. Never query a provider or a live memory bank.
      if (saved) {
        choice = replay.history[index].lanes[id].mind?.strategy?.decision ?? null;
        if (choice) {
          check(
            choice.at === index && Number.isSafeInteger(choice.ms) && choice.ms >= 0,
            'replay strategy timing'
          );
          if (choice.error) check(failures.includes(choice.error) && !choice.goal, 'recorded failure');
          else
            decision(
              { goal: choice.goal, cue: choice.cue },
              plannerPacket(profile, m, life, lane.agent.trials)
            );
          if (choice.error === 'skipped') progress.skipped++;
          else {
            progress.requested++;
            progress.elapsed += choice.ms;
            if (choice.error) progress.failed++;
            else progress.accepted++;
          }
        }
      } else if (!terminal && checkpoint(life, m, index, meta.steps, spec.checks)) {
        choice = await schedule(plannerPacket(profile, m, life, lane.agent.trials), index, id);
      }
      const packet = choice ? plannerPacket(profile, m, life, lane.agent.trials) : null;
      applyStrategy(life, m, choice, index, meta.stepMs);
      if (packet) m.strategy.context = packet;
    },
    async finish(status, lanes) {
      if (progress.memory !== 'pending') return;
      if (
        status !== 'complete' ||
        progress.failed ||
        progress.skipped ||
        signal.aborted ||
        (spec.checks && lives.some((l) => !l.count))
      ) {
        progress.memory = 'unchanged';
        return;
      }
      try {
        const next = lanes.map((l) => remember(lives[l.id], l.agent, digest));
        await bank.change(spec.prior, next);
        progress.memory = 'saved';
      } catch {
        progress.memory = 'conflict';
      }
    },
  };
}
