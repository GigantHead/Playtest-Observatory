import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { sandbox, withPage } from './browser.mjs';
import { openGame, archivedGame, inputPlan } from '../lib/bridge.mjs';
import { reproduce } from '../tools/reproduce.mjs';

const spec = { width: 800, height: 600, stepMs: 100 };
assert.throws(() => inputPlan({ tap: ['Unknown'] }, spec));
assert.throws(() => inputPlan({ hold: ['Enter'], tap: ['Enter'] }, spec));
assert.throws(() => inputPlan({ clicks: [{ x: 2, y: -5 }] }, spec));
assert.throws(() => inputPlan({ ms: 2500 }, spec));
assert.equal(inputPlan({ clicks: [{ x: 100, y: 200 }] }, spec).clicks[0].button, 'left');
assert.deepEqual(inputPlan({ hold: ['KeyA', 'KeyA'] }, spec).hold, ['KeyA']);

await sandbox(async (folder, b) => {
  const opts = {
    game: 'examples/garden.html',
    pilot: 'examples/garden.mjs',
    seed: 1,
    runs: join(folder, 'games'),
  };
  await assert.rejects(openGame({ ...opts, count: 10 }), /count/);
  await assert.rejects(openGame({ ...opts, seed: -1 }), /seed/);
  const bridge = await openGame(opts);
  const dir = join(folder, 'store');
  let id;
  await withPage(dir, b, { bridge }, async ({ p, hit, visible, fit, get }) => {
    await visible('#browserState');
    await hit('bridge:start');
    await visible('[data-do="bridge:pause"]');
    await hit('bridge:pause');
    await visible('[data-do="bridge:step"]');
    const first = await get('live');
    assert.equal(first.phase, 'paused');
    assert.equal(first.frame.lanes.length, 9);
    assert.equal(await p.locator('.wall img').count(), 9);
    await fit();
    await hit('bridge:step');
    await p.waitForFunction(
      (step) => document.querySelector('#browserPosition').textContent.startsWith(step + 1 + ' / '),
      first.latest
    );
    assert.equal((await get('live')).latest, first.latest + 1);
    await hit('game-focus:3');
    await hit('game-state');
    await visible('dialog pre');
    await hit('cancel');
    await hit('game-back');
    await hit('bridge:resume');
    await p.waitForFunction(
      () => document.querySelector('#browserState')?.textContent === 'Complete',
      undefined,
      { timeout: 90000 }
    );
    const report = await get('live/report');
    assert.equal(report.status, 'complete');
    id = report.manifest.id;
    const end = report.history.at(-1);
    assert(end.lanes.every((lane) => lane.metrics.delivered === 1 && lane.metrics.bumps === 0));
    assert(report.history.every((x) => x.lanes.every((lane) => !lane.alerts.length)));
    assert.equal(report.history.length, report.steps + 1);
    assert.equal(end.lanes.length, 9);
    assert(end.lanes.some((l) => l.heldFrame));
    assert(!JSON.stringify(report).includes(folder));
    await hit('game-results');
    await visible('dialog[open] table');
    assert.match(await p.innerText('dialog'), /Means by assignment/);
    await hit('cancel');
    await hit('game-report');
    await visible('#browserLog .event');
    await p.locator('#browserLog .event').first().click();
    await visible('[data-do="game-state"]');
    await hit('game-back');
    await hit('game-history');
    await hit('game-open:' + id);
    await visible('[data-do="game-live"]');
    assert.equal(await p.textContent('#browserState'), 'Recorded');
    await hit('game-play');
    await p.waitForFunction(() => Number(document.querySelector('#gameSeek').value) >= 2);
    await hit('game-play');
    await hit('game-last');
    await fit();
    await p.setViewportSize({ width: 390, height: 844 });
    await fit();
    await hit('game-live');
    await visible('[data-do="bridge:start"]');
    assert.equal(await p.textContent('#browserState'), 'Complete');
    assert.equal((await get('live/history')).length, 1);
    console.log('Garden Courier terminal step', report.steps, 'across', end.lanes.length, 'lanes.');
  });

  const archive = join(opts.runs, id);
  const idle = await openGame({ ...opts, count: 1 });
  await withPage(dir, b, { bridge: idle }, async ({ p, hit, visible }) => {
    await visible('[data-do="bridge:start"]');
    await hit('game-history');
    await hit('game-open:' + id);
    await visible('[data-do="game-live"]');
    await hit('game-last');
    await p.waitForFunction(() => Number(document.querySelector('#gameSeek').value) > 0);
    assert.equal(await p.locator('.wall img').count(), 9);
    await hit('game-live');
    await visible('[data-do="bridge:start"]');
    assert.equal(await p.textContent('#browserState'), 'Ready');
    assert.equal(await p.textContent('#browserPosition'), '0 / 0');
    assert.equal(await p.locator('#browserActivity .event').count(), 0);
    assert(await p.locator('#gameSeek').isDisabled());
    assert.match(await p.textContent('#browserStage'), /Ready for 1 browser/);
  });
  const a = await archivedGame(archive);
  assert.equal(a.info().archive, true);
  await assert.rejects(a.view(-1));
  assert.throws(() => a.control({ action: 'start' }));
  await withPage(dir, b, { bridge: a }, async ({ p, hit, visible, get }) => {
    await visible('[data-do="game-play"]');
    assert.equal(await p.textContent('#browserState'), 'Recorded');
    const initial = await get('live?at=0');
    assert.equal(initial.frame.index, 0);
    await hit('game-review');
    await visible('#captureOptions');
    assert(await p.isHidden('#captureShare'));
    await p.selectOption('#metric0', '0');
    await visible('#captureDraft');
    const message = await p.inputValue('#captureDraft');
    assert.doesNotMatch(message, /Garden|Courier|flowers|http|browser-v1/i);
    assert.match(message, /E1 P1 0s Points/);
    await p.fill('#captureReply', '{}');
    await p.click('#captureValidate');
    assert.match(await p.innerText('#replyMessage'), /Expected/);
    const reply = {
      run: message.match(/"run":"([^"]+)"/)[1],
      verdict: 'watch',
      evidence: ['E1'],
      observation: 'E1 <b>example</b>',
      next: 'Verify',
    };
    await p.fill('#captureReply', JSON.stringify(reply));
    await p.click('#captureValidate');
    await visible('#downloadOpinion');
    assert.match(await p.innerText('#validatedReview'), /<b>example/);
    const downloaded = p.waitForEvent('download');
    await p.click('#downloadOpinion');
    const opinion = JSON.parse(await readFile(await (await downloaded).path(), 'utf8'));
    assert.deepEqual(opinion.review, reply);
    assert.equal(opinion.recording, id);
    await p.selectOption('#packetOther', '3');
    assert.equal(await p.inputValue('#captureReply'), '');
    assert.match(await p.inputValue('#captureDraft'), /Same seed/);
    await p.setViewportSize({ width: 360, height: 780 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.locator('#captureLinks button').last().click();
    await visible('[data-do="game-back"]');
    await hit('game-back');
    await hit('game-next');
    await p.waitForFunction(() => document.querySelector('#gameSeek').value === '1');
    await hit('game-focus:0');
    await hit('game-state');
    await visible('dialog pre');
    await hit('cancel');
    await hit('game-results');
    await visible('dialog table');
  });
  // Input reproduction drives new sessions. Screenshots and wall-time measurements are excluded.
  const summary = await reproduce({ ...opts, archive });
  assert.equal(summary.match, true);
  assert.equal(summary.checked, summary.equal);
  assert(summary.held > 0);
  console.log(
    'Cold reproduction matched',
    summary.checked,
    'active states and excluded',
    summary.held,
    'held frames.'
  );
  const changed = join(folder, 'modified.html');
  await writeFile(changed, (await readFile(opts.game, 'utf8')) + '\n');
  await assert.rejects(reproduce({ ...opts, game: changed, archive }), /hashes differ/);
  const alternate = await openGame({ ...opts, game: changed });
  assert.equal((await alternate.recordings()).length, 0);
  await assert.rejects(alternate.recording(id), /Invalid build/);
  const brief = await openGame({ ...opts, count: 1 });
  await brief.control({ action: 'start' });
  await brief.control({ action: 'pause' });
  await brief.wait();
  assert.equal(brief.report().status, 'paused');
  await brief.control({ action: 'stop' });
  await brief.wait();
  assert.equal(brief.report().status, 'stopped');
  await brief.close();
  assert.equal((await bridge.recordings()).length, 3);
  const file = join(archive, 'frame-00001.json');
  const invalid = JSON.parse(await readFile(file, 'utf8'));
  invalid.lanes[0].jpeg = 'invalid';
  await writeFile(file, JSON.stringify(invalid));
  await assert.rejects(a.view(1), /screen data/);
  console.log('Archive, stop, build separation and malformed frame checks passed.');
});
