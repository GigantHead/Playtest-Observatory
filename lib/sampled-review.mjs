// Retain compact first-attempt controls for the optional second pass.
// Do not replay the CPU runs or compare a model to a newly drawn player.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { check, mixSeed } from '../web/engine/population.mjs';
import { aligns } from '../web/engine/strategy-match.mjs';
import { controlInputs } from '../web/engine/matched.mjs';
import { orderGroups } from '../web/engine/review-budget.mjs';

export function selectReview(rows, seed) {
  check(Number.isInteger(seed) && seed >= 0 && seed <= 2147483647, 'review seed');
  const { ranked, selected } = orderGroups(rows);
  check(ranked.length >= 2, 'review. Use at least two complete groups in the scan');
  const chosen = new Set(selected);
  const random = ranked
    .map((g) => g.group)
    .filter((g) => !chosen.has(g))
    .sort((a, b) => mixSeed(seed, a - 1) - mixSeed(seed, b - 1) || a - b)
    .slice(0, selected.length);
  return { seed, selected, random };
}

export function captureControls(run, summary) {
  const rows = summary.rows.map(({ number, step, first, seed, player }, i) => {
    const inputs = [];
    for (let k = 1; k <= step; k++) {
      const l = run.history[k].lanes[i];
      check(!l.heldFrame && l.step === k, 'active review frame');
      inputs.push(controlInputs(l.plan));
    }
    return { number, seed, first, player, inputs };
  });
  return deflateRawSync(JSON.stringify({ manifest: run.manifest, rows }), { level: 1 });
}

const resolved = (f) => f === 'restarted' || f === 'stopped';
export function compareSample(snapshot, review, summary, group) {
  const cpu = JSON.parse(inflateRawSync(snapshot));
  check(
    aligns(cpu.manifest, review.manifest) && cpu.rows.length === summary.rows.length,
    'review. CPU and model conditions must match'
  );
  return cpu.rows.map((l, i) => {
    const r = summary.rows[i];
    check(l.number === r.number && l.seed === r.seed, 'review board and player');
    let first = null,
      changed = 0;
    const shared = Math.min(l.inputs.length, r.step);
    for (let k = 1; k <= shared; k++) {
      const x = review.history[k].lanes[i];
      check(!x.heldFrame && x.step === k, 'active review frames');
      if (JSON.stringify(l.inputs[k - 1]) !== JSON.stringify(controlInputs(x.plan))) {
        changed++;
        first ??= k;
      }
    }
    return {
      group,
      number: l.number,
      name: l.player,
      seed: l.seed,
      first,
      changed,
      shared,
      paired: resolved(l.first) && resolved(r.first),
      left: l.first,
      right: r.first,
    };
  });
}
