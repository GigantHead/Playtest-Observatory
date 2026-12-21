import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { sandbox, withPage } from './browser.mjs';
import { pairedGames } from '../lib/paired-games.mjs';
import { crossing } from '../tools/garden-pair.mjs';

await sandbox(async (folder, b) => {
  const against = await crossing(join(folder, 'crossing.html'));
  assert.equal(await crossing(against), against);
  const dir = join(folder, 'store');
  const opts = {
    game: 'examples/garden.html',
    against,
    pilot: 'examples/garden.mjs',
    seed: 1,
    runs: join(folder, 'saved'),
    fast: true,
  };
  const bridge = await pairedGames(opts);
  let complete;
  await withPage(dir, b, { bridge }, async ({ p, hit, visible, fit, get, server }) => {
    const at = async (n) =>
      p.waitForFunction(
        (t) => document.querySelector('#pairPosition').textContent.startsWith(t + ' / '),
        n
      );
    const download = async (selector) => {
      const saved = p.waitForEvent('download');
      await p.click(selector);
      return readFile(await (await saved).path(), 'utf8');
    };
    await visible('[data-do="pair-control:start"]');
    assert.equal((await get('live')).frame, null);
    assert.equal((await get('info')).game.paired, true);
    await hit('pair-control:start');
    await hit('pair-control:pause');
    await visible('[data-do="pair-control:step"]');
    const paused = await get('live/report');
    assert.equal(paused.status, 'paused');
    assert.equal(paused.pairs.length, 9);
    assert.equal(await p.locator('.pair-tile img').count(), 18);
    await p.waitForFunction(() =>
      [...document.querySelectorAll('.pair-tile img')].every((i) => i.naturalWidth > 0)
    );
    await fit();
    await hit('pair-control:step');
    await at(paused.steps + 1);
    await hit('pair-control:resume');
    await p.waitForFunction(
      () => document.querySelector('#pairStatus').textContent === 'Complete',
      undefined,
      { timeout: 90000 }
    );
    const r = await get('live/report');
    complete = r;
    assert.equal(r.status, 'complete');
    assert.equal(r.steps, 50);
    assert.equal(r.sameBuild, false);
    assert.equal(r.sources.length, 2);
    assert.notEqual(r.sources[0].id, r.sources[1].id);
    assert.equal(r.sources[0].policyHash, r.sources[1].policyHash);
    assert.deepEqual(
      r.pairs.map((p) => p.last.map((x) => x.step)),
      [
        [22, 22],
        [24, 22],
        [22, 20],
        [42, 36],
        [50, 34],
        [48, 20],
        [40, 36],
        [48, 34],
        [46, 42],
      ]
    );
    assert(
      r.pairs.every((p) =>
        p.last.every((l) => l.metrics.delivered === 1 && l.metrics.bumps === 0 && l.status === 'won')
      )
    );
    assert.deepEqual(r.pairs[5].first, {
      state: 0,
      input: 1,
      metrics: 3,
      events: 3,
      outcome: 20,
      alerts: null,
      clock: null,
      explanation: 13,
    });
    assert.equal(r.pairs[5].shared, 21);
    assert.equal(r.groups.length, 3);
    assert.deepEqual(
      r.groups.map((g) => Math.round(g.metrics.find((k) => k.key === 'steps').delta * 3)),
      [-4, -50, -22]
    );
    assert.doesNotMatch(JSON.stringify(r), /"terrain"|"jpeg"|"plan"/);
    assert.equal(await p.locator('#pairRows tr').count(), 9);
    assert.equal(await p.locator('#pairMeans tr').count(), 3);
    await p.selectOption('#pairTrack', { label: 'steps' });
    assert.equal(await p.locator('#pairMetric option:checked').textContent(), 'steps');
    await p.selectOption('#pairMetric', { label: 'flowers' });
    assert.equal(await p.locator('#pairTrack option:checked').textContent(), 'flowers');
    await p.locator('#pairSeek').fill('19');
    await at(19);
    await hit('pair-focus:5');
    await visible('#gameA img');
    await at(19);
    assert.match(await p.innerText('#pairRole'), /Mailbox first.+21 shared/);
    assert.equal(await p.inputValue('#pairPilot'), '5');
    assert.match(await p.innerText('#gameA'), /flowers 0/);
    assert.match(await p.innerText('#gameB'), /flowers 3/);
    await hit('pair-jump:metrics');
    await at(3);
    assert.match(await p.innerText('#gameA .side-input'), /ArrowUp/);
    assert.match(await p.innerText('#gameB .side-input'), /ArrowRight/);
    await hit('pair-detail');
    await visible('.pair-inspect');
    assert.equal(await p.locator('.pair-inspect pre').count(), 2);
    assert.match(await p.innerText('.pair-inspect'), /picked/);
    await hit('cancel');
    await hit('pair-log');
    await visible('.trace-item');
    assert.equal(await p.locator('.trace-item').count(), 20);
    assert.equal(await p.locator('#traceChart polyline').count(), 2);
    await p.click('#traceNext');
    assert.match(await p.innerText('#traceCount'), /21.+40 of 49/);
    await p.selectOption('#traceFilter', 'single');
    assert.match(await p.innerText('#traceCount'), /of 28/);
    await p.selectOption('#traceFilter', 'events');
    await p.fill('#traceSearch', 'nonsense');
    assert.match(await p.innerText('#traceCount'), /No match/);
    await p.fill('#traceSearch', 'PICKED');
    await p.locator('[data-step="14"]').click();
    await at(14);
    await hit('pair-last');
    await at(50);
    assert.match(await p.innerText('#pairChanged'), /held/);
    await hit('pair-replay');
    await p.waitForFunction(() => Number(document.querySelector('#pairSeek').value) < 10);
    await hit('pair-replay');
    await hit('pair-wall');
    await visible('.pair-tile');
    await fit();
    await p.setViewportSize({ width: 340, height: 770 });
    await fit();
    await p.selectOption('#pairPilot', '0');
    await visible('#gameA img');
    await fit();
    await hit('pair-log');
    await visible('.trace-item');
    await p.selectOption('#tracePilot', '5');
    await p.waitForFunction(() => document.querySelector('#traceTime').textContent.includes('Mailbox'));
    assert(await p.locator('.dialog-body').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    await hit('cancel');
    await hit('pair-export');
    await visible('#pairDownload');
    const summary = JSON.parse(await download('#pairDownload'));
    assert.deepEqual(summary, r);
    const csv = await download('#pairDownloadCSV');
    assert.match(csv, /"first_events"/);
    assert.match(csv, /"steps","48","20","-28"/);
    assert.equal(csv.trim().split('\n').length, 37);
    await hit('cancel');
    assert.equal((await get('live/trace?lane=5')).rows.length, 49);
    for (const request of [
      'live?at=-1',
      'live?lane=10',
      'live/trace',
      'live/trace?lane=-1',
      'live/trace?lane=30',
    ]) {
      assert.equal((await fetch(server.origin + '/api/' + request)).status, 400);
    }
    console.log('Garden comparison complete. Nine matched pilot pairs, 351 and 275 active samples.');
  });
  const [archive, second] = complete.sources.map((s) => join(opts.runs, s.id));
  const saved = await pairedGames({ archive, against: second });
  assert.deepEqual(saved.report().pairs, complete.pairs);
  assert.deepEqual(saved.report().groups, complete.groups);
  await withPage(dir, b, { bridge: saved }, async ({ p, hit, visible, fit }) => {
    await visible('#pairedWall .pair-tile');
    assert.equal(await p.innerText('#pairPosition'), '0 / 50');
    assert.equal(await p.locator('#pairControls button').count(), 0);
    await hit('pair-pilot:5');
    await visible('#gameB img');
    await hit('pair-jump:outcome');
    await p.waitForFunction(() => document.querySelector('#pairPosition').textContent === '20 / 50');
    assert.equal(await p.innerText('#gameB .side-state'), 'won');
    await hit('pair-next');
    await p.waitForFunction(() => document.querySelector('#pairPosition').textContent === '21 / 50');
    assert.match(await p.textContent('#gameB .side-state'), /held/);
    await fit();
  });
  const same = await pairedGames({ ...opts, count: 1, against: opts.game });
  try {
    same.control({ action: 'start' });
    same.control({ action: 'pause' });
    await same.wait();
    assert.equal(same.report().steps, 0);
    same.control({ action: 'stop' });
    await same.wait();
    assert.equal(same.report().status, 'stopped');
    const firstId = same.report().id;
    same.control({ action: 'start' });
    await same.wait();
    const r = same.report();
    assert.notEqual(firstId, r.id);
    assert.equal(r.status, 'complete');
    assert.equal(r.sameBuild, true);
    assert.equal(r.pairs[0].shared, 23);
    assert.equal(r.pairs[0].differing, 0);
    assert.equal(same.trace(0).rows.length, 23);
  } finally {
    await same.close();
  }
  await writeFile(against, 'different file');
  await assert.rejects(crossing(against), /EEXIST/);
  bridge.control({ action: 'start' });
  await bridge.wait();
  assert.equal(bridge.report().status, 'error');
  assert.match(bridge.report().problem, /changed/);
  assert.equal(bridge.report().pairs.length, 0);
  await bridge.close();
  console.log(
    'Replay, early stop, restart, independent identical builds and changed-file detection passed.'
  );
});
