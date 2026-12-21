// Cross-check each suffix by full enumeration using a separate vertical solver.
// Only contact geometry matters. The game's checkpoint, score and policy logic are excluded.
import { writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { Session } from '../web/engine/session.mjs';
import { RADIUS, HEIGHT, HZ, round } from '../web/engine/course.mjs';
import { rescue } from '../web/engine/rescue.mjs';
import { quantile } from '../web/engine/analysis.mjs';

function recount(branch) {
  const { summary: s, observed, level } = branch;
  const g = level.gates[s.gate - 1],
    phase = ((s.contact + g.phase) % g.period) / g.period;
  const center = g.center + g.swing * (1 - 4 * Math.abs(phase - 0.5));
  for (const w of s.windows) {
    const commands = s.original.slice(-w.decisions);
    const frame = observed.frames[observed.frames.length - w.leadTicks];
    assert.equal(frame.t + 1, w.start);
    const possibilities = 3 ** w.decisions;
    let clears = 0;
    for (let q = 0; q < possibilities; q++) {
      let { y, v } = frame;
      let digit = q;
      for (let n = 0; n < w.decisions; n++) {
        const move = (digit % 3) - 1;
        digit = Math.floor(digit / 3);
        for (let tick = commands[n].t; tick < (commands[n + 1]?.t ?? s.contact + 1); tick++) {
          v = v * 0.83 + move * 0.644;
          y = Math.max(10, Math.min(HEIGHT - 10, y + v));
        }
      }
      if (Math.abs(y - center) <= g.gap - RADIUS) clears++;
    }
    assert.equal(possibilities, w.tested);
    assert.equal(clears, w.clears);
  }
}
const builds = ['standard', 'precise', 'rush', 'wall'];
const out = { blocks: 32, base: 52000, step: 100003, flights: 0, collisions: 0, sequences: 0, byBuild: {} };
const previouslyUsed = new Set();
for (const [start, n] of [
  [10000, 64],
  [30000, 8],
  [70000, 64],
  [93000, 256],
  [14000, 24],
  [34000, 6],
  [86000, 128],
])
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) previouslyUsed.add(start + 100003 * i + 3959 * j);
for (const build of builds) {
  const rows = [];
  for (let i = 0; i < out.blocks; i++) {
    const r = new Session({ seed: out.base + i * out.step, build }).advance(Infinity).snapshot();
    for (const a of r.pilots) {
      assert(!previouslyUsed.has(a.seed));
      out.flights++;
      const target = r.events.find(
        (e) => e.agent === a.id && e.type === 'crash' && (build !== 'wall' || e.data.gate === 3)
      );
      if (!target) continue;
      const branch = rescue(r, target.id);
      recount(branch);
      const s = branch.summary;
      const last = s.windows.at(-1);
      out.collisions++;
      out.sequences += s.windows.reduce((n, x) => n + x.tested, 0);
      if (build === 'wall') assert.equal(s.rescueTicks, null);
      rows.push({
        skill: a.skill,
        profile: a.key,
        lead: s.rescueTicks,
        retained: last.best?.retained,
        changes: last.best?.changes,
      });
    }
  }
  const group = (out.byBuild[build] = {});
  for (const key of ['all', 'mastery', 'explore', 'strategy', '0', '1', '2']) {
    const v = rows.filter((r) => key === 'all' || r.profile === key || String(r.skill) === key);
    const solved = v.filter((r) => r.lead != null);
    const q = (p) =>
      solved.length
        ? round(
            quantile(
              solved.map((r) => r.lead / HZ),
              p
            )
          )
        : null;
    group[key] = {
      eligible: v.length,
      solved: solved.length,
      kept: solved.filter((r) => r.retained).length,
      single: solved.filter((r) => r.changes === 1).length,
      withinTenTicks: solved.filter((r) => r.lead <= 10).length,
      p10: q(0.1),
      median: q(0.5),
      p90: q(0.9),
    };
  }
  console.log(build, group.all);
}
console.log('Independent enumeration', out.sequences, 'sequences.');
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/rescue.json', JSON.stringify(out, null, 2) + '\n');
