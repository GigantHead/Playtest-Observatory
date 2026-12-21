// Simulated browser inputs only. Every check uses an isolated temporary data directory.
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sandbox, withPage } from './browser.mjs';
import { localReview } from '../web/engine/review.mjs';
import { playback } from '../web/engine/session.mjs';

await sandbox(async (dir, b) => {
  await withPage(join(dir, 'runs'), b, {}, async ({ p, hit, visible, fit, get }) => {
    await visible('#runState');
    const status = () => p.textContent('#runState');
    assert.equal(await status(), 'Paused');
    assert.equal(await p.locator('.wall canvas').count(), 9);
    await fit();
    await hit('toggle');
    await p.waitForFunction(() => Number(document.querySelector('#seek').value) > 5);
    await hit('toggle');
    assert.equal(await status(), 'Paused');
    await hit('focus:3');
    await visible('#rationale');
    await hit('next');
    await hit('latest');
    await visible('[data-do="back-log"]');
    await hit('back-log');
    await p.selectOption('#logKind', 'decision');
    await p.fill('#logSearch', 'E');
    await visible('#events button');
    await p.locator('#events button').first().click();
    await p.locator('[data-do^="before:"]').click();
    await visible('[data-do="return"]');
    assert.equal(await status(), 'Replay');
    await hit('return');
    assert.equal(await status(), 'Paused');
    await hit('unfocus');
    await hit('design');
    await p.selectOption('#build', 'double');
    await p.fill('#seconds', '12');
    await p.fill('#question', 'Unpublished draft');
    await p.fill('#audience', 'My internal goal');
    await p.locator('#rosterDetails summary').first().click();
    await p.check('#assign');
    await p.click('#specialists');
    await p.locator('#rosterEditor summary').click();
    await p.click('#copyTeam');
    const team = JSON.parse(await p.inputValue('#suggestion'));
    assert.equal(team.length, 9);
    assert.equal(team[0].job, 'retry');
    assert.doesNotMatch(await p.inputValue('#teamDraft'), /Unpublished|internal/);
    team[1].name = 'Seeker';
    await p.fill('#suggestion', JSON.stringify(team));
    await p.click('#acceptTeam');
    await hit('start-design');
    await visible('[data-do="focus:1"]');
    await p.selectOption('#speed', '8');
    await p.waitForFunction(() => document.querySelector('#runState')?.textContent === 'Complete');
    await hit('export');
    const download = p.waitForEvent('download');
    await hit('save-json');
    const dest = await download;
    const bytes = await readFile(await dest.path());
    const run = JSON.parse(bytes);
    assert(playback(run).verify(true));
    assert.equal(run.pilots[1].name, 'Seeker');
    assert.equal(run.pilots[2].controller, 'adapted');
    assert(run.events.some((e) => e.type === 'finding'));
    if (await p.locator('#popup').isVisible()) await hit('cancel');
    await hit('log');
    await p.selectOption('#logKind', 'crash');
    await p.selectOption('#logPilot', 'any');
    await p.fill('#logSearch', '');
    await p.locator('#events button').first().click();
    await p.locator('[data-do^="rescue:"]').click();
    await visible('#branchTime');
    // Simulate a click just after this frame's timestamp was established.
    await p.evaluate(() => {
      const original = window.requestAnimationFrame;
      const timestamp = performance.now() - 1;
      window.requestAnimationFrame = (callback) => original.call(window, () => callback(timestamp));
      try {
        document.querySelector('#branchPlay').click();
      } finally {
        window.requestAnimationFrame = original;
      }
    });
    await p.waitForFunction(
      () =>
        Number(document.querySelector('#branchTime').value) <
        Number(document.querySelector('#branchTime').max)
    );
    await visible('#beforeGame');
    await hit('cancel');
    await hit('view:results');
    await visible('.finding-card');
    await p.click('#auditButton');
    await visible('#auditSummary');
    await p.click('#factorDetails summary');
    await visible('#factorDetails table');
    await p.setViewportSize({ width: 320, height: 680 });
    await fit();
    await p.setViewportSize({ width: 1366, height: 768 });
    const saved = p.waitForEvent('download');
    await p.click('#auditDownload');
    const snap = JSON.parse(await readFile(await (await saved).path(), 'utf8'));
    assert.equal(snap.run, run.id);
    assert.equal(snap.total.n, run.events.filter((e) => e.type === 'decision').length);
    assert.equal(snap.dimensions[4].intent, 0);
    await p.selectOption('#auditContrast', 'relax');
    assert.equal(await p.locator('#auditSummary').count(), 0);
    await p.click('#auditButton');
    await visible('#auditSummary');
    assert.match(await p.innerText('#auditSummary'), /outside this run/);
    await fit();
    await hit('review');
    const draft = await p.inputValue('#draft');
    assert(draft.length <= 1000);
    assert.doesNotMatch(draft, /Unpublished|internal|Seeker|Fault/);
    await p.locator('#pasteBox summary').click();
    await p.fill('#reviewText', JSON.stringify(localReview(run)));
    await hit('import-review');
    await hit('keep-review');
    await p.waitForSelector('#popup', { state: 'hidden' });
    assert.equal((await get('review')).length, 1);
    await hit('view:library');
    await visible('#runList article');
    await p.locator('[data-do^="replay:"]').first().click();
    await visible('#runState');
    assert.equal(await status(), 'Replay');
    await hit('view:library');
    await p.setInputFiles('#import', { name: 'run.json', mimeType: 'application/json', buffer: bytes });
    await visible('#runState');
    assert.equal(await status(), 'Replay');
    await hit('view:library');
    await p.locator('[data-do^="forget:"]').first().click();
    await p.locator('[data-do^="remove:"]').first().click();
    await p.waitForSelector('#popup', { state: 'hidden' });
    assert.equal((await get('review')).length, 0);
    await hit('view:room');
    await hit('design');
    await hit('challenge-pair');
    await visible('#traitDetails[open] #trait-mastery0');
    assert.equal(await p.inputValue('#trait-mastery0'), '90');
    assert.equal(await p.inputValue('#trait-strategy0'), '90');
    assert.notEqual(await p.inputValue('#trait-mastery1'), await p.inputValue('#trait-strategy1'));
    assert.equal(await p.inputValue('#count'), '6');
    await hit('reset-design');
    await p.waitForFunction(() => document.querySelector('#count').value === '9');
    await p.fill('#count', '12');
    await hit('start-design');
    await visible('[data-do="focus:11"]');
    for (const [width, height] of [
      [1280, 720],
      [820, 920],
      [390, 844],
      [320, 640],
    ]) {
      await p.setViewportSize({ width, height });
      await fit();
      await hit('focus:0');
      await visible('#rationale');
      await fit();
      await hit('unfocus');
    }
    console.log(
      'Monitor, roster, seek, report, import, opinion, deletion, 12 lanes and mobile views passed.'
    );
  });

  await withPage(join(dir, 'responses'), b, {}, async ({ p, hit, visible, fit, get }) => {
    await visible('#runState');
    await hit('view:experiments');
    await p.selectOption('#blocks', '4');
    await p.selectOption('#buildB', 'standard');
    await hit('compare');
    await visible('#endpoint');
    assert.equal(await p.locator('.effect-plot .effect b').first().textContent(), '0 pp');
    await p.selectOption('#buildB', 'rush');
    await hit('compare');
    await visible('#endpoint');
    await p.selectOption('#endpoint', 'crystals');
    await p.selectOption('#probeProfile', 'explore');
    await p.selectOption('#probePanel', 'goals');
    await hit('scan');
    await visible('[data-do="use-probe:selected"]');
    assert.match(await p.innerText('#probeResults'), /explicit goals/);
    await p.selectOption('#probePanel', 'original');
    assert.equal(await p.textContent('#probeResults'), '');
    await hit('scan');
    await visible('[data-do="use-probe:selected"]');
    assert.match(await p.innerText('#probeResults'), /19855440/);
    await fit();
    await p.setViewportSize({ width: 390, height: 844 });
    await fit();
    await hit('use-probe:selected');
    await p.selectOption('#forecast', 'A');
    assert.equal(await p.inputValue('#humanSeed'), '19855440');
    assert(await p.isDisabled('#studyB'));
    await hit('hand-off');
    await fit();
    assert(await p.isHidden('#bar'));
    assert.doesNotMatch(await p.innerText('#main'), /Faster flight|Prefer A|19855440/);
    await p.selectOption('#preference', 'explore');
    await p.selectOption('#familiarity', '1');
    await p.check('#agree');
    await hit('instructions');
    await p.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
    for (let i = 0; i < 2; i++) {
      await hit('fly');
      await visible('#remaining');
      await fit();
      await hit('rest');
      const before = await p.textContent('#remaining');
      await p.clock.runFor(1200);
      assert.equal(before, await p.textContent('#remaining'));
      await hit('rest');
      await p.keyboard.down('w');
      await p.clock.runFor(400);
      await p.keyboard.up('w');
      await p.clock.runFor(25300);
      await visible('#enjoyment');
      await p.selectOption('#enjoyment', i ? '7' : '2');
      await p.selectOption('#challenge', i ? 'fit' : 'high');
      await hit('rate');
    }
    await p.selectOption('#humanPick', 'second');
    await p.selectOption('#reason', 'control');
    assert.equal((await get('rating')).length, 0);
    await hit('submit');
    await p.getByText('Response saved locally').waitFor();
    const [r] = await get('rating');
    assert.equal(r.choice, r.order[1]);
    assert.equal(r.outcomes[r.choice === 'A' ? 0 : 1].enjoyment, 7);
    assert.equal(r.selection.mode, 'selected');
    assert.equal(r.selection.example.seed, r.seed);
    assert.equal(r.prediction, 'A');
    await hit('leave');
    await hit('calibrate:0');
    await visible('#calibration table');
    await fit();
    await p.locator('details summary').last().click();
    await hit('erase-rating:' + r.file);
    await hit('delete-response:' + r.file);
    await p.getByText('No player responses collected').waitFor();
    await hit('hand-off');
    await hit('leave');
    await visible('#studyA');
    assert.equal((await get('rating')).length, 0);
    await p.check('#targetMode');
    await visible('#ranges');
    assert(await p.isHidden('#regularStudy'));
    await fit();
    await p.selectOption('#studyB', 'rush');
    await p.fill('#humanSeed', '3399');
    await hit('hand-off');
    await visible('#interest0');
    assert.equal(await p.inputValue('#interest0'), 'none');
    assert.doesNotMatch(
      await p.innerText('#main'),
      /3399|Faster flight|Primary min|Contrast min|target audiences/
    );
    await p.selectOption('#familiarity', '1');
    for (const [j, n] of [75, 25, 50, 100].entries()) await p.selectOption('#interest' + j, String(n));
    await p.check('#agree');
    await hit('instructions');
    for (let i = 0; i < 2; i++) {
      await hit('fly');
      await visible('#remaining');
      await p.clock.runFor(25300);
      await visible('#enjoyment');
      await hit('rate');
    }
    await p.selectOption('#humanPick', 'neither');
    await hit('submit');
    await p.getByText('Response saved locally').waitFor();
    const [answered] = await get('rating');
    assert.deepEqual(answered.traits.custom, [75, 25, 50, 100]);
    assert.deepEqual(answered.target.primary[1], [0, 25]);
    assert.equal(answered.choice, 'neither');
    await hit('leave');
    await visible('#audienceReport');
    await p.locator('.target-result summary').click();
    await fit();
    assert.equal(await p.inputValue('#humanSeed'), '3399');
    assert.match(await p.innerText('#audienceReport'), /needs at least one decisive/);
    await p.selectOption('#targetPreset', 'retry');
    await p.fill('#humanSeed', '88');
    await p.click('.reuse-plan');
    await p.waitForFunction(() => document.querySelector('#humanSeed').value === '3399');
    assert.equal(await p.inputValue('#primary11'), '25');
    await p.locator('details summary').last().click();
    await hit('erase-rating:' + answered.file);
    await hit('delete-response:' + answered.file);
    await p.getByText('No player responses collected').waitFor();
    assert.equal((await get('rating')).length, 0);
    console.log('Predeclared audience criteria, blind preferences, condition reuse and erasure passed.');
    await p.click('#flightExample');
    await visible('#flightClock');
    assert.equal(await p.locator('#flightComparison canvas').count(), 6);
    assert.match(await p.textContent('.opposition'), /Contrast .* Newcomer/);
    assert.equal(await p.inputValue('#flightTime'), '12');
    const scores = () => p.locator('.flight-card strong').allTextContents();
    assert.match(await p.locator('.flight-card').first().innerText(), /Dive .* target crystal/);
    for (const width of [370, 820, 1100, 1550]) {
      await p.setViewportSize({ width, height: 880 });
      await fit();
      for (const el of await p
        .locator('#pilotPreview .table-wrap, #flightComparison, #ranges .table-wrap')
        .all())
        assert(await el.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    }
    await p.click('#flightStep');
    assert.equal(await p.inputValue('#flightTime'), '13');
    await p.click('#flightPlay');
    await p.clock.runFor(600);
    await p.click('#flightPlay');
    assert(Number(await p.inputValue('#flightTime')) > 23);
    await p.locator('#flightTime').fill('750');
    assert.deepEqual(await scores(), ['5', '5', '0', '1', '5', '4']);
    assert(await p.isDisabled('#flightStep'));
    await p.locator('.jump-input').first().click();
    assert.equal(await p.inputValue('#flightTime'), '12');
    assert.deepEqual(await scores(), Array(6).fill('0'));
    await p.selectOption('#pilotSkill', '1');
    await p.selectOption('#flightSpeed', '4');
    await p.click('#flightPlay');
    await p.clock.runFor(6500);
    assert.match(await p.textContent('#flightPlay'), /Replay/);
    assert.deepEqual(await scores(), ['6', '6', '2', '0', '6', '5']);
    assert.equal((await get('rating')).length, 0);
    const downloadJson = async (selector) => {
      const event = p.waitForEvent('download');
      await p.click(selector);
      return JSON.parse(await readFile(await (await event).path(), 'utf8'));
    };
    await p.click('#scanProfiles');
    await visible('#gridAxis');
    const grid = await downloadJson('#exportGrid');
    assert.deepEqual(grid.results[1].counts, { A: 28, tie: 64, B: 8 });
    assert.match(await p.innerText('#gridExplanation'), /Retry tolerance 75/);
    await p.click('#watchEdge');
    assert.equal(await p.inputValue('#flightTime'), '67');
    await p.locator('#flightTime').fill('750');
    assert.deepEqual(await scores(), ['4', '1', '0', '1', '5', '4']);
    await p.selectOption('#gridAxis', '0-axis');
    assert(await p.isHidden('#flightComparison'));
    assert.match(await p.innerText('#gridExplanation'), /Precision challenge 75/);
    await p.click('.matched-panel>summary');
    await visible('#matchSize');
    assert.equal(await p.inputValue('#matchSize'), '3');
    assert.match(await p.innerText('#matchedCase'), /41 of 500/);
    await p.selectOption('#matchSize', '4');
    assert.match(await p.innerText('#matchedCase'), /10 of 100/);
    assert.equal(await p.locator('.matched-member').count(), 16);
    await p.click('#rerunMatched');
    await visible('#saveMatched');
    await p.click('#matchedTransfer summary');
    const retest = await downloadJson('#saveMatched');
    assert.equal(retest.courses.length, 24);
    assert.equal(retest.skill, '0');
    assert.equal(retest.arm, 'contrast');
    assert.equal(await p.locator('#matchedTransfer tbody tr').count(), 24);
    await p.setViewportSize({ width: 360, height: 780 });
    await fit();
    await p.locator('.grid-inspect[data-row="0"]').click();
    assert.equal(await p.locator('#watchEdge').count(), 0);
    assert.equal(await p.locator('#saveMatched').count(), 0);
    assert.equal((await get('rating')).length, 0);
    await p.setViewportSize({ width: 1280, height: 860 });
    console.log(
      'Full interest grid, paired changes, matched audience tables and fixed-group retests passed.'
    );
    const saved = await downloadJson('#savePlan');
    assert.equal(saved.target.hypothesis.metric, 'crystals');
    assert.deepEqual(Object.keys(saved).sort(), ['builds', 'schema', 'seed', 'target']);
    await p.selectOption('#pilotMetric', 'idleTicks');
    assert(await p.isHidden('#pilotPreview'));
    await p.fill('#humanSeed', '32');
    await p.uncheck('#testPilot');
    await p.setInputFiles('#planFile', {
      name: 'plan.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(saved)),
    });
    await p.waitForFunction(() => document.querySelector('#humanSeed')?.value === '127');
    assert(await p.isChecked('#testPilot'));
    assert.equal(await p.inputValue('#pilotMetric'), 'crystals');
    await p.click('#previewPlan');
    await p.click('#watchFlights');
    await p.clock.runFor(500);
    assert(Number(await p.inputValue('#flightTime')) > 0);
    await hit('hand-off');
    await visible('#interest0');
    assert.equal(await p.locator('#flightComparison').count(), 0);
    const masked = async () =>
      assert.doesNotMatch(
        await p.innerText('#main'),
        /127|Original course|Faster flight|Midpoint|Pick A|Pick B|Primary only|Contrast|Trajectory search/
      );
    await masked();
    await p.selectOption('#familiarity', '0');
    for (const [j, n] of [75, 75, 50, 50].entries()) await p.selectOption('#interest' + j, String(n));
    await p.check('#agree');
    await hit('instructions');
    await masked();
    for (let i = 0; i < 2; i++) {
      await hit('fly');
      await visible('#remaining');
      await p.clock.runFor(25300);
      await visible('#enjoyment');
      await masked();
      await hit('rate');
    }
    await p.selectOption('#humanPick', 'first');
    assert.equal((await get('rating')).length, 0);
    await hit('submit');
    await p.getByText('Response saved locally').waitFor();
    const [checked] = await get('rating');
    assert.equal(checked.choice, checked.order[0]);
    assert.deepEqual(checked.forecast, {
      version: 1,
      arm: 'contrast',
      matched: [0, 1],
      neutral: [5, 4],
      prediction: 'B',
      control: 'A',
    });
    await hit('leave');
    await p.click('#transferReport>summary');
    await p.click('#transferReport details>summary');
    await p.setViewportSize({ width: 370, height: 840 });
    await fit();
    assert.match(await p.innerText('#transferReport'), /They disagreed 1/);
    const report = await downloadJson('.save-transfer');
    assert.equal(report.groups.contrast.pilot.matchedWins, Number(checked.choice === 'B'));
    assert.equal(report.groups.contrast.pilot.split, 1);
    assert(!JSON.stringify(report).includes(checked.participant));
    assert(!JSON.stringify(report).includes(checked.file));
    await p.click('.fresh-course');
    await p.waitForFunction(() => document.querySelector('#humanSeed')?.value !== '127');
    assert.equal(await p.inputValue('#studyB'), 'rush');
    assert.equal(await p.inputValue('#contrastSign'), 'higher');
    await p.locator('details summary').last().click();
    await hit('erase-rating:' + checked.file);
    await hit('delete-response:' + checked.file);
    await p.getByText('No player responses collected').waitFor();
    assert.equal(await p.locator('#transferReport').count(), 0);
    assert.equal((await get('rating')).length, 0);
    console.log(
      'Paired simulation, save and restore, hidden predictions, export, new seed and erasure passed.'
    );
    console.log(
      'Sham and real pairs, selected course, masked play, pause, choice mapping, calibration and withdrawal passed.'
    );
  });
});
