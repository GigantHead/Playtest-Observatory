/* Browser checks for both source and single-file variants. No game, network or player data. */
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { bundle } from './bundle.mjs';

const base = dirname(fileURLToPath(import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'gauntlet-cards-'));
const issues = [];
const suite = async (browser, file, detailed) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    offline: true,
    acceptDownloads: true,
  });
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 180));
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) issues.push('Unexpected network access ' + r.url().slice(0, 78));
  });
  await page.goto(pathToFileURL(file).href);
  const cards = await page.evaluate(async () => {
    await document.fonts.ready;
    return CARDS.map((c) => ({ slug: c.slug, id: c.id, name: c.name, title: c.title, area: c.area }));
  });
  const expectText = async (sel, part) => {
    const val = await page.locator(sel).innerText();
    assert.ok(val.includes(part), sel + ' did not contain ' + part + ' in ' + val.slice(0, 98));
  };
  const action = (k) => page.locator('[data-act="' + k + '"]').click();
  const go = async (h) => {
    await page.evaluate(async (path) => {
      if (window.location.hash === '#' + path) return;
      await new Promise((resolve) => {
        window.addEventListener('hashchange', () => resolve(), { once: true });
        location.hash = path;
      });
    }, h);
  };
  const get = async (type) => {
    const promise = page.waitForEvent('download');
    await action(type);
    const d = await promise;
    const data = await readFile(await d.path(), 'utf8');
    await d.delete();
    return type === 'csv' ? data : JSON.parse(data);
  };
  assert.equal(cards.length, 24);
  assert.equal(await page.locator('.tile').count(), 24);
  await page.evaluate(async () =>
    Promise.all([...document.querySelectorAll('img')].map((i) => i.decode()))
  );
  for (const area of [...new Set(cards.map((c) => c.area)), 'All']) {
    await page.locator('[data-filter="' + area + '"]').click();
    assert.equal(
      await page.locator('.tile').count(),
      cards.filter((c) => area === 'All' || area === c.area).length
    );
  }
  for (const [query, n] of [
    ['COD', 6],
    ['souls', 2],
    ['skill tree', 4],
    ['rogue-lite', 3],
    ['speedrun', 1],
    ['isometric', 5],
  ]) {
    await page.fill('#query', query);
    assert.equal(await page.locator('.tile[data-id="' + n + '"]').count(), 1);
  }
  await page.fill('#query', 'no such question 339991');
  await action('clear');
  await page.locator('.tile[data-id="1"]').click();
  await page.locator('#face').waitFor();
  await action('flip');
  assert.equal(await page.locator('.card-face.reverse').count(), 1);
  await page.keyboard.press('f');
  assert.equal(await page.locator('.card-face.reverse').count(), 0);
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('a[href="#card/coach/test"]');
  await expectText('.story h1', 'Moss');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('a[href="#card/speedrunner/test"]');
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('#print .card-face').count(), 2);
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('#print .card-face').count(), 0);
  await go('compare/duelist/lorekeeper');
  await page.selectOption('[data-slot="1"]', 'lorekeeper');
  await page.waitForSelector('.comparison a[href="#plan/duelist/coverage"]');
  await page.waitForFunction(() => document.querySelector('[data-slot="2"]').value === 'duelist');
  await go('plan/duelist/poll/2');
  await page.fill('#size', '1000');
  await page.fill('#repeats', '3');
  let p = await get('json');
  assert.equal(p.pairs.length, 3000);
  assert.deepEqual(p.counts, [17, 48, 63, 321, 112, 439]);
  await page.selectOption('#allocation', 'bootstrap');
  p = await get('json');
  assert.equal(
    p.bootstrap.weights.reduce((a, b) => a + b, 0),
    526
  );
  assert.equal((await get('csv')).trim().split('\r\n').length, 3001);
  await page.fill('#repeats', '');
  assert.ok(await page.isDisabled('button[data-act="json"]'));
  await page.fill('#repeats', '1');
  await go('plan/duelist/deck');
  assert.equal(await page.inputValue('#allocation'), 'quota');
  await page.fill('#size', '216');
  assert.ok((await get('json')).counts.every((n) => n === 1));
  await go('plan/duelist/custom');
  await page.fill('#context', '=1+1 synthetic');
  await page.locator('#inputSource details:has(#paste) summary').click();
  await page.fill('#paste', '2,1\n0,0');
  await action('paste');
  assert.ok(await page.isDisabled('button[data-act="json"]'));
  await page.fill('#paste', '5,1,0\n0,1,0\n0,0,3');
  await action('paste');
  await page.selectOption('#player', 'outfitter');
  await page.waitForSelector('a[href="#card/outfitter/test"]');
  await page.fill('[data-cell="5"]', '10');
  await page.fill('#size', '200');
  p = await get('json');
  assert.deepEqual(p.counts.filter(Boolean), [50, 10, 10, 30, 100]);
  assert.ok((await get('csv')).includes('"\'=1+1 synthetic'));
  await page.fill('#context', '<svg onload="throw 1">');
  await go('plan/duelist/custom');
  assert.equal(await page.inputValue('#context'), '<svg onload="throw 1">');
  await action('zero');
  assert.equal((await get('json')).source.total, 10);
  await go('plan/coach/survey');
  for (const [threshold, size] of [
    [65, 38],
    [75, 12],
    [85, 6],
  ]) {
    await page.selectOption('#threshold', String(threshold));
    await expectText('#inputSource h3', size + ' of 332');
  }
  await go('plan/audience/title');
  for (const field of ['items', 'motives'])
    for (let i = 0; i < 5; i++) {
      await page.selectOption('#pairKey', field);
      await page.selectOption('#titleId', String(i));
      const d = await get('json');
      assert.equal(d.source.total, [135, 159, 46, 114, 440][i]);
      assert.deepEqual(d.briefs, []);
      assert.ok(d.source.entries[0].key.startsWith('title/' + (i + 1) + '/' + field));
    }
  await go('plan/outfitter/ask');
  assert.equal(await page.inputValue('#context'), '');
  assert.ok(await page.isDisabled('[data-act="respond"]'));
  await page.fill('#context', 'RPG decision · synthetic check');
  const open = async () => {
    await action('respond');
    assert.equal(new URL(page.url()).hash, '#questions');
    assert.ok(!(await page.title()).includes('Outfitter'));
    assert.equal(await page.locator('dialog .card-face, dialog img').count(), 0);
  };
  const send = async (a, b) => {
    await open();
    await page.click('.begin-q');
    assert.equal(await page.locator('dialog input:checked').count(), 0);
    await page.check('dialog [name=action][value="' + a + '"]');
    await page.check('dialog [name=setting][value="' + b + '"]');
    await page.click('dialog button[type=submit]');
    await page.click('dialog .cancel-q');
    await page.waitForFunction(() => !document.querySelector('.question-window'));
  };
  await open();
  await page.click('dialog .cancel-q');
  await page.waitForFunction(() => !document.querySelector('.question-window'));
  await expectText('.tally-line', '0 of 0');
  await send(4, 3);
  assert.ok(await page.isDisabled('[data-act=json]'));
  await send(1, 2);
  await send(2, 0);
  await send(1, 2);
  await send(3, 0);
  await expectText('.tally-line', '3 of 5');
  assert.ok(await page.locator('#context').evaluate((e) => e.readOnly));
  const survey = await get('save-counts');
  assert.equal(survey.included, 3);
  assert.equal(survey.unsure, 1);
  assert.equal(survey.other, 1);
  assert.equal(survey.counts[1][2], 2);
  await page.fill('#size', '300');
  assert.deepEqual((await get('json')).counts, [0, 0, 0, 0, 0, 200, 100, 0, 0]);
  await go('plan/outfitter/shift');
  assert.equal(await page.inputValue('#context'), '');
  await page.fill('#context', 'Same game · new exercise');
  const twoSteps = async (a, b) => {
    await open();
    await page.click('.begin-q');
    assert.equal(await page.locator('dialog fieldset').count(), 1);
    assert.equal(await page.locator('dialog [name=setting]').count(), 0);
    await page.check('dialog [name=action][value="' + a + '"]');
    await page.click('dialog button[type=submit]');
    await expectText('dialog legend', 'undone at any time');
    assert.equal(await page.locator('dialog input:checked').count(), 0);
    if (b !== null) {
      await page.check('dialog [name=setting][value="' + b + '"]');
      await page.click('dialog button[type=submit]');
    }
    await page.click('dialog .cancel-q');
    await page.waitForFunction(() => !document.querySelector('.question-window'));
  };
  await twoSteps(1, null);
  await expectText('.tally-line', '0 of 0');
  await twoSteps(0, 1);
  await twoSteps(1, 1);
  await twoSteps(4, 2);
  await expectText('.switch-result', '1 of 2 switched');
  assert.equal((await get('save-counts')).mode, 'shift');
  const moving = await get('json');
  assert.deepEqual(moving.counts, [0, 150, 0, 0, 150, 0, 0, 0, 0]);
  assert.equal(moving.source.entries[1].setting, 'Specialist');
  await go('plan/outfitter/ask');
  await expectText('.tally-line', '3 of 5');
  await go('plan/duelist/ask');
  await expectText('.tally-line', '0 of 0');
  await go('plan/outfitter/ask');
  await expectText('.tally-line', '3 of 5');
  page.once('dialog', (d) => d.dismiss());
  await action('clear-counts');
  await expectText('.tally-line', '3 of 5');
  page.once('dialog', (d) => d.accept());
  await action('clear-counts');
  await expectText('.tally-line', '0 of 0');
  await go('research/enjoyment');
  await page.selectOption('#xp-pair', '1');
  await page.selectOption('#xp-target', '3');
  await expectText('#xp-result', '377 of 619');
  assert.ok(
    await page
      .locator('a[href^="https:"]')
      .evaluateAll((as) => as.every((a) => a.rel.includes('noreferrer') && a.target === '_blank'))
  );
  await go('research/sessions');
  await expectText('#report-results', '32 sessions');
  await page.selectOption('#report-word', 'frustration');
  await expectText('#report-results', '0.9% more error');
  await page.selectOption('#report-penalty', '0.2');
  await expectText('#report-results', '0.7% more error');
  await go('research/fork');
  await page.click('a[href="#plan/duelist/poll/2"]');
  await page.waitForSelector('#question');
  assert.equal(await page.inputValue('#question'), '2');
  await page.reload();
  assert.equal(await page.inputValue('#context'), '');
  assert.equal(await page.evaluate(() => window.localStorage.length + window.sessionStorage.length), 0);

  if (detailed) {
    for (const width of [320, 393, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width >= 768 ? 960 : 780 });
      await page.evaluate(() => document.fonts.ready);
      const bad = await page.evaluate(async (width) => {
        const failures = [];
        const h = async (path) => {
          if (window.location.hash !== '#' + path)
            await new Promise((resolve) => {
              window.addEventListener('hashchange', () => resolve(), { once: true });
              location.hash = path;
            });
          if (document.documentElement.scrollWidth > innerWidth + 2)
            failures.push([path, 'width', document.documentElement.scrollWidth]);
        };
        const box = (e) => e.getBoundingClientRect();
        const check = (face, back) => {
          const body = document.querySelector('.card-face');
          if (!body) {
            failures.push([face, 'missing card']);
            return;
          }
          const gap = back
            ? box(body.querySelector('.rev-ask')).top - box(body.querySelector('.rev-dial')).bottom
            : box(body.querySelector('.card-foot')).top - box(body.querySelector('.traits')).bottom;
          if (
            gap < 0 ||
            body.scrollHeight > body.clientHeight + 2 ||
            body.scrollWidth > body.clientWidth + 2
          )
            failures.push([
              face,
              back ? 'back' : 'front',
              gap,
              body.scrollHeight - body.clientHeight,
              body.scrollWidth - body.clientWidth,
            ]);
          for (const item of body.querySelectorAll(
            'dd,.voice,.identity h2,.rev-ask p,.rev-dial b,.rev-name h2'
          )) {
            const r = box(item),
              p = box(body);
            if (
              r.left < p.left - 2 ||
              r.right > p.right + 2 ||
              r.bottom > p.bottom + 2 ||
              r.width + 2 < item.scrollWidth
            )
              failures.push([face, 'overfull text', item.innerText.slice(0, 44)]);
          }
        };
        await h('cards');
        if (document.querySelectorAll('.tile').length !== 24) failures.push(['missing tiles']);
        for (const tile of document.querySelectorAll('.tile-text h2')) {
          if (tile.scrollWidth > tile.clientWidth + 2)
            failures.push(['oversized heading', tile.textContent]);
        }
        for (const c of CARDS) {
          await h('card/' + c.slug + '/bio');
          const flip = document.querySelector('[data-act=flip]');
          if (document.querySelector('#face .reverse')) flip.click();
          check(c.slug, false);
          flip.click();
          check(c.slug, true);
          await h('card/' + c.slug + '/evidence');
          if (document.querySelectorAll('.citations li').length !== c.evidence.length)
            failures.push(['missing notes', c.slug]);
          await h('card/' + c.slug + '/test');
          if (!document.getElementById('section').innerText.includes(c.ask))
            failures.push(['missing test', c.slug]);
        }
        for (const screen of [
          'plan/duelist/coverage',
          'plan/duelist/deck',
          'plan/duelist/ask',
          'plan/strategist/shift',
          'plan/outfitter/custom',
          'plan/speedrunner/survey',
          'plan/duelist/poll/2',
          'plan/audience/title',
          'compare/completionist/thrill-seeker',
          'research/titles',
        ]) {
          await h(screen);
          for (const expand of document.querySelectorAll('details')) expand.open = true;
          if (document.documentElement.scrollWidth > innerWidth + 2)
            failures.push([screen, 'expanded overflow']);
        }
        await h('plan/roleplayer/ask');
        const label = document.querySelector('#context');
        label.value = 'Player form check';
        label.dispatchEvent(new Event('input'));
        document.querySelector('[data-act=respond]').click();
        document.querySelector('dialog .begin-q').click();
        const modal = document.querySelector('dialog');
        if (modal.scrollWidth > modal.clientWidth + 1 || box(modal).width > innerWidth)
          failures.push(['dialog overflow']);
        await new Promise((resolve) => {
          modal.addEventListener('close', resolve, { once: true });
          modal.close();
        });
        return failures.map((v) => [width, ...v]);
      }, width);
      issues.push(...bad);
      console.log(
        'Width',
        width,
        'checked 24 fronts, 24 backs, all notes and planner screens. Issues',
        bad.length
      );
    }
  }
  await page.close();
};
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.GAUNTLET_BROWSER || undefined,
    headless: true,
    chromiumSandbox: true,
  });
  const file = process.argv[2] ? resolve(process.argv[2]) : join(temp, 'The-Gauntlet.html');
  if (!process.argv[2]) await writeFile(file, await bundle());
  await suite(browser, join(base, 'index.html'), false);
  await suite(browser, file, true);
  if (issues.length) throw new Error(JSON.stringify(issues.slice(0, 32)));
  console.log('Source and offline guide passed navigation, export, response, layout and network checks.');
} finally {
  await browser?.close();
  await rm(temp, { recursive: true, force: true });
}
