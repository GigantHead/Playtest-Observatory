// No network outside the loopback test server. All player files are fixtures.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { sandbox, withPage } from './browser.mjs';
import { openGame } from '../lib/bridge.mjs';
import { study } from '../tools/agent-study.mjs';
import { defaults } from '../web/engine/population.mjs';
import { verifyForecast, invitation } from '../web/engine/forecast.mjs';
import { player, gameEntry } from '../web/engine/participant.mjs';

const hit = (p, k) =>
  p
    .locator('[data-cmd="' + k + '"]:visible')
    .first()
    .click();
const json = async (f) => JSON.parse(await readFile(f, 'utf8'));
const download = async (p, path, click) => {
  const [value] = await Promise.all([p.waitForEvent('download'), click()]);
  assert.equal(await value.failure(), null);
  await value.saveAs(path);
  return path;
};
async function sizes(p, tag) {
  for (const [width, height] of [
    [320, 700],
    [390, 844],
    [768, 1024],
    [1280, 850],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => document.fonts.ready);
    const excess = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(excess <= 1, tag + ' is ' + excess + 'px too wide at ' + width);
    if (process.env.GAUNTLET_TEST_SHOTS && [390, 1280].includes(width))
      await p.screenshot({ path: join(process.env.GAUNTLET_TEST_SHOTS, tag + '-' + width + '.png') });
  }
}
async function questionnaire(b, path, folder, invite) {
  const page = await b.newPage();
  const errors = [],
    requests = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => requests.push(r.url()));
  const url = pathToFileURL(path).href;
  try {
    await page.goto(url);
    await page.locator('#start').waitFor();
    await sizes(page, 'check-in');
    await page.click('#decline');
    await page.locator('#declined').waitFor();
    await page.click('#reset');
    await page.selectOption('#firstVisit', 'yes');
    await page.selectOption('#profile', 'speedrunner');
    await page.selectOption('#secondary', 'speedrunner');
    await page.click('#begin button[type=submit]');
    assert(await page.isVisible('#start'));
    await page.check('#agree');
    await page.click('#begin button[type=submit]');
    assert.match(await page.textContent('#error'), /different/);
    await page.selectOption('#secondary', 'optimizer');
    await page.click('#begin button[type=submit]');
    const link = JSON.parse(await page.textContent('#link'));
    assert.equal(link.lock, invite.lock);
    assert.equal(link.profile, 'speedrunner');
    await page.click('#finish');
    await page.selectOption('#again', 'no');
    await page.selectOption('#after', 'solver');
    await page.selectOption('#reason', 'enough');
    await page.selectOption('#enjoyment', '6');
    await page.selectOption('#intent', 'yes');
    await sizes(page, 'after');
    const initial = await download(page, join(folder, 'initial.json'), () => page.click('#answers button'));
    const row = player(await json(initial), invite);
    assert.equal(row.week, 'pending');
    assert.equal(row.frustration, null);
    assert.equal(row.token, link.token);
    await page.reload();
    await page.locator('#start summary').click();
    const upload = async (obj) =>
      page.setInputFiles('#response', {
        name: 'file.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(obj)),
      });
    await upload({ ...row, privateText: 'extra' });
    await page.getByText('Invalid fields.', { exact: false }).waitFor();
    await upload({ ...row, build: 'bad' });
    await page.getByText('Invalid study', { exact: false }).waitFor();
    await page.setInputFiles('#response', initial);
    await page.selectOption('#week', 'yes');
    await page.selectOption('#weekReason', 'improve');
    await page.click('#later button');
    assert(await page.isVisible('#follow'));
    await page.check('#passed');
    await page.check('#againConsent');
    const updated = await download(page, join(folder, 'week.json'), () => page.click('#later button'));
    assert.deepEqual(player(await json(updated), invite), { ...row, week: 'yes', weekReason: 'improve' });
    assert(requests.every((t) => t === url));
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
    assert.deepEqual(errors, []);
    return { row, initial, updated };
  } catch (e) {
    console.error(errors);
    throw e;
  } finally {
    await page.close();
  }
}

await sandbox(async (folder, b) => {
  const opts = {
    game: 'examples/garden.html',
    pilot: 'examples/garden-personas.mjs',
    runs: join(folder, 'runs'),
  };
  const config = defaults({ count: 4, steps: 118 });
  config.weights = config.weights.map((_, i) => (i === 0 ? 10 : 0));
  const { result } = await study({ ...opts, config, board: 313, checks: 2 });
  const bridge = await openGame({ ...opts, fast: true });
  const details = await bridge.agents.act({ action: 'study-read', id: result.id });
  const plan = {
    id: 'scout',
    board: result.board,
    checks: result.checks,
    bank: result.bank,
    memory: 'read',
  };
  const inspect = () => bridge.agents.act({ action: 'inspect', plan, mix: config });
  const before = await inspect();
  assert(before.entries.every((r) => r.visits === 1));
  await assert.rejects(
    bridge.control({
      action: 'start',
      mix: config,
      plan: { ...plan, memory: 'save', studyStart: details.starting['1-returning'][0] },
    }),
    /study visit/
  );
  await bridge.control({
    action: 'start',
    mix: config,
    plan: { ...plan, board: result.board + 1, studyStart: details.starting['1-returning'][0] },
  });
  await bridge.wait();
  assert.equal(bridge.report().status, 'error');
  assert.match(bridge.report().problem, /study setup changed/);
  await withPage(join(folder, 'records'), b, { bridge }, async ({ p, server, visible }) => {
    const url = server.origin + '/live.html?view=validation&study=' + result.id;
    await p.goto(url);
    await visible('#v-source');
    const get = async (key, ext = 'json') =>
      download(p, join(folder, key + '.' + ext), () => hit(p, 'val-' + key));
    const f = await verifyForecast(await json(await get('forecast')));
    assert.equal(f.study, result.id);
    assert.equal(f.groups[0].n, 4);
    assert.equal(f.groups[1].supported, false);
    const invite = await json(await get('invite'));
    assert.deepEqual(invitation(f), invite);
    await sizes(p, 'forecast');
    const path = await get('form', 'html');
    assert.doesNotMatch(await readFile(path, 'utf8'), /Scout|Native|Garden Courier|outcomes|Game events/);
    const { row, initial, updated } = await questionnaire(b, path, folder, invite);
    const game = gameEntry(invite, {
      optIn: true,
      token: row.token,
      profile: row.profile,
      firstVisit: 'yes',
      events: [
        { type: 'start', ms: 0 },
        { type: 'choice', ms: 25 },
        { type: 'retry', ms: 30 },
      ],
      coveredThroughMs: 30,
      followupAvailable: true,
    });
    await writeFile(join(folder, 'event.json'), JSON.stringify(game));
    const uploads = [];
    p.on('request', (r) => {
      if (r.postData()?.includes(row.token) || r.url().includes(row.token)) uploads.push(r.url());
    });
    const upload = async (files) => p.setInputFiles('#v-upload', files);
    await upload([updated, initial, join(folder, 'event.json')]);
    await visible('[data-cmd="val-collection"]');
    const collection = await json(await get('collection'));
    assert.equal(collection.players.length, 2);
    assert.equal(collection.players.find((x) => x.source === 'self-report').week, 'yes');
    const report = await json(await get('report'));
    assert.equal(report.linked.again.n, 1);
    assert.equal(report.linked.again.agree, 0);
    assert.equal(report.scores[0].n, 1);
    assert(!JSON.stringify(report).includes(row.token));
    await p.selectOption('#v-source', 'self-report');
    await p.getByText('What players said').waitFor();
    const after = await json(await get('report'));
    assert.equal(after.people.enjoyment.mean, 6);
    assert.equal(after.people.stopped.n, 1);
    assert.equal(after.people.shifted, 1);
    assert.equal(after.people.later.yes, 1);
    await sizes(p, 'scored');
    const csv = await readFile(await get('csv', 'csv'), 'utf8');
    assert(csv.includes('speedrunner') && !csv.includes(row.token));
    await p.selectOption('#v-profile', 'strategist');
    await p.getByText('Waiting for a first free choice').waitFor();
    await p.selectOption('#v-profile', '');
    await p.getByText('Which estimates came closest?').waitFor();
    await upload([initial, join(folder, 'forecast.json')]);
    await p.locator('#toast').filter({ hasText: 'Invalid fields' }).waitFor();
    assert.deepEqual(await json(await get('collection')), collection);
    await hit(p, 'val-example');
    await p.getByText('Example only', { exact: true }).first().waitFor();
    assert.equal(await p.locator('[data-cmd="val-import"]').count(), 0);
    await p.getByText(/Could the .* unknown first/).waitFor();
    await sizes(p, 'example');
    await hit(p, 'val-exit');
    await visible('[data-cmd="val-withdraw"]');
    await hit(p, 'val-withdraw');
    await p.fill('#v-code', row.token);
    await hit(p, 'val-remove');
    await p.locator('[data-cmd="val-collection"]').waitFor({ state: 'detached' });
    await upload([initial, updated]);
    await hit(p, 'val-clear');
    await hit(p, 'val-empty');
    await p.locator('[data-cmd="val-collection"]').waitFor({ state: 'detached' });
    assert.deepEqual(uploads, []);
    await hit(p, 'study-open');
    await visible('#studyEvidence');
    if (await p.locator('#studyEvidence:not([open])').count()) await p.click('#studyEvidence > summary');
    await hit(p, 'val-study');
    await visible('#v-source');
    assert.equal(await p.inputValue('#v-index'), result.id);
    await hit(p, 'feedback');
    await hit(p, 'val-open');
    await visible('#v-source');
    await p.goto(server.origin + '/live.html?view=validation&study=missing');
    await p.getByText(/unavailable for the current game/).waitFor();
    assert.equal(await p.locator('[data-cmd="val-import"]').count(), 0);
    const changed = join(folder, 'changed.json');
    await writeFile(changed, JSON.stringify({ ...f, steps: f.steps + 1 }));
    await p.setInputFiles('#v-file', changed);
    await p.locator('#toast').filter({ hasText: 'forecast fingerprint' }).waitFor();
    assert.equal(await p.locator('[data-cmd="val-import"]').count(), 0);
    await p.setInputFiles('#v-file', join(folder, 'forecast.json'));
    await p.getByText(/Using a saved forecast/).waitFor();
    await p.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('.v-person img')).filter((i) => i.naturalWidth > 0).length ===
        24
    );
    await upload([initial, updated]);
    await visible('[data-cmd="val-collection"]');
    assert.equal((await json(await get('collection'))).players.length, 1);
    assert.deepEqual(uploads, []);
    await hit(p, 'study-open');
    await visible('#studyEvidence');
    if (await p.locator('#studyEvidence:not([open])').count()) await p.click('#studyEvidence > summary');
    await hit(p, 'study-group:2');
    await visible('[data-cmd="study-live:0"]');
    const request = p.waitForResponse(
      (r) => r.url() === server.origin + '/api/live' && r.request().method() === 'POST'
    );
    await hit(p, 'study-live:0');
    assert((await request).ok());
    await bridge.wait();
    const played = bridge.report();
    assert.equal(played.status, 'complete', played.problem);
    assert.equal(played.manifest.studyStart, details.starting['1-returning'][0]);
    assert.equal(played.manifest.strategy.memory, 'read');
    assert.equal((await inspect()).signature, before.signature);
  });
});
console.log(
  'Player validation passed. Garden study, local questionnaire, import, scoring, paired sources, privacy, withdrawal and responsive layouts.'
);
