import { controlInputs } from './matched.mjs';
import { moments } from './moments.mjs';
import { outcomes } from './motivation.mjs';
import { check } from './population.mjs';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const visitType = (s) =>
  !s?.prior.some(Boolean) ? 'Fresh' : s.prior.every(Boolean) ? 'Returning' : 'Mixed';
export function strategyName(m) {
  const p = m.strategy;
  return (p?.label || 'Native') + ' · ' + visitType(p);
}
export function countPlans(r) {
  const all = r.history.flatMap((f) => f.lanes.filter((x) => !x.heldFrame && x.mind?.strategy?.decision));
  const ok = all.filter((x) => x.mind.strategy.decision.goal);
  const tokens = (k) => ok.reduce((s, x) => s + (x.mind.strategy.decision.usage?.[k] || 0), 0);
  return {
    scheduled: all.length,
    accepted: ok.length,
    missed: all.length - ok.length,
    changed: ok.filter((x) => x.mind.strategy.native !== x.mind.strategy.decision.goal).length,
    ms: all.reduce((s, x) => s + x.mind.strategy.decision.ms, 0),
    input: tokens('input'),
    output: tokens('output'),
  };
}

export function aligns(a, b) {
  if (
    !a?.personas ||
    !b?.personas ||
    a.id === b.id ||
    a.replayOf ||
    b.replayOf ||
    !a.personas.config.adapt ||
    !b.personas.config.adapt
  )
    return false;
  const plain = ({ name, ...rest }) => rest;
  return (
    ['gameHash', 'policyHash', 'count', 'steps', 'seed', 'revision', 'stepMs', 'browser'].every(
      (k) => a[k] === b[k]
    ) &&
    a.personas.modelHash === b.personas.modelHash &&
    same(a.viewport, b.viewport) &&
    same(plain(a.personas.config), plain(b.personas.config)) &&
    same(a.personas.lanes, b.personas.lanes) &&
    (!a.strategy || !b.strategy || a.strategy.revision === b.strategy.revision)
  );
}

export function conditions(r) {
  check(
    r?.status === 'complete' && r.history?.length === r.steps + 1 && r.manifest?.personas?.config.adapt,
    'finished strategy run'
  );
  const { manifest: m, history: h } = r,
    flags = countPlans(r);
  check(
    !flags.missed && (!m.strategy?.checks || h.at(-1).lanes.every((l) => l.mind.strategy?.calls > 0)),
    'strategy coverage. A missing or failed decision prevents matching'
  );
  check(
    h.every((f, i) => f.index === i && f.lanes.length === m.count) && h.at(-1).index === r.steps,
    'strategy history'
  );
  const result = outcomes(h);
  const rows = result.rows.map((l) => {
    const p = m.personas.lanes[l.id],
      end = l.decisions[0]?.at ?? h.at(-1).lanes[l.id].step;
    const endpoint = h[end].lanes[l.id];
    return {
      number: p.number,
      player: l.name,
      persona: p.key,
      tier: p.tier,
      seed: l.seed,
      visits: m.strategy?.prior[l.id]?.visits || 0,
      first: l.first,
      step: end,
      ms: endpoint.ms,
      metrics: endpoint.metrics,
      moments: moments(h, l.id),
      alerts: h.reduce(
        (total, f) => total + (f.lanes[l.id].heldFrame ? 0 : f.lanes[l.id].alerts?.length || 0),
        0
      ),
      goals: l.switches,
      startSkill: h[0].lanes[l.id].mind.skill,
      skillGain: l.skillGain,
      peakStrain: l.peakStrain,
      discoveries: l.discoveries,
    };
  });
  check(rows.length === m.count, 'strategy seats');
  return { id: m.id, label: strategyName(m), model: m.strategy?.model || '', ...flags, rows };
}

export function matchStrategies(a, b) {
  // Compare actual controllers including a possible memory treatment. An
  // unchanged native baseline is a valid condition even without a planner.
  check(
    aligns(a.manifest, b.manifest),
    'match. Use the same players, files, game clock, browser and roster seed'
  );
  const left = conditions(a),
    right = conditions(b);
  const decided = (x) => ['restarted', 'stopped'].includes(x.first);
  const rows = left.rows.map((l, i) => {
    const r = right.rows[i];
    check(l.seed === r.seed && r.number === l.number, 'game board match');
    const shared = Math.min(l.step, r.step);
    let changed = 0,
      first = null;
    for (let k = 1; k <= shared; k++) {
      const x = a.history[k].lanes[i],
        y = b.history[k].lanes[i];
      check(!x.heldFrame && !y.heldFrame && x.step === k && y.step === k, 'active frames');
      if (!same(controlInputs(x.plan), controlInputs(y.plan))) {
        changed++;
        first ??= k;
      }
    }
    return {
      number: l.number,
      name: l.player,
      seed: l.seed,
      first,
      shared,
      changed,
      paired: decided(l) && decided(r),
      left: l.first,
      right: r.first,
    };
  });
  const paired = rows.filter((x) => x.paired);
  const metrics = [...new Set(left.rows.flatMap((l) => Object.keys(l.metrics)))].filter((k) =>
    left.rows.every((l, i) => Number.isFinite(l.metrics[k]) && Number.isFinite(right.rows[i].metrics[k]))
  );
  const measures = metrics.map((key) => {
    const get = (z) => z.rows.map((row) => row.metrics[key]);
    const u = get(left),
      v = get(right),
      avg = (ns) => ns.reduce((s, x) => s + x, 0) / ns.length;
    return {
      key,
      left: avg(u),
      right: avg(v),
      higher: u.filter((n, i) => n > v[i]).length,
      tied: u.filter((n, i) => n === v[i]).length,
      lower: u.filter((n, i) => n < v[i]).length,
    };
  });
  const tally = (x, y) => paired.filter((z) => z.left === x && z.right === y).length;
  return {
    left,
    right,
    rows,
    measures,
    bothRetry: tally('restarted', 'restarted'),
    bothStop: tally('stopped', 'stopped'),
    leftOnly: tally('restarted', 'stopped'),
    rightOnly: tally('stopped', 'restarted'),
    paired: paired.length,
    excluded: rows.length - paired.length,
    changed: rows.filter((r) => r.changed).length,
  };
}
