// Read the two controlled scans. Retain the first attempt through its first Enter on each board.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function assemble(broken, fixed) {
  const pictures = [],
    cases = [],
    cache = new Map(),
    ids = new Map();
  function picture(jpeg) {
    assert(typeof jpeg === 'string' && jpeg.startsWith('/9j/') && /^[A-Za-z0-9+/=]+$/.test(jpeg));
    if (!ids.has(jpeg)) {
      ids.set(jpeg, pictures.length);
      pictures.push(jpeg);
    }
    return ids.get(jpeg);
  }
  async function scene(project, row, tick) {
    assert(/^[a-f0-9-]{36}$/.test(row.recording));
    const file = join(
      project.path,
      '.gauntlet',
      'runs',
      row.recording,
      'frame-' + String(tick).padStart(5, '0') + '.json'
    );
    if (!cache.has(file)) cache.set(file, JSON.parse(await readFile(file, 'utf8')));
    const frame = cache.get(file);
    assert.equal(frame.index, tick);
    const x = frame.lanes[row.seat - 1];
    assert.equal(x.seed, row.seed);
    assert.equal(x.step, tick);
    return x;
  }
  for (const k of ['pilot', 'version', 'board', 'config', 'browser', 'engine', 'checks', 'strategy'])
    assert.deepEqual(broken.report[k], fixed.report[k], k);
  assert.notEqual(broken.report.game, fixed.report.game);
  for (const [index, controller] of fixed.report.controllers.entries()) {
    const other = broken.report.controllers[index];
    assert.equal(controller.fingerprint, other.fingerprint);
    assert.equal(controller.rows.length, 16);
    assert.equal(other.rows.length, 16);
    assert(controller.ok && !other.ok);
    for (const [j, good] of controller.rows.entries()) {
      const bad = other.rows[j];
      for (const k of ['group', 'seat', 'number', 'profile', 'skill', 'seed'])
        assert.deepEqual(bad[k], good[k], k);
      assert.equal(good.alerts + bad.alerts, 0);
      const cells = good.metrics.cells;
      assert([6, 7].includes(cells));
      assert.equal(bad.metrics.cells, cells);
      assert.equal(good.metrics.beacon, 1);
      assert.equal(good.metrics.rejected, 0);
      assert.equal(bad.metrics.beacon, Number(cells === 7));
      assert.equal(bad.metrics.rejected > 0, cells === 6);
      assert.equal(bad.first === 'unreached', cells === 6);
      const frames = [];
      for (let tick = 0; tick <= good.step; tick++) {
        const x = await scene(broken, bad, tick),
          y = await scene(fixed, good, tick);
        const key = tick ? x.plan.tap[0] : 'Start';
        if (tick) assert.deepEqual(x.plan.tap, y.plan.tap);
        assert.equal(key === 'Enter', tick === good.step);
        if (tick < good.step) assert.deepEqual(x.state, y.state);
        assert.equal(x.state.charge, y.state.charge);
        if (tick === good.step) {
          assert.equal(x.state.phase, cells === 6 ? 'collect' : 'lit');
          assert.equal(y.state.phase, 'lit');
        }
        frames.push({ key, b: picture(x.jpeg), f: picture(y.jpeg), cells: x.state.charge });
      }
      cases.push({
        controller: controller.id,
        number: good.number,
        profile: good.profile,
        group: good.group,
        seat: good.seat,
        skill: good.skill,
        seed: good.seed,
        cells,
        rejected: bad.metrics.rejected,
        frames,
      });
    }
  }
  assert.equal(cases.length, 32);
  for (const control of ['native', 'scout']) {
    for (const cells of [6, 7])
      assert(cases.some((row) => row.controller === control && row.cells === cells));
  }
  const template = await readFile(new URL('./viewer.txt', import.meta.url), 'utf8');
  const data = { version: fixed.report.version, browser: fixed.report.browser, cases, pictures };
  assert.equal(template.split('__PIER_SCENES__').length, 2);
  return template.replace('__PIER_SCENES__', () => JSON.stringify(data).replaceAll('<', '\\u003c'));
}
