// This optional read-only server can serve exactly one game, the public Garden
// Courier example. A private game is never made available on a web route.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readStudy } from './agent-studies.mjs';
import { openGame } from './bridge.mjs';
import { invitation, freezeStudy } from '../web/engine/forecast.mjs';
import { valid, suitable } from '../web/engine/participant.mjs';

export async function samplePlayer(project, id, port = 0) {
  valid(suitable(id), 'study ID');
  const demo = await readFile(new URL('../examples/garden.html', import.meta.url));
  const hash = createHash('sha256').update(demo).digest('hex');
  const game = await openGame(project);
  let study;
  try {
    const meta = game.info();
    valid(
      meta.gameHash === hash,
      'game for the sample player. Use the unchanged Garden Courier example. Other games can use the player SDK'
    );
    study = await readStudy(project.runs, id, meta);
  } finally {
    await game.close();
  }
  const f = await freezeStudy(study);
  const seeds = Object.fromEntries(f.groups.map((g) => [g.profile, []]));
  for (const row of study.visits['0-fresh']) seeds[row.persona].push(row.seed);
  return gardenServer(invitation(f), seeds, demo, port);
}
async function gardenServer(invite, seeds, demo, port) {
  const files = new Map();
  for (const [route, file] of [
    ['/', '../examples/player/index.html'],
    ['/play.mjs', '../examples/player/play.mjs'],
    ['/player.css', '../examples/player/player.css'],
    ['/engine/participant.mjs', '../web/engine/participant.mjs'],
    ['/engine/fieldwork.mjs', '../web/engine/fieldwork.mjs'],
  ]) {
    files.set(route, [
      route === '/' ? 'text/html' : route.endsWith('.css') ? 'text/css' : 'text/javascript',
      await readFile(new URL(file, import.meta.url)),
    ]);
  }
  files.set('/settings.json', ['application/json', JSON.stringify({ invite, seeds })]);
  const boards = new Set(
    Object.values(seeds)
      .flat()
      .map((n) => '/garden.html?test=1&seed=' + n)
  );
  let origin;
  const server = createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' });
      res.end(body);
    };
    const embedded = boards.has(req.url);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; form-action 'none'; " +
        (embedded
          ? "script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'self'"
          : "script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'")
    );
    const site = req.headers['sec-fetch-site'];
    if (
      req.method !== 'GET' ||
      'http://' + req.headers.host !== origin ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (site && !['same-origin', 'none'].includes(site))
    )
      return send(403, 'text/plain', 'Local viewing only.');
    if (embedded) return send(200, 'text/html', demo);
    if (req.url === '/favicon.ico') return send(204, 'image/x-icon', '');
    if (!files.has(req.url)) return send(404, 'text/plain', 'Unavailable.');
    return send(200, ...files.get(req.url));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  origin = 'http://127.0.0.1:' + server.address().port;
  return { origin, close: () => new Promise((done) => server.close(done)) };
}
