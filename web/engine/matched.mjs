import { outcomes } from './motivation.mjs';
const aligned = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function twin(a, b) {
  if (!a?.personas || !b?.personas || a.id === b.id || a.replayOf || b.replayOf || a.strategy || b.strategy)
    return false;
  const plain = ({ adapt, name, ...d }) => d;
  const lane = ({ adapt, ...d }) => d;
  return (
    a.personas.config.adapt !== b.personas.config.adapt &&
    ['gameHash', 'policyHash', 'count', 'steps', 'seed', 'revision', 'stepMs', 'browser'].every(
      (k) => a[k] === b[k]
    ) &&
    a.personas.modelHash === b.personas.modelHash &&
    aligned(a.viewport, b.viewport) &&
    aligned(plain(a.personas.config), plain(b.personas.config)) &&
    aligned(a.personas.lanes.map(lane), b.personas.lanes.map(lane))
  );
}
export function controlInputs(p) {
  return p ? [p.hold, p.tap, p.clicks, p.point, p.button, p.ms] : null;
}
export function matchReports(a, b) {
  if (a.status !== 'complete' || b.status !== 'complete' || !twin(a.manifest, b.manifest))
    throw Error('Use two complete, opposite modes with identical starts, model and limits.');
  const [adaptive, fixed] = a.manifest.personas.config.adapt ? [a, b] : [b, a];
  const ac = outcomes(adaptive.history),
    fx = outcomes(fixed.history);
  const eligible = (x) => x === 'stopped' || x === 'restarted';
  const rows = ac.rows.map((l, i) => {
    const other = fx.rows[i],
      paired = eligible(l.first) && eligible(other.first);
    let firstInput = null,
      shared = 0,
      changed = 0;
    for (let k = 1; k < Math.min(adaptive.history.length, fixed.history.length); k++) {
      const u = adaptive.history[k].lanes[i],
        v = fixed.history[k].lanes[i];
      if (u.heldFrame || v.heldFrame) break;
      shared++;
      if (!aligned(controlInputs(u.plan), controlInputs(v.plan))) {
        firstInput ??= k;
        changed++;
      }
    }
    return {
      id: i,
      name: l.name,
      adaptive: l.first,
      fixed: other.first,
      paired,
      firstInput,
      shared,
      changed,
    };
  });
  const both = rows.filter((l) => l.paired);
  return {
    rows,
    eligible: both.length,
    changed: both.filter((x) => x.adaptive !== x.fixed).length,
    adaptive: adaptive.manifest.id,
    fixed: fixed.manifest.id,
  };
}

// A viewer may have a newer pilot than a saved recording. Reading a historical
// pair remains useful, but re-running a condition needs the original files.
export function canRepeat(manifest, host) {
  return Boolean(
    manifest?.personas &&
    host?.personas &&
    !host.archive &&
    !manifest.replayOf &&
    manifest.personas.config.count <= host.personas.limit &&
    manifest.gameHash === host.gameHash &&
    manifest.policyHash === host.policyHash &&
    manifest.revision === host.revision &&
    manifest.personas.modelHash === host.personas.modelHash
  );
}
