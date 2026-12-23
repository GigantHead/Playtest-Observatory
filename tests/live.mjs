import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sandbox, withPage } from './browser.mjs';
import { openGame, archivedGame } from '../lib/bridge.mjs';
import { serve } from '../server.mjs';
import { reproduce } from '../tools/reproduce.mjs';
import { runCohort } from '../tools/cohort.mjs';
import { summarizeGroup } from '../web/engine/cohort.mjs';
import { matchReports } from '../web/engine/matched.mjs';
import { response, linkStudy } from '../web/engine/fieldwork.mjs';

async function download(p, click, name) {
  const [event] = await Promise.all([p.waitForEvent('download'), click()]);
  await event.saveAs(name);
  return readFile(name, 'utf8');
}
const click = (p, cmd) =>
  p
    .locator('[data-cmd="' + cmd + '"]:visible')
    .first()
    .click();
await sandbox(async (folder, b) => {
  const opts = {
    game: 'examples/garden.html',
    pilot: 'examples/garden-personas.mjs',
    runs: join(folder, 'games'),
    fast: true,
  };
  const root = join(folder, 'records');
  const bridge = await openGame(opts);
  const output = (key) => join(folder, key);
  let id;
  const demo = await serve({ demo: true, dir: root });
  try {
    const p = await b.newPage();
    await p.goto(demo.origin);
    await p.locator('.persona-link').click();
    await p.waitForSelector('#startMix');
    assert.equal(await p.locator('.member').count(), 24);
    await p.close();
  } finally {
    await demo.close();
  }
  await withPage(root, b, { bridge }, async ({ p, visible, fit, get, server }) => {
    const go = (key) => click(p, key);
    const ready = async (state) =>
      p.waitForFunction((x) => document.querySelector('#phase')?.innerText === x, state, {
        timeout: 55000,
      });
    await visible('#startMix');
    assert.equal(await p.locator('.pick').count(), 9);
    for (const [width, height] of [
      [320, 640],
      [393, 824],
      [768, 1024],
      [960, 688],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await fit();
    }
    await go('clear');
    assert(await p.locator('#startMix').isDisabled());
    await go('details:2');
    await go('alone:2');
    await p.locator('#count').selectOption('3');
    await p.locator('#shift-0').focus();
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.locator('#out-shift-0').textContent(), '+1');
    await p.locator('#tier-0').fill('0');
    await p.locator('#tier-1').fill('0');
    await p.locator('#steps').selectOption('77');
    const config = JSON.parse(await download(p, () => go('save-mix'), output('mix.json'))).config;
    assert.equal(config.count, 3);
    assert.equal(config.weights[2], 1);
    assert.equal(config.bias[0], 1);
    await go('reset-mix');
    await p.locator('#loadMix').setInputFiles(output('mix.json'));
    await p.waitForFunction(() => document.querySelectorAll('.pick').length === 3);
    await go('start');
    await visible('.capture');
    await go('pause');
    await ready('Paused');
    const first = await get('live');
    assert.equal(first.frame.lanes.length, 3);
    assert(first.frame.lanes.every((l) => l.mind && l.name === 'Fizz'));
    assert(first.manifest.personas.lanes.every((l) => l.tier === 'Practiced'));
    await go('step');
    await p.waitForFunction((x) => +document.querySelector('#scrub').value === x + 1, first.latest);
    await go('watch:2');
    await go('zoom:2');
    assert.equal(await p.locator('.capture').count(), 1);
    await go('side:numbers');
    await go('raw');
    await visible('dialog pre');
    await go('close');
    await go('side:changes');
    await visible('.change');
    await go('side:profile');
    await go('model');
    await visible('#dialogname');
    await go('close');
    await go('unzoom');
    await go('resume');
    await ready('Complete');
    const report = await get('live/report');
    id = report.manifest.id;
    assert.equal(report.steps, 77);
    assert(report.history.some((f) => f.lanes.some((l) => l.mind.visits === 2)));
    assert(!JSON.stringify(report).includes(folder));
    await go('prev');
    await ready('Review');
    await go('latest');
    await ready('Complete');
    for (const [width, height] of [
      [320, 640],
      [768, 1024],
      [1050, 700],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await fit();
    }
    await go('ledger');
    await p.locator('#filterType').selectOption('choice');
    await visible('#lines .entry');
    assert.match(await download(p, () => go('log-csv'), output('filter.csv')), /retryChoice/);
    await p.locator('#lines .entry').first().click();
    await ready('Review');
    await go('latest');
    await go('results');
    assert.match(await download(p, () => go('csv'), output('steps.csv')), /simulated/);
    const json = JSON.parse(await download(p, () => go('export'), output('export.json')));
    assert.equal(json.source, 'simulation');
    assert.equal(json.summary.rows.length, 3);
    await go('feedback');
    await download(p, () => go('sheet'), output('survey.html'));
    const sheet = await b.newPage({ viewport: { width: 365, height: 760 } });
    const issues = [];
    sheet.on('pageerror', (e) => issues.push(e.message));
    sheet.on('request', (req) => {
      if (!req.url().startsWith('file:')) issues.push(req.url());
    });
    await sheet.goto(pathToFileURL(output('survey.html')).href);
    await sheet.click('#begin');
    assert(await sheet.isVisible('#pre'));
    await sheet.check('#agree');
    for (const [key, val] of Object.entries({ goal: 'progress', experience: 'new' }))
      await sheet.selectOption('#' + key, val);
    await sheet.click('#begin');
    await sheet.click('#played');
    for (const [key, val] of Object.entries({
      enjoyment: '6',
      frustration: '4',
      again: 'no',
      intent: 'yes',
      reason: 'time',
    }))
      await sheet.selectOption('#' + key, val);
    const raw = JSON.parse(await download(sheet, () => sheet.click('#save'), output('first.json')));
    assert.deepEqual(raw, response(raw, linkStudy(report.manifest)));
    await sheet.reload();
    await sheet.setInputFiles('#prior', output('first.json'));
    await sheet.waitForSelector('#later');
    await sheet.check('#confirm');
    await sheet.selectOption('#week', 'yes');
    const follow = JSON.parse(await download(sheet, () => sheet.click('#finish'), output('week.json')));
    assert.equal(follow.token, raw.token);
    assert.equal(follow.week, 'yes');
    await sheet.close();
    assert.deepEqual(issues, []);
    await p.setInputFiles('#answers', [output('first.json'), output('week.json')]);
    await p.waitForFunction(() => document.querySelector('#feedbackBody').innerText.includes('6 / 7'));
    const all = JSON.parse(await download(p, () => go('save-feedback'), output('all.json')));
    assert.deepEqual(all.responses, [follow]);
    await p.locator('#experienceFilter').selectOption('expert');
    assert.match(await p.locator('#feedbackBody').textContent(), /0 ratings/);
    await p.locator('#experienceFilter').selectOption('new');
    assert.match(await p.locator('#feedbackBody').textContent(), /6 \/ 7/);
    await p.locator('#feedbackBody').first().scrollIntoViewIfNeeded();
    await fit();
    await p.locator('summary').first().click();
    await go('withdraw');
    assert(await p.locator('[data-cmd="save-feedback"]').isDisabled());
    await go('results');
    await go('opposite');
    await ready('Complete');
    const ctl = await get('live/report');
    assert.equal(ctl.manifest.personas.config.adapt, false);
    const cmp = matchReports(report, ctl);
    assert.equal(cmp.rows.length, 3);
    await go('results');
    await go('find-match');
    await visible('[data-cmd="compare-csv"]');
    await go('recordings');
    await p.locator('dialog [data-cmd="recording:' + id + '"]').click();
    await ready('Recording');
    await go('playback');
    await p.waitForFunction(() => +document.querySelector('#scrub').value < 77);
    await go('latest');
    await go('home');
    await ready('Complete');
    await p.goto(server.origin + '/live.html?recording=' + id + '&step=23&screen=3');
    await ready('Review');
    assert.equal(await p.locator('#scrub').inputValue(), '23');
    assert.equal(await p.locator('.screen.selected').getAttribute('data-slot'), '2');
    await go('home');
    await ready('Complete');
    const batch = await runCohort({
      ...opts,
      runs: join(folder, 'cohort'),
      mix: output('mix.json'),
      matched: true,
    });
    assert.equal(batch.result.profiles, 3);
    const compact = JSON.parse(await readFile(join(batch.folder, 'group-00001.json'), 'utf8'));
    const standard = summarizeGroup(report, ctl);
    assert.deepEqual(compact.rows, JSON.parse(JSON.stringify(standard.rows)));
    assert.deepEqual(compact.pairs, standard.pairs);
    await go('mixer');
    await go('start');
    await ready('Live');
    await go('stop');
    await go('finish-now');
    await ready('Finished early');
    assert.equal((await get('live/report')).status, 'stopped');
    await go('pools');
    await visible('#runPool');
    await go('both-modes');
    await go('confirm-both');
    await visible('#studyStatus [data-cmd="stop-pool"]');
    await go('stop-pool');
    await go('confirm-stop');
    await p.waitForFunction(() =>
      document.querySelector('#studyStatus').innerText.includes('Study stopped')
    );
    await go('both-modes');
    await go('confirm-both');
    await p.waitForFunction(() => document.querySelector('.pooltable'), null, { timeout: 50000 });
    await p.locator('#breakdown').selectOption('bySkill');
    await visible('.pooltable');
    assert.match(await p.locator('.pooltable').textContent(), /Practiced/);
    assert.match(await download(p, () => go('pool-csv'), output('pool.csv')), /byGoal/);
    const compactView = JSON.parse(await download(p, () => go('pool-json'), output('pool.json')));
    assert.equal(compactView.profiles, 3);
    assert.equal(compactView.matched.eligible, cmp.eligible);
    for (const width of [320, 393, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 784 });
      await fit();
    }
    const idStudy = await p.locator('#pastPools').inputValue();
    await go('pool-feedback');
    assert.match(await p.locator('.sheet-head').textContent(), /Adaptive cohort/);
    const cohortForm = await download(p, () => go('sheet'), output('study.html'));
    assert(cohortForm.includes(idStudy));
    assert(!cohortForm.includes(report.manifest.id));
    await go('pools');
    await visible('.pooltable');
    await go('copy-pool');
    await visible('#startMix');
    assert.equal(await p.locator('.pick').count(), 3);
    console.log(
      'Custom audience, live controls, reports, questionnaire, matched control and history passed.'
    );
  });
  const result = await reproduce({ ...opts, archive: join(opts.runs, id) });
  assert(result.match);
  const archive = await archivedGame(join(opts.runs, id));
  await withPage(root, b, { bridge: archive }, async ({ p, visible }) => {
    await visible('.capture');
    assert.equal(await p.locator('#phase').innerText(), 'Recording');
    await click(p, 'results');
    await visible('table');
    assert.equal(await p.locator('[data-cmd="start"]').count(), 0);
  });
  console.log('Verified a cold input replay and a viewer-only archive.');
});
