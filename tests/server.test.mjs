import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { serve } from '../server.mjs';
import { Session } from '../web/engine/session.mjs';
import { packet, checkReview, botLink, localReview } from '../web/engine/review.mjs';
import { setupProvider, publicProvider, askProvider } from '../lib/providers.mjs';
import { Library } from '../lib/library.mjs';
import { browserPacket } from '../web/engine/browser-review.mjs';

const example = (build = 'standard') =>
  new Session({ seconds: 16, build, question: 'internal question', audience: 'private notes' })
    .advance(Infinity)
    .snapshot();

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'obs-test-'));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}
async function open(t, options = {}) {
  const dir = await temporary(t);
  const server = await serve({ ...options, dir });
  const { origin } = server;
  const get = async (name) => (await fetch(origin + '/api/' + name)).json();
  const info = await get('info');
  const post = async (name, value, headers = {}) =>
    fetch(origin + '/api/' + name, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-observatory': info.token, ...headers },
      body: JSON.stringify(value),
    });
  return { origin, info, get, post, dir, close: server.close };
}
const fake = 'test-credential-only';
const env = { XAI_API_KEY: fake, OPENAI_API_KEY: fake };
function mockOutput(data, local = false) {
  const text = JSON.stringify(data);
  return Response.json(
    local
      ? { done: true, message: { content: text }, prompt_eval_count: 130, eval_count: 45 }
      : {
          status: 'completed',
          output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }],
          usage: { input_tokens: 130, output_tokens: 45 },
        }
  );
}

test('server defaults to loopback without a provider and requires a current same-origin tab for writes', async (t) => {
  const app = await open(t);
  try {
    assert.match(app.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.equal(app.info.provider, null);
    assert.equal(app.info.game, null);
    const page = await fetch(app.origin);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /The Gauntlet/);
    assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
    assert.equal((await fetch(app.origin + '/server.mjs')).status, 404);
    assert.equal(
      (await fetch(app.origin + '/api/info', { headers: { origin: 'https://example.org' } })).status,
      403
    );
    assert.equal((await app.post('play', {}, { 'x-observatory': 'out of date' })).status, 403);
    assert.equal((await app.post('play', {}, { origin: 'https://example.org' })).status, 403);
    assert.equal((await app.post('play', {}, { 'content-type': 'text/plain' })).status, 400);
    assert.equal((await app.post('ask', {})).status, 403);
    assert.deepEqual(await app.get('play'), []);
  } finally {
    await app.close();
  }
});

test('save, load, bind a review to a recording and remove both', async (t) => {
  const app = await open(t);
  try {
    const run = example('double'),
      p = packet(run);
    const response = await app.post('play', run);
    assert.equal(response.status, 201);
    const { file } = await response.json();
    const [item] = await app.get('play');
    assert.equal(item.file, file);
    assert.equal(item.id, run.id);
    assert.equal(item.summary.n, 9);
    assert.equal(item.summary.findings, 9);
    assert.deepEqual(await app.get('play/' + file), run);
    assert.ok(
      (await readFile(join(app.dir, 'play-' + file + '.gz'))).byteLength < JSON.stringify(run).length
    );
    const review = localReview(run, p);
    assert.equal((await app.post('review', { file, source: 'local', review })).status, 201);
    assert.deepEqual((await app.get('review'))[0].review, review);
    assert.equal((await app.post('review', { file, review: { ...review, run: 'stale' } })).status, 400);
    assert.equal((await app.post('remove', { kind: 'play', file })).status, 200);
    assert.deepEqual(await app.get('play'), []);
    assert.deepEqual(await app.get('review'), []);
    assert.equal((await fetch(app.origin + '/api/play/' + file)).status, 404);
    run.results[0].score++;
    assert.equal((await app.post('play', run)).status, 400);
    assert.equal((await app.post('remove', { kind: 'rating', file: 'invalid' })).status, 400);
  } finally {
    await app.close();
  }
});

test('library requires genuine policy evidence and isolates record types', async (t) => {
  const lib = await new Library(await temporary(t)).init();
  const r = example();
  r.events.find((e) => e.type === 'decision').data.rationale = 'changed';
  await assert.rejects(lib.put('play', r), /policy evidence/);
  assert.throws(() => lib.path('other', r.id));
  assert.deepEqual(await lib.list('play'), []);
  assert.deepEqual(await lib.list('rating'), []);
});

test('review draft is bounded and excludes raw data and authored copy', () => {
  for (const build of ['standard', 'rush', 'wall', 'double', 'stall']) {
    const r = example(build),
      p = packet(r);
    assert.ok(p.draft.length <= 1000);
    assert(p.ids.length > 0 && p.ids.length <= 4);
    assert.doesNotMatch(p.draft, /internal question|private notes|rationale|traits/);
    const link = new URL(botLink(p, 'pilot_5-9'));
    assert.equal(link.protocol, 'grokbot:');
    assert.equal(link.host, 'app');
    assert.equal(link.pathname, '/v1/prompt');
    assert.equal(link.searchParams.get('text'), p.draft);
    assert.equal(link.searchParams.get('id'), 'pilot_5-9');
    assert.equal(new URL(botLink(p)).searchParams.has('id'), false);
    assert.throws(() => botLink(p, 'https://example.org'));
    const v = localReview(r, p);
    assert.deepEqual(checkReview(v, p), v);
    for (const patch of [
      { run: 'wrong' },
      { verdict: 'unknown' },
      { evidence: ['E900000'] },
      { evidence: [p.ids[0], p.ids[0]] },
      { next: 'see E999999' },
      { observation: ' ' },
      { extra: 'act' },
      { evidence: [], verdict: 'investigate' },
    ])
      assert.throws(() => checkReview({ ...v, ...patch }, p));
    if (['stall', 'double', 'wall'].includes(build)) assert.equal(v.verdict, 'investigate');
  }
});

test('provider setup does not expose credentials, and launch must enable reviews explicitly', () => {
  assert.equal(setupProvider(undefined, undefined, env), null);
  assert.throws(() => setupProvider('ollama', 'example:cloud', env), /local model/);
  assert.throws(() => setupProvider('grok', 'model', {}));
  assert.throws(() => setupProvider('openai', '', env));
  assert.throws(() => setupProvider('other', 'model', env));
  const v = setupProvider('openai', 'model', env);
  assert.deepEqual(publicProvider(v), { provider: 'openai', model: 'model', remote: true });
});

test('each optional transport is constrained to one structured text job with no tools', async () => {
  const r = example(),
    p = packet(r);
  for (const [name, target] of Object.entries({
    grok: 'https://api.grok.com/v1/responses',
    openai: 'https://api.openai.com/v1/responses',
    ollama: 'http://127.0.0.1:11434/api/chat',
  })) {
    const provider = setupProvider(name, 'model', env);
    let calls = 0;
    const transport = async (url, params) => {
      calls++;
      assert.equal(url, target);
      assert.equal(params.redirect, 'error');
      const body = JSON.parse(params.body);
      assert.equal(body.tools, undefined);
      assert.doesNotMatch(params.body, /internal question|private notes|test-credential-only/);
      assert.ok(params.body.includes(p.summary));
      if (name === 'ollama') {
        assert.equal(params.headers.authorization, undefined);
        assert.equal(body.stream, false);
        assert.equal(body.format.type, 'object');
      } else {
        assert.equal(params.headers.authorization, 'Bearer ' + fake);
        assert.equal(body.store, false);
        assert.equal(body.text.format.strict, true);
      }
      return mockOutput(localReview(r), name === 'ollama');
    };
    const out = await askProvider(provider, p, transport);
    assert.equal(calls, 1);
    assert.deepEqual(out.review, localReview(r));
    assert.deepEqual(out.usage, { input: 130, output: 45 });
  }
});

test('provider failure, incomplete output or unknown event cannot become a saved finding', async () => {
  const p = packet(example()),
    model = setupProvider('grok', 'example', env);
  for (const reply of [
    () => new Response('unavailable', { status: 503 }),
    () => Response.json({ status: 'incomplete' }),
    () => Response.json({ status: 'completed', output: [] }),
    () => mockOutput({ ...localReview(example()), run: p.runID, evidence: ['E999999'] }),
    () => {
      throw Error('do not return this private error');
    },
  ]) {
    let calls = 0;
    await assert.rejects(
      askProvider(model, p, async () => {
        calls++;
        return reply();
      }),
      (e) => !e.message.includes('private error')
    );
    assert.equal(calls, 1);
  }
});

test('only the previewed recording may be reviewed, and concurrent requests are declined', async (t) => {
  const run = example(),
    p = packet(run);
  let release,
    started,
    calls = 0;
  const wait = new Promise((done) => {
    started = done;
  });
  const app = await open(t, {
    provider: setupProvider('openai', 'example', env),
    transport: async () => {
      calls++;
      started();
      await new Promise((done) => {
        release = done;
      });
      return mockOutput(localReview(run));
    },
  });
  try {
    assert(!JSON.stringify(app.info).includes(fake));
    const { file } = await (await app.post('play', run)).json();
    assert.equal((await app.post('ask', { file, approved: p.draft + 'x' })).status, 400);
    assert.equal(calls, 0);
    const pending = app.post('ask', { file, approved: p.draft });
    await Promise.race([wait, pending]);
    assert.equal((await app.post('ask', { file, approved: p.draft })).status, 429);
    release();
    const reply = await pending;
    assert.equal(reply.status, 200);
    assert.deepEqual((await reply.json()).review, localReview(run));
    assert.equal(calls, 1);
    assert.deepEqual(await app.get('review'), []);
  } finally {
    release?.();
    await app.close();
  }
});

test('browser drafts exclusively contain the approved numeric excerpt and fixed descriptions', () => {
  const manifest = {
    count: 2,
    title: 'Hidden title',
    id: crypto.randomUUID(),
    question: 'Hidden briefing',
  };
  const history = [0, 1, 2, 3].map((t) => ({
    lanes: [0, 1].map((i) => ({
      step: i ? Math.min(t, 2) : t,
      name: 'Hidden pilot',
      id: i,
      seed: 103,
      ms: t * 100,
      terminal: i && t >= 2,
      metrics: { HiddenA: t + 10, HiddenB: 7, other: 987654 },
      state: { phrase: 'Hidden state' },
      alerts: t === 2 ? ['Hidden alert'] : [],
      heldFrame: Boolean(i && t > 2),
    })),
  }));
  const report = { manifest, history };
  const opts = {
    at: 3,
    start: 0,
    ids: [0, 1],
    metrics: [
      { key: 'HiddenA', label: 'score' },
      { key: 'HiddenB', label: 'progress' },
    ],
    question: 'progress',
  };
  const p = browserPacket(report, opts);
  assert.equal(p.ids.length, 4);
  assert.equal(p.facts.at(-1).step, 2);
  assert.deepEqual(p.findingIDs, ['E4']);
  assert.match(p.draft, /P2 0.2s Points 12, Progress 7 ended alerts 1/);
  assert.doesNotMatch(JSON.stringify(p), /Hidden|987654|103s/);
  assert(!p.draft.includes(manifest.id));
  assert.equal(new URL(botLink(p)).searchParams.get('text'), p.draft);
  assert(p.draft.length <= 1000);
  const reply = {
    run: p.runID,
    evidence: ['E4'],
    verdict: 'investigate',
    observation: 'Check E4',
    next: 'Reproduce',
  };
  assert.deepEqual(checkReview(reply, p), reply);
  assert.throws(() => checkReview(reply, browserPacket(report, opts)));
  assert.throws(() => checkReview({ ...reply, evidence: ['E2'], observation: 'E2' }, p));
  const one = browserPacket(report, { ...opts, ids: [0], start: 3 });
  assert.equal(one.ids.length, 1);
  for (const patch of [
    { question: 'secret' },
    { ids: [] },
    { ids: [0, 0] },
    { start: 3 },
    { at: 4 },
    { metrics: [] },
    { metrics: [{ key: 'HiddenA', label: 'private' }] },
    { metrics: [{ key: 'typo', label: 'score' }] },
  ]) {
    assert.throws(() => browserPacket(report, { ...opts, ...patch }));
  }
});

test('an explicit report link serves only the public live entry document', async (t) => {
  const app = await open(t);
  const { request } = await import('node:http');
  const nav = (path, over = {}, method = 'GET') =>
    new Promise((resolve, reject) => {
      const req = request(
        app.origin + path,
        {
          method,
          headers: {
            'sec-fetch-user': '?1',
            'sec-fetch-mode': 'navigate',
            'sec-fetch-dest': 'document',
            'sec-fetch-site': 'cross-site',
            ...over,
          },
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (s) => (body += s));
          res.once('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
        }
      );
      req.once('error', reject);
      req.end();
    });
  try {
    const ok = await nav('/live.html?view=mixer');
    assert.equal(ok.status, 200);
    assert.equal(ok.body, await readFile(new URL('../web/live.html', import.meta.url), 'utf8'));
    assert.equal(ok.headers['cross-origin-opener-policy'], 'same-origin');
    assert(!ok.body.includes(app.info.token));
    for (const path of [
      '/api/live',
      '/api/live?recording=test',
      '/api/info',
      '/api/cohorts?players',
      '/live/main.mjs',
      '/index.html',
      '/live.html/../api/info',
    ])
      assert.equal((await nav(path)).status, 403);
    for (const over of [
      { 'sec-fetch-mode': 'cors' },
      { 'sec-fetch-dest': 'iframe' },
      { 'sec-fetch-user': '?0' },
      { origin: 'null' },
      { origin: 'https://example.org' },
      { host: 'example.org' },
    ])
      assert.equal((await nav('/live.html', over)).status, 403);
    assert.equal((await nav('/live.html', {}, 'POST')).status, 403);
    assert.equal((await nav('/api/live', {}, 'POST')).status, 403);
  } finally {
    await app.close();
  }
});
