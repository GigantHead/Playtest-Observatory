// Minimal service for a user-supplied strategy. Run it separately from the dashboard.
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { goals, decision } from '../web/engine/strategy.mjs';

// Replace this function with your own inference code. A player contains
// preferences, modeled signals and a small history, never arbitrary commands.
export function choose(player) {
  if (player.strain >= 45) return { goal: 'safety', cue: 'strain' };
  if (player.routine >= 35) return { goal: 'discovery', cue: 'routine' };
  if (player.previous?.visits && player.momentum < 15)
    return { goal: player.previous.favorite, cue: 'memory' };
  const ordered = goals.slice().sort((a, b) => player.priorities[b] - player.priorities[a]);
  return { goal: ordered[0], cue: 'identity' };
}

export async function servePolicy(port = 8199) {
  const server = createServer({ requestTimeout: 10000, headersTimeout: 5000 }, async (req, res) => {
    const reject = () => res.writeHead(400, { Connection: 'close' }).end();
    const size = Number(req.headers['content-length']);
    if (
      req.method !== 'POST' ||
      req.url !== '/choose' ||
      req.headers.host !== '127.0.0.1:' + server.address().port ||
      req.headers.origin ||
      req.headers['content-type'] !== 'application/json' ||
      !Number.isInteger(size) ||
      size <= 0 ||
      size > 32768
    )
      return reject();
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { schema, model, player } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (
        schema !== 'the-gauntlet/decision/1' ||
        model !== 'my-agent' ||
        !goals.every((k) => Number.isFinite(player?.priorities?.[k]))
      )
        return reject();
      const answer = decision(await choose(player), player);
      res
        .writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
        .end(JSON.stringify(answer));
    } catch {
      reject();
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
  return server;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await servePolicy();
  console.log('Custom policy listening on http://127.0.0.1:8199/choose. Stop with Ctrl+C.');
}
