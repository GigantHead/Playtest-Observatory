// Browser tests for local memory, strategy decisions and replay. All model
// endpoints in this file are fixtures. No external connection or credentials.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { sandbox, withPage } from './browser.mjs';
import { openGame } from '../lib/bridge.mjs';
import { createCatalog } from '../lib/agent-catalog.mjs';
import { reproduce } from '../tools/reproduce.mjs';
import { study } from '../tools/agent-study.mjs';
import { defaults } from '../web/engine/population.mjs';
const fixture = 'local-sample:1';
let calls = 0,
  online = 0;
const answer = { goal: 'safety', cue: 'strain' };
const transport = async (url, opts) => {
  const u = new URL(url);
  if (u.pathname === '/api/tags')
    return Response.json({ models: [{ name: fixture, size: 42, digest: '7'.repeat(64) }] });
  if (u.pathname === '/api/show') return Response.json({ details: { family: 'sample' } });
  if (u.pathname === '/api/chat') {
    calls++;
    return Response.json({ message: { content: JSON.stringify(answer) }, done: true, done_reason: 'stop' });
  }
  if (u.href === 'https://openrouter.ai/api/v1/auth/keys') {
    assert.equal(JSON.parse(opts.body).code, 'offline-code');
    return Response.json({ key: 'fixture-credential' });
  }
  if (u.href === 'https://openrouter.ai/api/v1/chat/completions') {
    assert.equal(opts.headers.authorization, 'Bearer fixture-credential');
    online++;
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }],
    });
  }
  throw Error('Unexpected endpoint.');
};
const catalog = await createCatalog({ transport, env: {}, online: true });
const click = (p, key) =>
  p
    .locator('[data-cmd="' + key + '"]:visible')
    .first()
    .click();
const checkPage = async (p, fit) => {
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [768, 1024],
    [1050, 740],
    [1366, 840],
  ]) {
    await p.setViewportSize({ width, height });
    await fit();
  }
};
await sandbox(async (folder, b) => {
  const opts = {
    game: 'examples/garden.html',
    pilot: 'examples/garden-personas.mjs',
    fast: true,
    runs: join(folder, 'runs'),
  };
  let archive;
  await withPage(
    join(folder, 'db'),
    b,
    { bridge: await openGame({ ...opts, catalog }) },
    async ({ p, visible, fit, get }) => {
      const go = (key) => click(p, key);
      const complete = async () =>
        p.waitForFunction(() => document.querySelector('#phase')?.innerText === 'Complete', null, {
          timeout: 75000,
        });
      await visible('#startMix');
      await p.selectOption('#count', '2');
      await p.selectOption('#steps', '77');
      await go('agents');
      await visible('#startAgents');
      await checkPage(p, fit);
      await go('agent-select:ollama');
      await go('agent-scan');
      await p.waitForFunction(() => document.querySelector('#plannerModel').value === 'local-sample:1');
      await p.selectOption('#plannerChecks', '2');
      await p.selectOption('#memoryMode', 'save');
      await p.fill('#memoryBank', 'Browser test');
      await go('agent-inspect');
      await visible('#modal table');
      assert.match(await p.innerText('#modal'), /0 of 2/);
      await go('close');
      await go('start');
      await complete();
      const first = await get('live/report');
      assert.equal(first.planning.memory, 'saved');
      assert(first.planning.accepted > 0 && first.planning.accepted <= 4);
      assert.equal(first.manifest.strategy.model, fixture);
      await go('results');
      await p.click('#resultEvidence > summary');
      await visible('#planLog');
      await p.locator('#planLog summary').click();
      await p.locator('#planLog [data-cmd^="plan-view:"]').first().click();
      await visible('#modal table');
      assert.match(await p.innerText('#modal'), /Favorable/);
      await go('close');
      await go('plan-setup');
      assert.equal(await p.inputValue('#memoryMode'), 'read');
      await go('agent-inspect');
      await visible('#modal table');
      assert.match(await p.innerText('#modal'), /2 of 2/);
      await go('close');
      await p.fill('#boardSeed', '336');
      await go('start');
      await complete();
      const second = await get('live/report');
      archive = join(opts.runs, second.manifest.id);
      assert(second.history[0].lanes.every((l) => l.mind.strategy.visits === 1 && l.seed === 336));
      assert.equal(second.planning.memory, 'read');
      assert.equal(calls, first.planning.accepted + second.planning.accepted);
      await go('results');
      await p.click('#resultEvidence > summary');
      await go('plan-native');
      await complete();
      const baseline = await get('live/report');
      assert.equal(baseline.manifest.strategy.id, 'native');
      await go('results');
      await p.click('#resultEvidence > summary');
      await go('plan-list');
      await visible('#otherStrategy');
      assert.equal(await p.locator('#otherStrategy option').count(), 1);
      await go('plan-match');
      await visible('#agentPair table');
      await checkPage(p, fit);
      await go('plan-duel:0');
      await visible('#duelStep');
      await p.waitForFunction(
        () =>
          Array.from(document.querySelectorAll('.duel-screen img')).filter((i) => i.naturalWidth > 0)
            .length === 2
      );
      await p.selectOption('#duelPlayer', '1');
      await p.locator('#duelPlay').click();
      await p.waitForTimeout(400);
      if ((await p.innerText('#duelPlay')) === 'Pause') await p.click('#duelPlay');
      await checkPage(p, fit);
      await go('close');
      const [download] = await Promise.all([p.waitForEvent('download'), go('plan-csv')]);
      assert.match(await readFile(await download.path(), 'utf8'), /hereVisits/);
      await go('recording:' + second.manifest.id);
      await visible('.plan-tile');
      await go('ledger');
      await p.selectOption('#filterType', 'planner');
      assert.match(
        await p.innerText('#countRows'),
        new RegExp('^' + second.planning.accepted + ' matches')
      );
      await go('close');
      await go('agents');
      await go('agent-inspect');
      await visible('#modal table');
      await go('agent-clear');
      await go('agent-forget');
      await p.waitForFunction(() => document.querySelector('#toast').textContent.includes('Cleared'));
      await go('agent-inspect');
      await visible('#modal table');
      assert.match(await p.innerText('#modal'), /0 of 2/);
      await go('close');
      await p.locator('summary').filter({ hasText: 'Online providers' }).click();
      await go('agent-select:router');
      await go('agent-login');
      await visible('#connectCode');
      const url = new URL(await p.locator('#modal a').getAttribute('href'));
      assert.equal(url.origin, 'https://openrouter.ai');
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
      await p.fill('#connectCode', 'offline-code');
      await go('agent-exchange');
      await visible('[data-cmd="agent-logout"]');
      await p.fill('#plannerModel', 'fixture/model');
      await p.selectOption('#memoryMode', 'off');
      await go('start');
      await visible('[data-cmd="agent-approve"]');
      await go('close');
      assert.equal(online, 0);
      await go('start');
      await go('agent-approve');
      await complete();
      assert(online > 0 && online <= 4);
      const hosted = await get('live/report');
      assert.equal(hosted.planning.accepted, online);
      assert(!JSON.stringify(hosted).includes('fixture-credential'));
      await go('agents');
      await go('agent-logout');
      await visible('[data-cmd="agent-login"]');
      await go('agent-select:scout');
      await go('study-prepare');
      await p.fill('#visitBoard', '721');
      await go('study-start');
      await p.waitForSelector('#visitProgress:not([hidden])');
      await p.waitForSelector('#studyEvidence:not([open]) > summary', { timeout: 130000 });
      assert.match(await p.textContent('#studyBody .bf .bf-kicker'), /Fresh Scout/);
      await p.click('#studyEvidence > summary');
      await p.waitForSelector('#visitAnalysis table', { timeout: 130000 });
      assert.equal(await p.locator('#visitAnalysis tbody tr').count(), 2);
      assert.equal(await p.locator('#visitContrast option').count(), 6);
      const [data] = await Promise.all([p.waitForEvent('download'), go('study-csv')]);
      assert.match(await readFile(await data.path(), 'utf8'), /startingSkillA/);
      await p.selectOption('#visitContrast', { index: 0 });
      await p.selectOption('#visitPersona', { index: 1 });
      assert((await p.locator('#visitAnalysis tbody tr').count()) >= 1);
      await checkPage(p, fit);
    }
  );
  const total = calls + online;
  const proof = await reproduce({ ...opts, archive, runs: join(folder, 'replay') });
  assert.equal(proof.match, true);
  assert.equal(calls + online, total);
  const result = await study({
    ...opts,
    config: { ...defaults({ count: 2, steps: 46 }), pool: 3 },
    board: 343,
    checks: 2,
  });
  assert.equal(result.result.groups.length, 2);
  for (const file of result.result.groups) {
    const g = JSON.parse(await readFile(join(result.folder, file), 'utf8'));
    assert.equal(g.visits.length, 6);
    assert.equal(g.comparisons.length, 6);
    assert(
      g.visits
        .filter((v) => v.visit === 'returning')
        .every((v) => v.outcome.rows.every((l) => l.visits === 1))
    );
  }
  const verify = await openGame(opts);
  try {
    const load = () => verify.agents.act({ action: 'study-read', id: result.result.id });
    const saved = await load();
    assert.equal(saved.visits['1-returning'].length, 3);
    const file = join(result.folder, result.result.groups.at(-1));
    const g = JSON.parse(await readFile(file, 'utf8'));
    g.comparisons[0].rows[0].seed++;
    await writeFile(file, JSON.stringify(g));
    await assert.rejects(load(), /Invalid/);
    await assert.rejects(verify.agents.act({ action: 'study-read', id: '..' }));
  } finally {
    await verify.close();
  }
  console.log(
    'Live models, scoped memory, strategy comparisons, account approval fixtures, offline replay and local study passed.'
  );
});
