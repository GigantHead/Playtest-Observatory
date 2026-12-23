import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, readFile, mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { cards } from '../lib/live-cards.mjs';
import { openGame } from '../lib/bridge.mjs';
import { createCatalog } from '../lib/agent-catalog.mjs';
import { askStrategy, payloadFor, extract, routerLogin } from '../lib/agent-transport.mjs';
import { makeRuntime, planSettings, boardFor, memoryAction } from '../lib/agent-runtime.mjs';
import { bankFor, digest } from '../lib/agent-memory.mjs';
import { buildRoster, defaults, axes } from '../web/engine/population.mjs';
import * as model from '../web/engine/motivation.mjs';
import {
  applyStrategy,
  checkVisit,
  checkpoint,
  decision,
  experience,
  goals,
  features,
  inputs,
  localDecision,
  newLife,
  plannerPacket,
  recall,
  remember,
  validateWeights,
} from '../web/engine/strategy.mjs';
import { twin } from '../web/engine/matched.mjs';
import { matchStrategies } from '../web/engine/strategy-match.mjs';
async function temp(t) {
  const folder = await mkdtemp(join(tmpdir(), 'gauntlet-models-'));
  t.after(() => rm(folder, { recursive: true, force: true, maxRetries: 3 }));
  return folder;
}
const meta = (change = {}) => {
  const group = buildRoster({ ...defaults({ count: 1, steps: 60 }), ...change }, cards);
  return {
    count: group.lanes.length,
    seed: group.config.seed,
    stepMs: 160,
    steps: 60,
    gameHash: digest('game'),
    policyHash: digest('pilot'),
    revision: '1',
    browser: 'fixture',
    viewport: { width: 555, height: 600 },
    personas: { modelHash: digest('engine'), ...group },
  };
};
const player = meta().personas.lanes[0];
const choice = { goal: 'safety', cue: 'strain' },
  out = JSON.stringify(choice);
const start = { type: 'start' },
  loss = { type: 'setback' },
  novel = { type: 'novelty', key: 'private discovery', label: 'secret event' };
function packet() {
  const m = model.update({}, player, [start, loss, novel], 1);
  return plannerPacket(player, m, newLife(null));
}
function record() {
  const a = {},
    l = newLife(null);
  const m = model.update(a, player, [start, novel, { type: 'practice' }], 1);
  applyStrategy(l, m, null, 1, 160);
  return remember(l, a, digest);
}
const online = { id: 'openai', model: 'test', checks: 2 };
const cfg = (base, profiles) =>
  writeFile(join(base, 'config.json'), JSON.stringify({ schema: 'the-gauntlet/agents/1', profiles })).then(
    () => join(base, 'config.json')
  );

test('native and offline Scout are available without scanning for a model or starting a remote account', async () => {
  const catalog = await createCatalog({ transport: async () => assert.fail() });
  assert.deepEqual(
    catalog.list().map((p) => p.id),
    ['native', 'scout', 'ollama', 'studio']
  );
  assert.equal(planSettings({ id: 'native' }, catalog, meta()), null);
  const d = await catalog.prepare('scout');
  assert.deepEqual(await d.choose(packet()), await d.choose(packet()));
  await assert.rejects(catalog.prepare('openai', 'model'));
  await assert.rejects(catalog.account('login'));
  assert.throws(() => planSettings({ id: 'scout' }, catalog, meta({ adapt: false })));
  for (const checks of [0, 9, 0.8, '4', Infinity])
    assert.throws(() => planSettings({ id: 'scout', checks }, catalog, meta()));
});
test('model sees only structured player features and returns a closed vocabulary', () => {
  const p = packet();
  assert(!/private|secret event|[0-9a-f]{60}|seed|key|screenshot/.test(JSON.stringify(p)));
  assert.deepEqual(decision(choice, p), choice);
  for (const raw of [
    null,
    [],
    { ...choice, code: 'unexpected' },
    { ...choice, cue: 'memory' },
    { ...choice, goal: 'retry' },
    { goal: 'precision' },
    'string',
  ])
    assert.throws(() => decision(raw, p));
  assert.deepEqual(features(p).length, inputs.length);
});
test('one decision per slot, no checkpoint at the end, no override of a genuine retry', () => {
  const l = newLife(null),
    a = {};
  const m = model.update(a, player, [start], 1);
  assert(!checkpoint(l, m, 0, 45, 5));
  assert(checkpoint(l, m, 1, 45, 5));
  applyStrategy(l, m, choice, 1, 250);
  assert.equal(m.tactic, 'safety');
  assert(!checkpoint(l, m, 2, 45, 5));
  assert(checkpoint(l, m, 10, 45, 5));
  assert(!checkpoint(l, m, 45, 45, 5));
  const ending = model.update(a, player, [{ type: 'finish' }], 11),
    copy = structuredClone(ending.choice);
  assert(!checkpoint(l, ending, 11, 45, 5));
  applyStrategy(l, ending, null, 11, 250);
  assert.equal(ending.strategy.until, null);
  assert.deepEqual(ending.choice, copy);
});
test('a credit follows the action, and an outside choice expires after ten seconds', () => {
  const l = newLife(null),
    a = {};
  const m = model.update(a, player, [start], 1);
  experience(l, m);
  applyStrategy(l, m, choice, 1, 250);
  const hurt = model.update(a, player, [loss], 2);
  experience(l, hurt);
  applyStrategy(l, hurt, null, 2, 250);
  assert.deepEqual(l.evidence[4], [0, 1]);
  assert.equal(hurt.strategy.until, 41);
  const later = model.update(a, player, [], 41);
  applyStrategy(l, later, null, 41, 250);
  assert.equal(later.strategy.until, null);
  assert.equal(later.tactic, later.strategy.native);
});
test('memory decays, suppresses known discoveries, and never restores a game attempt', () => {
  const r = record();
  assert.equal(r.seen[0], digest(novel.key));
  assert(!JSON.stringify(r).includes('private discovery'));
  r.trials = [[4, 6]];
  r.skill = 88;
  r.values[0] = 40;
  const agent = {};
  model.update(agent, player, [], 0);
  recall(agent, player, checkVisit(r, 1), [{ name: 'Practice', motive: 'precision' }]);
  assert.equal(agent.state.visits, 0);
  assert.equal(agent.state.finished, 0);
  assert.equal(agent.state.pending, null);
  assert.equal(agent.state.strain, 0);
  assert.equal(agent.trials[0].success, 4);
  assert.equal(agent.trials[0].trials, 6);
  assert(Math.abs(agent.state.skill - (player.skill + 0.7 * (88 - player.skill))) < 0.051);
  assert(
    Math.abs(
      agent.state.values.precision - (player.initial.precision + 0.55 * (40 - player.initial.precision))
    ) < 0.051
  );
  assert.throws(() => checkVisit({ ...r, trials: [[7, 6]] }, 1));
  assert.throws(() => checkVisit({ ...r, seen: ['not-a-key'] }, 1));
});
test('player identity survives a board change but separates build, planner, bank and roster', async (t) => {
  const base = await temp(t),
    m = meta(),
    spec = { fingerprint: 'abc', bank: 'Team' };
  const bank = bankFor(base, m, spec);
  await bank.change([null], [record()]);
  await assert.rejects(bank.change([null], [record()]), /conflict/);
  assert.equal((await bank.read()).entries[0].visits, 1);
  const original = boardFor(m, player);
  assert.equal(boardFor({ ...m, strategy: { board: 0 } }, player), 0);
  assert.notEqual(original, 0);
  for (const [info, p] of [
    [{ ...m, policyHash: 'changed' }, spec],
    [{ ...m, gameHash: 'changed' }, spec],
    [meta({ seed: 912 }), spec],
    [meta({ bias: [-40, -40, -40, -40, 40, 40, 40] }), spec],
    [m, { ...spec, bank: 'Other' }],
    [m, { ...spec, fingerprint: 'def' }],
  ]) {
    assert.deepEqual((await bankFor(base, info, p).read()).entries, [null]);
  }
  await bank.change([record()], null);
  assert.deepEqual((await bank.read()).entries, [null]);
});
test('completed visits survive restart, read mode stays frozen, stale delete signatures fail', async (t) => {
  const base = await temp(t),
    info = meta(),
    mix = info.personas.config;
  const catalog = await createCatalog(),
    controller = new AbortController(),
    signal = controller.signal;
  async function visit(mode, status) {
    const plan = planSettings({ id: 'native', memory: mode }, catalog, info);
    const runtime = await makeRuntime({ plan, base, meta: info, catalog, signal });
    const lane = { id: 0, profile: player, agent: {} };
    const events = runtime.signals(lane, [start, novel], model);
    const m = model.update(lane.agent, player, events, 0);
    await runtime.choose(lane, m, 0, false);
    await runtime.finish(status, [lane]);
    return { visits: m.strategy.visits, distinct: m.distinct, memory: runtime.progress.memory };
  }
  const inspect = { action: 'inspect', plan: { id: 'native', memory: 'read' }, mix };
  assert.deepEqual(await visit('save', 'stopped'), { visits: 0, distinct: 1, memory: 'unchanged' });
  assert.deepEqual(await visit('save', 'complete'), { visits: 0, distinct: 1, memory: 'saved' });
  assert.deepEqual(await visit('read', 'complete'), { visits: 1, distinct: 0, memory: 'read' });
  const a = await memoryAction(catalog, base, info, inspect);
  await visit('save', 'complete');
  await assert.rejects(
    memoryAction(catalog, base, info, { ...inspect, action: 'forget', signature: a.signature })
  );
  const b = await memoryAction(catalog, base, info, inspect);
  assert.equal(b.entries[0].visits, 2);
  assert.deepEqual(
    await memoryAction(catalog, base, info, { ...inspect, action: 'forget', signature: b.signature }),
    { cleared: 1 }
  );
});
test('JSON-only custom weights are versioned, bounded and runnable without a model server', async () => {
  const data = JSON.parse(await readFile('examples/priority-policy.json', 'utf8'));
  const weights = validateWeights(data);
  assert(goals.includes(localDecision(packet(), weights).goal));
  data.weights[0][0] = Infinity;
  assert.throws(() => validateWeights(data));
  assert.throws(() => validateWeights({ ...data, goals: goals.slice().reverse() }));
  const cat = await createCatalog({ config: 'examples/agents.json', transport: async () => assert.fail() });
  const p = await cat.prepare('priorities');
  assert(goals.includes((await p.choose(packet())).goal));
});
test('custom providers require a trusted local file, explicit remote mode and valid destinations', async (t) => {
  const root = await temp(t);
  const spec = {
    id: 'custom',
    protocol: 'policy',
    model: 'local',
    endpoint: 'http://127.0.0.1:1234/choose',
    label: 'My policy',
  };
  for (const changes of [
    { id: 'native' },
    { id: 'openai' },
    { endpoint: 'http://example.org' },
    { endpoint: 'https://example.org' },
    { endpoint: 'http://a@localhost:3000/' },
    { endpoint: 'http://127.0.0.1/?token=1' },
    { model: 'sk-fake' },
    { model: 'one:cloud' },
    { apiKey: 'never inline' },
    { credential: 'PATH' },
    { protocol: 'plugin' },
  ]) {
    const config = await cfg(root, [{ ...spec, ...changes }]);
    await assert.rejects(createCatalog({ config }));
  }
  const config = await cfg(root, [spec]);
  const cat = await createCatalog({
    config,
    transport: async (url, opts) => {
      assert.equal(url, spec.endpoint);
      const data = JSON.parse(opts.body);
      assert.deepEqual(data.player, packet());
      assert.equal(data.schema, 'the-gauntlet/decision/1');
      return Response.json(choice);
    },
  });
  assert.equal((await (await cat.prepare('custom')).choose(packet())).goal, 'safety');
});
test('model discovery omits cloud tags and refuses local aliases of hosted weights', async () => {
  const sample = { size: 100, digest: 'a'.repeat(64) };
  let alias = true;
  const catalog = await createCatalog({
    transport: async (url) =>
      url.endsWith('/api/tags')
        ? Response.json({
            models: [
              { ...sample, name: 'example' },
              { ...sample, name: 'remote:cloud' },
              { ...sample, name: 'alias', remote_host: 'elsewhere' },
            ],
          })
        : Response.json({ details: { family: 'family' }, ...(alias ? { remote_model: 'cloud' } : {}) }),
  });
  assert.deepEqual(
    (await catalog.models('ollama')).map((x) => x.model),
    ['example']
  );
  await assert.rejects(catalog.prepare('ollama', 'example'));
  alias = false;
  const local = await catalog.prepare('ollama', 'example');
  assert.equal(local.details.digest, sample.digest);
  await assert.rejects(catalog.prepare('ollama', 'not-installed'));
  await assert.rejects(catalog.prepare('studio', 'model-cloud'));
});
test('remote execution requires the approved provider, model, host and an exact per-run request bound', async () => {
  const catalog = await createCatalog({ online: true, env: { OPENAI_API_KEY: 'fixture-credential' } });
  assert(!JSON.stringify(catalog.list()).includes('fixture-credential'));
  const confirm = { host: 'api.openai.com', provider: 'openai', model: 'test', max: 2 };
  for (const c of [
    undefined,
    { ...confirm, max: 3 },
    { ...confirm, host: 'elsewhere' },
    { ...confirm, provider: 'router' },
    { ...confirm, model: 'another' },
  ])
    assert.throws(() => planSettings({ ...online, confirm: c }, catalog, meta()));
  const plan = planSettings({ ...online, confirm }, catalog, meta());
  assert.equal(plan.model, 'test');
  assert(!Object.hasOwn(plan, 'confirm'));
  const missing = await createCatalog({ online: true, env: {} });
  await assert.rejects(missing.prepare('grok', 'model'), /Missing/);
  await assert.rejects(missing.models('gemini'));
});
test('messages, responses, local chat and direct policies accept only complete decisions', async () => {
  const p = packet();
  const formats = {
    messages: { stop_reason: 'end_turn', content: [{ type: 'text', text: out }] },
    responses: {
      status: 'completed',
      output: [{ role: 'assistant', type: 'message', content: [{ type: 'output_text', text: out }] }],
    },
    chat: { choices: [{ finish_reason: 'stop', message: { content: out } }] },
    ollama: { done: true, done_reason: 'stop', message: { content: out } },
    policy: choice,
  };
  for (const [protocol, data] of Object.entries(formats)) {
    const r = await askStrategy(
      { endpoint: 'https://example.invalid', model: 'fixture', protocol, key: 'fixture-credential' },
      p,
      undefined,
      async (url, req) => {
        assert.equal(req.redirect, 'error');
        assert.equal(req.credentials, 'omit');
        assert.equal(req.method, 'POST');
        assert(!req.body.includes('fixture-credential'));
        assert.equal(
          req.headers[protocol === 'messages' ? 'x-api-key' : 'authorization'],
          protocol === 'messages' ? 'fixture-credential' : 'Bearer fixture-credential'
        );
        return Response.json(data);
      }
    );
    assert.deepEqual(r, { ...choice, usage: { input: null, output: null } });
    assert.throws(() => extract(protocol, {}, p));
  }
  assert.throws(() => extract('responses', { ...formats.responses, status: 'incomplete' }, p));
  assert.throws(() =>
    extract('chat', { choices: [{ ...formats.chat.choices[0], finish_reason: 'length' }] }, p)
  );
  assert.throws(() => extract('messages', { ...formats.messages, stop_reason: 'max_tokens' }, p));
  assert.throws(() => extract('ollama', { ...formats.ollama, done_reason: 'length' }, p));
  const fmt = payloadFor({ protocol: 'ollama' }, p).body.format;
  assert(!fmt.properties.cue.enum.includes('memory'));
  assert(
    payloadFor(
      { protocol: 'ollama' },
      { ...p, previous: { visits: 1 } }
    ).body.format.properties.cue.enum.includes('memory')
  );
});
test('bad completions and provider failures are bounded and never surface raw data', async () => {
  const options = { protocol: 'chat', endpoint: 'https://example.invalid', model: 'fixture' };
  for (const mock of [
    async () => {
      throw Error('fixture-secret');
    },
    async () => new Response('fixture-secret', { status: 500 }),
    async () => new Response('fixture-secret'),
    async () => new Response('fixture-secret' + ' '.repeat(270000)),
    async () =>
      Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'fixture-secret' } }] }),
  ]) {
    let n = 0;
    const answer = await askStrategy(options, packet(), undefined, async (...args) => {
      n++;
      return mock(...args);
    });
    assert.equal(n, 1);
    assert(answer.error);
    assert(!JSON.stringify(answer).includes('fixture-secret'));
  }
});
test('the first failed request stops later calls and suppresses the entire memory write', async (t) => {
  const base = await temp(t);
  let requests = 0;
  const cat = await createCatalog({
    transport: async () => {
      requests++;
      return Response.json({});
    },
  });
  const m = meta({ count: 2 });
  const runtime = await makeRuntime({
    base,
    meta: m,
    catalog: cat,
    plan: planSettings({ id: 'studio', model: 'tester', checks: 2, memory: 'save' }, cat, m),
    signal: new AbortController().signal,
  });
  const rows = m.personas.lanes.map((profile, id) => ({ profile, id, agent: {} }));
  await Promise.all(
    rows.map(async (lane) => {
      const mind = model.update(lane.agent, lane.profile, [start], 1);
      await runtime.choose(lane, mind, 1, false);
      assert(mind.strategy.decision.error);
      assert.equal(mind.tactic, mind.strategy.native);
    })
  );
  assert.equal(requests, 1);
  assert.equal(runtime.progress.failed, 1);
  assert.equal(runtime.progress.skipped, 1);
  await runtime.finish('complete', rows);
  assert.equal(runtime.progress.memory, 'unchanged');
  assert.deepEqual(await readdir(base), []);
});
test('authorization exchange is single-use, bound to the PKCE challenge, scoped to one server and disconnectable', async () => {
  let time = 0,
    requests = 0,
    url;
  const login = routerLogin(
    async (target, options) => {
      requests++;
      assert.equal(target, 'https://openrouter.ai/api/v1/auth/keys');
      const body = JSON.parse(options.body);
      assert.equal(
        createHash('sha256').update(body.code_verifier).digest('base64url'),
        url.searchParams.get('code_challenge')
      );
      assert(!url.href.includes(body.code_verifier));
      return Response.json({ key: 'mock-credential' });
    },
    () => time
  );
  const code = 'mock-code';
  url = new URL(login.begin().url);
  assert.equal(url.origin, 'https://openrouter.ai');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert(!url.searchParams.has('callback_url'));
  assert.deepEqual(await login.finish(code), { connected: true });
  assert.equal(login.credential(), 'mock-credential');
  await assert.rejects(login.finish(code));
  login.forget();
  assert.equal(login.credential(), null);
  login.begin();
  time += 600001;
  await assert.rejects(login.finish(code));
  assert.equal(requests, 1);
});
test('disconnect cancels a pending sign-in and never forwards a router key to another provider', async () => {
  let complete;
  const provider = await createCatalog({
    online: true,
    env: {},
    transport: async () => new Promise((resolve) => (complete = resolve)),
  });
  await provider.account('login');
  const pending = provider.account('exchange', 'sample_code');
  await provider.account('logout');
  complete(Response.json({ key: 'sample-credential' }));
  await assert.rejects(pending);
  assert(!provider.list().find((p) => p.id === 'router').ready);
});
test('untrusted dashboard settings cannot choose a command or change a configured endpoint', async () => {
  const bridge = await openGame({ game: 'examples/garden.html', pilot: 'examples/garden-personas.mjs' });
  try {
    await assert.rejects(bridge.control({ action: 'start', plan: { id: 'https://example.invalid' } }));
    await assert.rejects(bridge.agents.act({ action: 'models', id: '../../local' }));
    const p = planSettings(
      {
        id: 'scout',
        credential: 'IGNORED',
        endpoint: 'https://example.invalid',
        method: 'other',
        secret: 'ignored',
      },
      await createCatalog(),
      meta()
    );
    assert.deepEqual(Object.keys(p).sort(), ['bank', 'board', 'checks', 'id', 'memory', 'model']);
  } finally {
    await bridge.close();
  }
});
test('strategy comparisons keep cutoff cases, reject changed boards, failures and old fixed matches', () => {
  function make(id) {
    const manifest = { ...meta(), id };
    const a = {};
    const history = Array.from({ length: 3 }, (_, index) => {
      const mind = model.update(a, player, index === 0 ? [start] : [], index);
      return {
        index,
        lanes: [
          {
            id: 0,
            name: player.name,
            step: index,
            ms: 160 * index,
            seed: 737,
            metrics: { count: index },
            mind,
            plan: index ? { tap: [], hold: [], ms: 160 } : null,
          },
        ],
      };
    });
    manifest.steps = 2;
    return { manifest, status: 'complete', steps: 2, history };
  }
  const left = make('left'),
    right = make('right');
  left.history[2].lanes[0].plan.tap = ['Space'];
  let comparison = matchStrategies(left, right);
  assert.equal(comparison.rows[0].first, 2);
  assert.equal(comparison.paired, 0);
  assert.equal(comparison.excluded, 1);
  right.history[2].lanes[0].seed = 222;
  assert.throws(() => matchStrategies(left, right));
  right.history[2].lanes[0].seed = 737;
  right.manifest.strategy = { id: 'scout', checks: 2, prior: [null] };
  assert.throws(() => matchStrategies(left, right));
  right.manifest.personas.config.adapt = false;
  right.manifest.personas.lanes[0].adapt = false;
  assert(!twin(left.manifest, right.manifest));
});

test('portable learner keeps visits by one player together and checks against two baselines', async () => {
  const { fit, collect } = await import('../tools/fit-policy.mjs');
  const rows = Array.from({ length: 100 }, (_, i) => {
    const p = packet();
    const goal = goals[i % 2];
    for (const k of goals) p.priorities[k] = k === goal ? 100 : 0;
    return { player: 'bot' + (i % 20), x: features(p), goal };
  });
  const { model, report } = fit(rows);
  assert.equal(report.heldOut.players, 4);
  assert.equal(report.heldOut.choices, 20);
  assert.equal(report.training.players, 16);
  assert.equal(report.heldOut.matched, 20);
  assert.equal(report.heldOut.highestPriorityMatched, 20);
  assert.deepEqual(new Set(report.untrainedLabels), new Set(goals.slice(2)));
  assert.deepEqual(fit(rows).model, model);
  validateWeights(model);
  assert.throws(() => fit(rows.slice(0, 4)), /player count/);
  assert.throws(() => fit(rows.map((r) => ({ ...r, goal: 'safety' }))), /diversity/);
  assert.throws(() => fit([{ ...rows[0], x: [Infinity] }]), /row/);
  assert.throws(
    () => collect({ status: 'complete', manifest: { strategy: { protocol: 'chat' } } }),
    /Scout/
  );
  const frame = {
    id: 0,
    step: 1,
    mind: { strategy: { context: packet(), decision: { goal: 'planning', at: 1 } } },
  };
  const reportWithHold = {
    status: 'complete',
    manifest: { ...meta(), strategy: { protocol: 'scout' } },
    history: [
      { index: 1, lanes: [frame] },
      { index: 2, lanes: [frame] },
    ],
    planning: { accepted: 1 },
  };
  const choices = collect(reportWithHold);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].goal, 'planning');
  assert.deepEqual(choices[0].x, features(packet()));
  assert.deepEqual(Object.keys(choices[0]), ['player', 'x', 'goal']);
});

test('policy example supports real loopback inference and refuses arbitrary web origins', async (t) => {
  const { servePolicy, choose } = await import('../examples/policy-server.mjs');
  const server = await servePolicy(0);
  t.after(() => new Promise((done) => server.close(done)));
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/choose';
  const config = join(await temp(t), 'agents.json');
  await writeFile(
    config,
    JSON.stringify({
      schema: 'the-gauntlet/agents/1',
      profiles: [{ label: 'My policy', id: 'mine', protocol: 'policy', model: 'my-agent', endpoint }],
    })
  );
  const catalog = await createCatalog({ config });
  const p = await catalog.prepare('mine');
  const value = await p.choose(packet());
  assert.deepEqual({ goal: value.goal, cue: value.cue }, choose(packet()));
  assert.equal(
    (
      await fetch(endpoint, {
        method: 'POST',
        headers: { origin: 'https://example.org', 'content-type': 'application/json' },
        body: JSON.stringify({ schema: 'the-gauntlet/decision/1', model: 'my-agent', player: packet() }),
      })
    ).status,
    400
  );
  assert.equal((await fetch(endpoint)).status, 400);
  catalog.close();
});
