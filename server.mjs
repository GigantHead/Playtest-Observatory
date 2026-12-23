import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve, extname } from 'node:path';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { askProvider, publicProvider, setupProvider } from './lib/providers.mjs';
import { Library } from './lib/library.mjs';
import { packet } from './web/engine/review.mjs';
import { cards, cardAsset } from './lib/live-cards.mjs';

const root = fileURLToPath(new URL('./web/', import.meta.url));
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const local = '127.0.0.1';
const limit = 24 * 1024 * 1024;

async function payload(req) {
  if (req.headers['content-type'] !== 'application/json') throw Error('Expected JSON.');
  let length = 0;
  const data = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw Error('Request too large.');
    data.push(chunk);
  }
  return JSON.parse(Buffer.concat(data).toString('utf8'));
}

export async function serve({
  port = 0,
  dir = join(homedir(), '.playtest-observatory', 'records'),
  provider = null,
  bridge = null,
  demo = false,
  agents,
  online = false,
  transport,
} = {}) {
  const library = await new Library(dir).init();
  if (demo && !bridge) {
    const resolveExample = (name) => fileURLToPath(new URL('./examples/' + name, import.meta.url));
    bridge = await (
      await import('./lib/bridge.mjs')
    ).openGame({
      game: resolveExample('garden.html'),
      pilot: resolveExample('garden-personas.mjs'),
      agents,
      online,
    });
  }
  const live = () => (bridge?.info().personas && !bridge.info().paired ? bridge.info() : null);
  const token = randomUUID();
  let origin,
    busy = false;
  const server = createServer(async (req, res) => {
    const send = (code, mime, data) => {
      res.writeHead(code, { 'content-type': mime + '; charset=utf-8' });
      res.end(data);
    };
    const json = (x, code = 200) => send(code, 'application/json', JSON.stringify(x));
    const fail = (code, error) => json({ error }, code);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    );
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    if ('http://' + req.headers.host !== origin || (req.headers.origin && req.headers.origin !== origin))
      return fail(403, 'Local requests only.');
    try {
      const site = req.headers['sec-fetch-site'];
      if (site && !['same-origin', 'none'].includes(site)) {
        // An explicit link in a file:// report is a cross-site navigation.
        // Serve only the fixed, public HTML entry point. Never dispatch a
        // cross-site request through the data, asset or control routes.
        if (
          req.method === 'GET' &&
          !req.headers.origin &&
          req.url.split('?')[0] === '/live.html' &&
          ['same-site', 'cross-site'].includes(site) &&
          req.headers['sec-fetch-mode'] === 'navigate' &&
          req.headers['sec-fetch-dest'] === 'document' &&
          req.headers['sec-fetch-user'] === '?1'
        ) {
          res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
          return send(200, types['.html'], await readFile(join(root, 'live.html')));
        }
        return fail(403, 'Local requests only.');
      }
      const path = new URL(req.url, origin).pathname;
      if (req.method === 'GET') {
        if (path === '/api/info')
          return json({
            token,
            provider: publicProvider(provider),
            game: demo ? null : (bridge?.info() ?? null),
            personas: live(),
            cohorts: !!bridge?.cohorts,
            ...(bridge?.agents ? { agents: bridge.agents.list() } : {}),
          });
        if (path === '/api/cards') return json(cards);
        if (bridge?.cohorts && path === '/api/cohorts') {
          const q = new URL(req.url, origin).searchParams;
          if (q.has('players')) return json(await bridge.cohorts.players(q.get('id')));
          if (q.has('id')) return json(await bridge.cohorts.read(q.get('id')));
          if (q.has('list')) return json(await bridge.cohorts.list());
          return json(bridge.cohorts.view());
        }
        const asset = cardAsset(path);
        if (asset) {
          res.setHeader('Cache-Control', 'private, max-age=3600');
          return send(200, types[extname(path)], await readFile(asset));
        }
        if (['/api/play', '/api/rating', '/api/review'].includes(path))
          return json(await library.list(path.slice(5)));
        if (path.startsWith('/api/play/')) return json(await library.get(path.slice(10)));
        if (bridge?.cohorts && path === '/api/live/status')
          return json({
            phase: bridge.report().status,
            processing: bridge.cohorts.active() || !!bridge.studies?.active(),
            ...(bridge.studies?.active() ? { visiting: true } : {}),
          });
        if (bridge?.recordings && path === '/api/live/history') return json(await bridge.recordings());
        if (bridge?.trace && path === '/api/live/trace') {
          const lane = new URL(req.url, origin).searchParams.get('lane');
          if (!lane || !/^\d{1,2}$/.test(lane)) return fail(400, 'Invalid pilot.');
          return json(bridge.trace(Number(lane)));
        }
        if (bridge && (path === '/api/live' || path === '/api/live/report')) {
          const q = new URL(req.url, origin).searchParams;
          if (q.has('recording') && !bridge.recording) return fail(404, 'Unavailable recording.');
          const source = q.has('recording') ? await bridge.recording(q.get('recording')) : bridge;
          if (path === '/api/live/report') return json(source.report());
          if (q.has('follow')) {
            const snap = {
              ...(await source.view()),
              processing: !!bridge.cohorts?.active() || !!bridge.studies?.active(),
              ...(bridge.studies?.active() ? { visiting: true } : {}),
            };
            if (!snap.manifest?.personas) return json(snap);
            const start = snap.manifest.id === q.get('run') ? Number(q.get('follow')) + 1 : 0;
            if (!Number.isSafeInteger(start) || start < 0 || start > 2401)
              throw Error('Invalid trace offset.');
            const report = source.report();
            if (report.manifest.id !== snap.manifest.id)
              throw Error('This run changed. Refresh the timeline.');
            return json({
              ...snap,
              frame: start > snap.latest ? undefined : snap.frame,
              delta: report.history.slice(start, snap.latest + 1),
            });
          }
          const index = q.has('at') ? Number(q.get('at')) : null;
          if (q.has('seat')) {
            const seat = q.get('seat');
            if (
              !q.has('recording') ||
              index == null ||
              !/^(?:[0-9]|1[01])$/.test(seat) ||
              Number(seat) >= source.info().count
            )
              return fail(400, 'Invalid player or replay frame.');
            const { frame } = await source.view(index);
            const { jpeg, id, step, ms, plan, mind, metrics, terminal, status } = frame.lanes[Number(seat)];
            const before = source.report().history[Math.max(0, step - 1)].lanes[Number(seat)].mind;
            return json({
              jpeg,
              id,
              step,
              ms,
              plan,
              mind,
              metrics,
              terminal,
              status,
              intent: before ? { focus: before.focus, planner: !!before.strategy?.until } : null,
            });
          }
          if (source.comparison)
            return json(await source.comparison(index, Number(q.get('lane') ?? 0), q.get('wall') === '1'));
          if (index == null && q.has('since')) {
            const last = await source.view();
            if (last.latest === Number(q.get('since')) && last.manifest?.id === q.get('run'))
              return json({ ...last, frame: undefined });
            return json(last);
          }
          return json(await source.view(index));
        }
        const file = path === '/' ? (live() && !demo ? 'live.html' : 'index.html') : path.slice(1);
        if (!/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:html|css|mjs|svg)$/.test(file))
          return fail(404, 'File unavailable.');
        return send(200, types[extname(file)], await readFile(join(root, file)));
      }
      if (req.method !== 'POST') return fail(405, 'Method unavailable.');
      if (req.headers.origin !== origin || req.headers['x-observatory'] !== token)
        return fail(403, 'This tab is out of date. Reload.');
      const body = await payload(req);
      if (['/api/play', '/api/rating', '/api/review'].includes(path))
        return json(await library.put(path.slice(5), body), 201);
      if (path === '/api/remove') {
        await library.remove(body.kind, body.file);
        return json({ removed: true });
      }
      if (bridge?.agents && path === '/api/agents') return json(await bridge.agents.act(body));
      if (bridge?.cohorts && path === '/api/cohorts') return json(await bridge.cohorts.control(body));
      if (bridge && path === '/api/live') return json(await bridge.control(body));
      if (path === '/api/ask') {
        if (!provider) return fail(403, 'Provider disabled at launch.');
        if (busy) return fail(429, 'A review is in progress.');
        busy = true;
        try {
          const p = packet(await library.get(body.file));
          if (p.draft !== body.approved || p.ids.length === 0)
            return fail(400, 'Preview the exact packet first.');
          const reply = await askProvider(provider, p, transport);
          return json(reply);
        } finally {
          busy = false;
        }
      }
      return fail(404, 'Unknown action.');
    } catch (e) {
      if (e.code === 'ENOENT') return fail(404, 'No such local item.');
      if (e.code === 'ENOSPC') return fail(507, 'Local storage is full. Export the run instead.');
      const safe =
        /^(Expected |Invalid |Missing |Finish the cohort |Provider |Review |Choose |This |Use |Incomplete |Statement |Request )/.test(
          e.message
        );
      return fail(400, safe ? e.message.slice(0, 160) : 'Could not process this request.');
    }
  });
  server.requestTimeout = 90000;
  await new Promise((done, reject) => {
    server.once('error', reject);
    server.listen(port, local, () => {
      server.off('error', reject);
      done();
    });
  });
  origin = 'http://' + local + ':' + server.address().port;
  return {
    server,
    origin,
    close: async () => {
      await bridge?.close();
      server.closeIdleConnections();
      return new Promise((done) => server.close(done));
    },
  };
}

export function launch(url) {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => console.log('Open the printed address to connect.'));
  child.unref();
}

async function main() {
  const { values: v } = parseArgs({
    options: {
      port: { type: 'string' },
      dir: { type: 'string' },
      open: { type: 'boolean' },
      review: { type: 'string' },
      agents: { type: 'string' },
      online: { type: 'boolean' },
      model: { type: 'string' },
      game: { type: 'string' },
      pilot: { type: 'string' },
      count: { type: 'string' },
      seed: { type: 'string' },
      runs: { type: 'string' },
      archive: { type: 'string' },
      against: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (v.help) {
    console.log(
      'node server.mjs [--open] [--port 4173] [--dir path] [--review ollama|grok|openai --model id]\n' +
        'Optional browser test: --game path-to-html --pilot path-to-module [--count 9] [--seed 127] [--against second-html]\n' +
        'Strategy models: --agents profiles.json [--online] (allow remote planning only with per-run confirmation)\n' +
        'Recorded game test: --archive run-directory [--against second-run-directory]'
    );
    return;
  }
  const provider = setupProvider(v.review, v.model);
  const port = Number(v.port ?? 4173);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid port.');
  if (Boolean(v.game) !== Boolean(v.pilot)) throw Error('Provide both --game and --pilot.');
  if (v.game && v.archive) throw Error('Choose either a new run or a saved archive.');
  if (v.against !== undefined && (!v.against || (!v.game && !v.archive)))
    throw Error('Use --against with a game or an archive.');
  const bridge = v.against
    ? await (await import('./lib/paired-games.mjs')).pairedGames(v)
    : v.game
      ? await (await import('./lib/bridge.mjs')).openGame(v)
      : v.archive
        ? await (await import('./lib/bridge.mjs')).archivedGame(v.archive)
        : null;
  const options = {
    provider,
    bridge,
    demo: !bridge,
    agents: v.agents,
    online: v.online,
    dir: v.dir ? resolve(v.dir) : undefined,
    port,
  };
  let app;
  try {
    app = await serve(options);
  } catch (e) {
    if (e.code !== 'EADDRINUSE' || v.port) throw e;
    app = await serve({ ...options, port: 0 });
  }
  console.log('The Gauntlet  ' + app.origin);
  console.log(
    provider
      ? 'Optional ' + provider.provider + ' reviews enabled.'
      : v.online
        ? 'External reviews are off.'
        : 'Local only. External reviews are off.'
  );
  console.log('Press Ctrl+C to stop.');
  if (v.online)
    console.log('Remote strategy models available. Each remote run requires explicit approval.');
  if (v.open) launch(app.origin);
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.once(sig, async () => {
      await app.close();
      process.exit(0);
    });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
