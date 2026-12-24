// Matched, local-only study. A visit on the training boards precedes two
// held-out conditions for each model. No model can see the other arms.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { studyBrief } from '../web/engine/brief.mjs';
import { briefFiles } from '../lib/brief-files.mjs';
import { openGame } from '../lib/bridge.mjs';
import { createCatalog } from '../lib/agent-catalog.mjs';
import { validateMix, check } from '../web/engine/population.mjs';
import { matchStrategies, conditions } from '../web/engine/strategy-match.mjs';

const save = (file, obj) =>
  writeFile(file, JSON.stringify(obj, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
export async function study(opts, progress = () => {}) {
  const { game, pilot, agents, record = false, signal } = opts;
  const config = validateMix({ ...opts.config, adapt: true, offset: 0 });
  const checks = Number(opts.checks ?? 4),
    board = Number(opts.board);
  check(
    Number.isInteger(board) && board >= 0 && board <= 2147483647 && board !== config.seed,
    'held-out board'
  );
  check(Number.isInteger(checks) && checks >= 1 && checks <= 8, 'checkpoint count');
  const count = config.pool || config.count;
  const roster = opts.planners ?? [{ id: 'scout' }];
  check(
    Array.isArray(roster) &&
      roster.length >= 1 &&
      roster.length <= 6 &&
      roster.every((p) => p && typeof p.id === 'string' && p.id !== 'native'),
    'planners'
  );
  const catalog = opts.catalog ?? (await createCatalog({ config: agents }));
  const conditionsList = [{ id: 'native' }, ...roster.map(({ id, model }) => ({ id, model }))];
  const descriptors = [];
  for (const p of conditionsList) {
    check(
      catalog.list().some((d) => d.id === p.id && d.ready && !d.remote),
      'local planner. Check the selected server'
    );
    const d = (await catalog.prepare(p.id, p.model, { preview: true, signal })).details;
    check(
      !d.remote && !descriptors.some((t) => t.fingerprint === d.fingerprint),
      'duplicate or remote planner'
    );
    descriptors.push(d);
  }
  const id = randomUUID(),
    root = resolve(opts.runs || join(homedir(), '.playtest-observatory', 'game-runs'));
  const folder = join(root, 'agent-studies', id);
  const bank = opts.bank ?? 'Study ' + id.slice(0, 12);
  const bridge = await openGame({ game, pilot, catalog, runs: root, summarizeOnly: !record, fast: true });
  const m = bridge.info();
  check(m.personas, 'persona pilot');
  const expected = opts.expected;
  if (expected)
    check(
      m.gameHash === expected.gameHash &&
        m.policyHash === expected.policyHash &&
        m.personas.modelHash === expected.personas.modelHash,
      'study setup. Restart after a build change'
    );
  const plan = {
    schema: 'the-gauntlet/agent-study/1',
    id,
    bank,
    source: 'simulation',
    created: new Date().toISOString(),
    title: m.title,
    gameHash: m.gameHash,
    policyHash: m.policyHash,
    modelHash: m.personas.modelHash,
    stepMs: m.stepMs,
    checks,
    profiles: count,
    config,
    board,
    planners: descriptors,
    record,
    visits: ['practice', 'fresh', 'returning'],
    definition:
      'First ending or last active observation at cutoff. Compare retries only with a resolved first choice on both sides.',
  };
  const groups = [],
    visits = {};
  const cancel = () => bridge.control({ action: 'stop' }).catch(() => {});
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    signal?.throwIfAborted();
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await save(join(folder, 'plan.json'), plan);
    progress({ plan, folder });
    const rounds = Math.ceil(count / config.count);
    let done = 0;
    for (let g = 0; g < rounds; g++) {
      const mix = { ...config, offset: g * config.count };
      const group = { number: g + 1, visits: [], comparisons: [] };
      const reports = new Map();
      const compare = (a, b) => {
        const { left, right, ...matched } = matchStrategies(reports.get(a), reports.get(b));
        group.comparisons.push({ a, b, ...matched });
      };
      for (const [i, d] of descriptors.entries()) {
        const policy = { id: d.id, model: d.model, checks, bank };
        const inspection = () =>
          bridge.agents.act({ action: 'inspect', mix, plan: { ...policy, memory: 'read' } });
        check(
          (await inspection()).entries.every((x) => x === null),
          'starting memories. Choose a new bank name'
        );
        let trained;
        for (const [visit, memory] of [
          ['practice', 'save'],
          ['fresh', 'off'],
          ['returning', 'read'],
        ]) {
          signal?.throwIfAborted();
          const plan = { ...policy, memory, board: visit === 'practice' ? null : board };
          await bridge.control({ action: 'start', mix, plan });
          await bridge.wait();
          signal?.throwIfAborted();
          const r = bridge.report();
          check(r.status === 'complete', 'visit. ' + r.problem);
          check(
            r.manifest.strategy?.id === d.id &&
              r.manifest.strategy?.digest === d.digest &&
              r.manifest.strategy?.model === d.model &&
              r.manifest.strategy?.remote === false,
            'study controller'
          );
          check(
            r.planning.memory === (memory === 'save' ? 'saved' : memory) &&
              r.manifest.strategy.prior.every((row) =>
                visit === 'returning' ? row?.visits === 1 : row === null
              ),
            'memory isolation'
          );
          const outcome = conditions(r);
          if (visit === 'practice') trained = await inspection();
          else {
            check((await inspection()).signature === trained.signature, 'frozen practice visit');
            check(
              outcome.rows.every(
                (row, k) =>
                  row.seed !== group.visits.find((x) => x.key === i + '-practice').outcome.rows[k].seed
              ),
              'distinct boards'
            );
          }
          const key = i + '-' + visit;
          {
            visits[key] ??= [];
            visits[key].push(
              ...outcome.rows.map(({ persona, step, first, moments, alerts }) => ({
                persona,
                step,
                first,
                moments,
                alerts,
              }))
            );
          }
          reports.set(key, { ...r, history: r.history.slice() });
          group.visits.push({
            key,
            visit,
            planner: i,
            outcome,
            manifest: r.manifest,
            progress: r.planning,
            decisions: r.history.flatMap((f) =>
              f.lanes
                .filter((l) => !l.heldFrame && l.mind.strategy.decision)
                .map((l) => ({
                  number: r.manifest.personas.lanes[l.id].number,
                  native: l.mind.strategy.native,
                  ...l.mind.strategy.decision,
                }))
            ),
          });
          done += outcome.rows.length;
          progress({ group: g + 1, key, done, total: count * descriptors.length * 3, outcome, folder });
          if (i) compare(key, '0-' + visit);
          if (visit === 'returning') {
            compare(key, i + '-fresh');
            if (i) compare(key, '0-fresh');
          }
        }
        if (i) for (const visit of ['practice', 'fresh', 'returning']) reports.delete(i + '-' + visit);
      }
      const file = 'group-' + String(g + 1).padStart(4, '0') + '.json';
      await save(join(folder, file), group);
      groups.push(file);
    }
    const result = { ...plan, groups, completed: new Date().toISOString() };
    const brief = studyBrief({
      planners: descriptors,
      visits,
      highlights: m.personas.highlights,
      unsupported: m.personas.unsupported,
    });
    const files = await briefFiles(brief, m.title);
    for (const [name, body] of Object.entries(files))
      await writeFile(join(folder, name), body, { flag: 'wx', mode: 0o600 });
    await save(join(folder, 'summary.json'), result);
    return { folder, result };
  } finally {
    signal?.removeEventListener('abort', cancel);
    await bridge.close();
    if (!opts.catalog) catalog.close();
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values: v } = parseArgs({
    options: {
      game: { type: 'string' },
      pilot: { type: 'string' },
      agents: { type: 'string' },
      mix: { type: 'string' },
      runs: { type: 'string' },
      board: { type: 'string' },
      checks: { type: 'string' },
      bank: { type: 'string' },
      record: { type: 'boolean' },
      planner: { type: 'string', multiple: true },
      help: { type: 'boolean' },
    },
  });
  if (v.help)
    console.log(
      'node tools/agent-study.mjs --game game.html --pilot pilot.mjs --mix mix.json --board 641 [--planner scout] [--planner ollama=model:tag] [--agents profiles.json] [--record] [--runs folder] [--checks 4] [--bank name]'
    );
  else {
    check(v.mix && (await stat(v.mix)).size < 256 * 1024, 'audience file');
    const mix = JSON.parse(await readFile(v.mix, 'utf8'));
    check(mix?.schema === 'the-gauntlet/audience/1', 'audience file');
    const controller = new AbortController();
    process.once('SIGINT', () => controller.abort());
    const planners = v.planner?.map((s) => {
      const [id, model, ...extra] = s.split('=');
      check(!extra.length, 'planner selector');
      return { id, model };
    });
    await study({ ...v, planners, config: mix.config, signal: controller.signal }, (p) =>
      console.log(p.plan ? p.folder : p.done + ' / ' + p.total + ' · group ' + p.group + ' · ' + p.key)
    );
  }
}
