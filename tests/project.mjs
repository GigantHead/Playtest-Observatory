// Full local CLI path with the bundled demo. No credentials or human evidence.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { writeFile, readFile, mkdir, copyFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { sandbox } from './browser.mjs';
const root = resolve(process.env.GAUNTLET_TEST_PACKAGE || '.');
const binary = join(root, 'bin', 'gauntlet.mjs');
const json = async (f) => JSON.parse(await readFile(f, 'utf8'));
const save = (f, value) => writeFile(f, JSON.stringify(value, null, 2) + '\n');
async function run(expected, ...args) {
  let output;
  try {
    output = await promisify(execFile)(process.execPath, [binary, ...args, '--json'], {
      windowsHide: true,
      timeout: 150000,
      maxBuffer: 5 * 1024 ** 2,
    });
  } catch (err) {
    output = err;
  }
  assert.equal(output.code ?? 0, expected, (output.stdout || '') + (output.stderr || ''));
  return JSON.parse(output.stdout);
}
async function checkBrief(browser, html, txt) {
  const p = await browser.newPage({ viewport: { width: 360, height: 780 } });
  const issues = [];
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('request', (r) => {
    if (!r.url().startsWith('file:')) issues.push(r.url());
  });
  p.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(msg.text());
  });
  await p.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await p.goto(pathToFileURL(html).href);
  assert.equal(await p.locator('.bf-profile:visible').count(), 1);
  const text = await readFile(txt, 'utf8');
  assert.match(text, /Speedrunner/);
  assert.match(text, /Evidence from The Gauntlet/);
  assert.equal(await p.inputValue('.bf textarea'), text);
  await p.locator('[data-copy]').first().click();
  assert(
    await p
      .locator('textarea')
      .evaluate((el) => el.selectionStart === 0 && el.selectionEnd === el.value.length)
  );
  const [saved] = await Promise.all([p.waitForEvent('download'), p.click('[data-save]')]);
  assert.equal(await readFile(await saved.path(), 'utf8'), text);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(issues, []);
  await p.close();
}
async function page(b, args, visit) {
  const p = await b.newPage({ viewport: { width: 1250, height: 900 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const proc = spawn(process.execPath, [binary, ...args, '--json', '--no-open'], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let timer;
  try {
    const first = await Promise.race([
      once(proc.stdout, 'data'),
      once(proc.stderr, 'data'),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('No project URL')), 15000);
      }),
    ]);
    const { url } = JSON.parse(String(first[0]));
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+/);
    p.on('request', (r) => {
      if (new URL(r.url()).origin !== new URL(url).origin) errors.push('Non-local request');
    });
    await p.goto(url);
    await visit(p, url);
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(errors);
    throw e;
  } finally {
    clearTimeout(timer);
    await p.close();
    if (proc.exitCode === null && proc.signalCode === null) {
      const done = once(proc, 'exit');
      proc.kill('SIGTERM');
      await done;
    }
  }
}
async function playExample(p, dir, invite) {
  const token = randomUUID();
  const log = [];
  p.on('request', (r) => log.push([r.url(), r.method(), r.postData()]));
  await p.click('#skip');
  await p.locator('iframe').waitFor();
  await p.click('#end');
  assert.equal(await p.isVisible('#save'), false);
  async function enter() {
    await p.check('#paired');
    await p.fill('#link', JSON.stringify({ ...invite, token, profile: 'speedrunner', firstVisit: 'yes' }));
    await p.check('#consent');
    await p.click('#startGame');
    await p.locator('iframe').waitFor();
    const frame = p.frames().find((x) => x.parentFrame());
    await frame.waitForFunction(() => !!window.render_game_to_text);
    await frame.click('canvas');
    return frame;
  }
  const initial = await enter();
  await initial.press('canvas', 'r');
  await p.click('#end');
  assert.equal(JSON.parse(await p.textContent('#record')).again, 'unavailable');
  await p.click('#clear');
  // Use a legal keyboard route across all flowers and the exit.
  for (const retry of [false, true]) {
    const frame = await enter();
    const keys = await frame.evaluate(() => {
      const { terrain, width, cell, flowers, exit } = JSON.parse(window.render_game_to_text());
      let now = cell;
      const path = [];
      for (const target of [...flowers, exit]) {
        const queue = [now],
          steps = new Map([[now, []]]);
        for (const c of queue)
          for (const [next, arrow] of [
            [c - 1, 'ArrowLeft'],
            [c + 1, 'ArrowRight'],
            [c - width, 'ArrowUp'],
            [c + width, 'ArrowDown'],
          ]) {
            if (steps.has(next) || terrain[next] !== '.' || Math.abs((next % width) - (c % width)) > 1)
              continue;
            steps.set(next, [...steps.get(c), arrow]);
            queue.push(next);
          }
        path.push(...steps.get(target));
        now = target;
      }
      return path;
    });
    for (const key of keys) await p.keyboard.press(key);
    assert.equal(await frame.evaluate(() => JSON.parse(window.render_game_to_text()).phase), 'won');
    if (retry) await p.keyboard.press('r');
    await p.click('#end');
    const record = JSON.parse(await p.textContent('#record'));
    assert.equal(record.token, token);
    assert.equal(record.week, 'pending');
    assert.equal(record.again, retry ? 'yes' : 'no');
    if (retry) {
      const [download] = await Promise.all([p.waitForEvent('download'), p.click('#save')]);
      await download.saveAs(join(dir, 'choice.json'));
    }
    await p.click('#clear');
  }
  assert(log.every(([url, method, body]) => method === 'GET' && !url.includes(token) && !body));
}
await sandbox(async (dir, b) => {
  const app = join(dir, 'new test');
  await run(0, 'init', app);
  await run(1, 'init', app);
  const f = join(app, 'gauntlet.json'),
    cfg = await json(f),
    mix = join(app, cfg.audience);
  const a = await json(mix);
  a.config.weights = a.config.weights.map((_, i) => (i === 0 ? 1 : 0));
  Object.assign(a.config, { steps: 78, count: 3, pool: 6 });
  await save(mix, a);
  assert.equal((await run(0, 'doctor', app)).profiles, 6);
  console.log('CLI init and first browser probe passed.');
  const { result, folder } = await run(0, 'scan', app, '--group', '1', '--record');
  assert(result.record && result.profiles === 3 && result.controllers.every((x) => x.rows.length === 3));
  await checkBrief(b, join(folder, 'brief.html'), join(folder, 'improvement-prompt.txt'));
  assert.equal((await json(join(folder, 'summary.json'))).id, result.id);
  assert.match(await readFile(join(folder, 'junit.xml'), 'utf8'), /failures="0"/);
  assert.equal((await readFile(join(folder, 'players.csv'), 'utf8')).trim().split('\n').length, 7);
  await page(b, ['open', app, '--review', folder], async (p) => {
    await p.locator('dialog[open] img').first().waitFor();
    assert.equal(await p.locator('dialog[open] img').count(), 2);
  });
  const weights = join(app, 'weights.json'),
    agents = join(app, 'profiles.json');
  await copyFile(join(root, 'examples', 'priority-policy.json'), weights);
  await save(agents, {
    schema: 'the-gauntlet/agents/1',
    profiles: [{ id: 'mine', label: 'Local priorities', protocol: 'weights', file: 'weights.json' }],
  });
  await save(f, { ...cfg, assertions: [{ metric: 'deliveries', min: 99, share: 1 }] });
  const failure = await run(2, 'scan', app, '--group', '2', '--agents', agents, '--planner', 'mine');
  assert.equal(failure.result.controllers.length, 3);
  assert(
    failure.result.controllers.every((c) => c.checks[0].pass === 0 && c.rows.every((r) => r.group === 2))
  );
  assert.match(await readFile(join(failure.folder, 'junit.xml'), 'utf8'), /failures="3"/);
  {
    const flagged = await run(
      2,
      'scan',
      app,
      '--agents',
      agents,
      '--review-planner',
      'mine',
      '--review-seed',
      '441'
    );
    const sample = flagged.result.sample;
    assert.equal(sample.seed, 441);
    assert.equal(new Set([...sample.selected, ...sample.random]).size, 2);
    assert.deepEqual(sample.selected, flagged.result.review.selected);
    assert.deepEqual(
      sample.parts.map((x) => x.kind),
      ['selected', 'random']
    );
    const baseline = failure.result.comparisons[1].rows;
    for (const { kind, reviewed, native, scout } of sample.parts) {
      assert(
        !reviewed.ok &&
          reviewed.rows.length === 3 &&
          reviewed.rows.every((r) => sample[kind].includes(r.group))
      );
      assert.equal(native.length, 3);
      assert.equal(scout.length, 3);
      assert.deepEqual(
        scout.map((x) => x.right),
        reviewed.rows.map((x) => x.first)
      );
      assert.deepEqual(
        scout.map((x) => x.left),
        flagged.result.controllers[1].rows.filter((x) => sample[kind].includes(x.group)).map((x) => x.first)
      );
      if (sample[kind][0] === 2) assert.deepEqual(native, baseline);
    }
    assert.match(await readFile(join(flagged.folder, 'junit.xml'), 'utf8'), /failures="4"/);
    assert.equal(
      (await readFile(join(flagged.folder, 'players.csv'), 'utf8')).trim().split('\n').length,
      19
    );
    await run(1, 'scan', app, '--agents', agents, '--group', '2', '--review-planner', 'mine');
    await run(1, 'scan', app, '--review-seed', '42');
    await run(1, 'scan', app, '--agents', agents, '--planner', 'mine', '--review-planner', 'mine');
  }
  await save(f, cfg);
  console.log('Matched recordings, dual replay, custom weights and failing quality checks passed.');
  const study = await run(0, 'study', app, '--agents', agents, '--planner', 'mine');
  await checkBrief(b, study.brief, study.prompt);
  assert.deepEqual(study.ready, ['speedrunner']);
  const invite = await json(join(study.folder, 'invite.json'));
  assert.equal(
    (await run(0, 'freeze', app, '--study', study.study, '--out', join(dir, 'copy'))).lock,
    study.lock
  );
  await page(b, ['open', app, '--study', study.study], async (p) => {
    await p.locator('#v-source').waitFor();
    assert.equal(await p.inputValue('#v-index'), study.study);
    await p.click('[data-cmd="study-open"]');
    await p.locator('#studyEvidence:not([open]) > summary').click();
    await p.getByText(/Which groups deserve/).waitFor();
  });
  const answers = join(dir, 'answers');
  await mkdir(answers);
  await page(b, ['play', app, '--study', study.study], async (p, url) => {
    const res = await fetch(url + '/settings.json');
    const payload = await res.json();
    assert.deepEqual(Object.keys(payload), ['invite', 'seeds']);
    assert.deepEqual(payload.invite, invite);
    for (const path of [
      '/gauntlet.json',
      '/pilot.mjs',
      '/forecast.json',
      '/game',
      '/garden.html?test=1&seed=99',
      '/api/agents',
    ])
      assert.equal((await fetch(url + path)).status, 404);
    assert.equal((await fetch(url + '/', { method: 'POST' })).status, 403);
    assert.equal((await fetch(url + '/', { headers: { origin: 'https://example.invalid' } })).status, 403);
    await playExample(p, answers, invite);
  });
  const args = ['score', '--forecast', join(study.folder, 'forecast.json'), '--responses', answers];
  const score = await run(0, ...args, '--responses', join(answers, 'choice.json'));
  const sample = await json(join(answers, 'choice.json'));
  assert.equal(score.result.scores[0].n, 1);
  assert.equal(score.result.people.retry.yes, 1);
  assert(!JSON.stringify(score.result).includes(sample.token));
  assert.equal((await run(0, ...args, '--source', 'self-report')).result.records, 1);
  await writeFile(join(app, cfg.game), '<html><p>Unsupported game</p></html>');
  assert.match((await run(1, 'play', app, '--study', study.study)).error, /unchanged Garden/);
  assert.match((await run(1, 'doctor', app)).error, /render_game_to_text.*advanceTime/);
  console.log(
    'Reproducible study, player kit, scripted opt-out, free choice, offline scoring and missing hooks passed.'
  );
});
