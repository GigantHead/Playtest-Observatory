// Exercise npm's file list, including paths that only appear in the manual.
// Use npm's JS entry point so Windows needs neither shell:true nor a shim.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import assert from 'node:assert/strict';

const cli = process.env.npm_execpath;
assert(cli, 'Run with npm run verify:package');
const [pkg] = JSON.parse(
  execFileSync(process.execPath, [cli, 'pack', '--dry-run', '--json', '--ignore-scripts', '--offline'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  })
);
const files = new Set(pkg.files.map((f) => f.path));
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
assert.equal(pkg.name, manifest.name);
assert.equal(pkg.version, manifest.version);
assert.equal(pkg.files.length, files.size);
const missing = [];
let checked = 0;
function reference(file, target) {
  const rel = target.split(/[?#]/)[0];
  if (!rel || /^(?:[a-z]+:|\/|\$)/i.test(rel)) return;
  const name = posix.join(posix.dirname(file), rel).replace(/\/$/, '');
  checked++;
  if (!files.has(name) && ![...files].some((f) => f.startsWith(name + '/'))) {
    missing.push(file + ' → ' + target);
  }
}
for (const file of [
  'LICENSE',
  'README.md',
  ...Object.values(manifest.bin),
  ...Object.values(manifest.exports),
])
  reference('package.json', file);
assert(readFileSync(manifest.bin.gauntlet, 'utf8').startsWith('#!/usr/bin/env node\n'));
for (const file of files) {
  assert(
    !/(?:^|\/)(?:[.]env(?:[.]|$)|[.]gauntlet\/|recordings\/|agent-memory\/|agent-studies\/|node_modules\/|private\/|cache\/|forecast[.]json$|invite[.]json$|check-in[.]html$)|[.](?:local[.]json|pem|key|log|har|gguf|safetensors|db|sqlite|webm|mp4|tgz|zip)$/i.test(
      file
    ),
    'Unexpected package entry ' + file
  );
  const pattern = file.endsWith('.md')
    ? /\]\(([^)]+?)\)/g
    : file.endsWith('.html')
      ? /(?:src|href)="([^"<> ]+?)"/g
      : file.endsWith('.css')
        ? /url\(['"]?([^'")]+)/g
        : /\.(?:[cm]?js|mts)$/.test(file)
          ? /(?:import |from |import\(|new URL\()['"](\.{1,2}\/[^'"\r\n]+)['"]/g
          : null;
  if (!pattern) continue;
  for (const [, href] of readFileSync(file, 'utf8').matchAll(pattern)) reference(file, href);
}
assert.deepEqual(missing, [], 'Missing local references in the installable package\n' + missing.join('\n'));
console.log(pkg.filename + ' · ' + files.size + ' files · ' + checked + ' local references checked.');
