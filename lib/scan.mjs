import { randomUUID } from 'node:crypto';
import { method } from './agent-runtime.mjs';
import { digest } from './agent-memory.mjs';
import { openGame } from './bridge.mjs';
import { createCatalog } from './agent-catalog.mjs';
import { selectReview, captureControls, compareSample } from './sampled-review.mjs';
import { check, mixSeed } from '../web/engine/population.mjs';
import { conditions, matchStrategies } from '../web/engine/strategy-match.mjs';
import { version } from './project.mjs';
import { orderGroups } from '../web/engine/review-budget.mjs';

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const average = (xs) => (xs.length ? sum(xs) / xs.length : null);
const definite = (x) => ['restarted', 'stopped'].includes(x);
const label = (d) => d.label + (d.model ? ' · ' + d.model : '');
const testMetric = (value, a) =>
  Number.isFinite(value) &&
  (a.min === undefined || value >= a.min) &&
  (a.max === undefined || value <= a.max);
export function assertions(rows, rules) {
  return rules.map((rule) => {
    const failed = rows.filter((r) => !testMetric(r.metrics[rule.metric], rule));
    const pass = rows.length - failed.length,
      missing = rows.filter((r) => !Number.isFinite(r.metrics[rule.metric])).length;
    return {
      ...rule,
      total: rows.length,
      pass,
      missing,
      ok: !missing && pass / rows.length >= rule.share,
      failed: failed.map((x) => x.number),
    };
  });
}
function arm(d) {
  const { id, model, fingerprint } = d;
  return { id, model, fingerprint, label: label(d), accepted: 0, changed: 0, rows: [] };
}
function finish(arm, rules) {
  const rows = arm.rows;
  const metrics = [...new Set(rows.flatMap((r) => Object.keys(r.metrics)))];
  const checks = assertions(rows, rules);
  const alerts = sum(rows.map((r) => r.alerts));
  return {
    ...arm,
    checks,
    alerts,
    ok: alerts === 0 && checks.every((x) => x.ok),
    metrics: metrics.map((metric) => {
      const xs = rows.map((r) => r.metrics[metric]).filter(Number.isFinite);
      return { metric, n: xs.length, mean: average(xs), min: Math.min(...xs), max: Math.max(...xs) };
    }),
    retries: rows.filter((r) => r.first === 'restarted').length,
    resolved: rows.filter((r) => definite(r.first)).length,
  };
}
function seat(r, row, id, group, record) {
  const alerts = r.history.flatMap((f) => f.lanes[id].alerts.map((alert) => ({ step: f.index, alert })));
  return {
    group,
    seat: id + 1,
    number: row.number,
    profile: row.persona,
    skill: row.tier,
    seed: row.seed,
    first: row.first,
    step: row.step,
    ms: row.ms,
    metrics: row.metrics,
    moments: row.moments,
    alerts: alerts.length,
    firstAlert: alerts[0] ?? null,
    discoveries: row.discoveries,
    skillGain: row.skillGain,
    peakStrain: row.peakStrain,
    recording: record ? r.manifest.id : null,
  };
}
function rank(row) {
  return row.alerts ? 0 : row.failed.length ? 1 : row.conflict ? 2 : row.open ? 3 : row.changed ? 4 : 5;
}
function matches(arms, rules, comparisons) {
  for (const { controller, rows } of comparisons) {
    for (const [k, row] of rows.entries()) {
      const a = arms[0].rows[k],
        b = arms[controller].rows[k];
      const when = a.firstAlert?.step ?? b.firstAlert?.step ?? row.first ?? Math.min(a.step, b.step);
      row.alerts = a.alerts + b.alerts;
      row.failed = rules
        .filter((rule) => [a, b].some((l) => !testMetric(l.metrics[rule.metric], rule)))
        .map((x) => x.metric);
      row.open = !row.paired;
      row.conflict = row.paired && row.left !== row.right;
      row.group = a.group;
      row.seat = a.seat;
      row.profile = a.profile;
      row.cause = [
        'Pilot alert',
        'Metric outside range',
        'Different retry',
        'Open choice',
        'Different inputs',
        'Same controls',
      ][rank(row)];
      if (a.recording)
        row.replay =
          '/live.html?' +
          new URLSearchParams({
            view: 'results',
            recording: a.recording,
            compare: b.recording,
            screen: a.seat,
            step: when,
          });
    }
  }
  const cases = comparisons
    .flatMap((c) => c.rows.map((r) => ({ ...r, controller: c.controller })))
    .filter((r) => rank(r) < 5);
  const byCase = (a, b) =>
    rank(a) - rank(b) || b.changed - a.changed || a.number - b.number || a.controller - b.controller;
  return cases.sort(byCase).slice(0, 20);
}

// A quick first pass. No practice, writes to agent memory or online planners.
// Every arm starts from the same identity, board and goal distribution.
export async function scan(
  project,
  {
    planners = [],
    reviewPlanner,
    reviewSeed,
    group = null,
    record = false,
    agents,
    signal,
    progress = () => {},
  } = {}
) {
  const { config, board, checks, assertions: rules } = project;
  const count = config.pool || config.count;
  const groups = Math.ceil(count / config.count);
  check(
    group === null || (Number.isInteger(group) && group > 0 && group <= groups),
    'group. Choose 1 through ' + groups
  );
  check(planners.length <= 5, 'number of additional planners');
  check(
    !reviewPlanner || (groups > 1 && group === null),
    'review. Scan at least two groups without --group'
  );
  check(
    reviewSeed === undefined ||
      (reviewPlanner && Number.isSafeInteger(reviewSeed) && reviewSeed >= 0 && reviewSeed <= 2147483647),
    'review seed. Use --review-planner and an integer from 0 to 2147483647'
  );
  const catalog = await createCatalog({ config: agents, online: false });
  const descriptors = [];
  let bridge, sample;
  const abort = () => bridge?.control({ action: 'stop' }).catch(() => {});
  const id = randomUUID(),
    created = new Date().toISOString();
  let browser, revision, info, arms, comparisons;
  try {
    for (const p of [
      { id: 'native' },
      { id: 'scout' },
      ...planners,
      ...(reviewPlanner ? [reviewPlanner] : []),
    ]) {
      check(
        catalog.list().some((t) => t.id === p.id && !t.remote && t.ready),
        'local planner'
      );
      const d = (await catalog.prepare(p.id, p.model, { preview: true, signal })).details;
      check(
        !d.remote && !descriptors.some((x) => x.fingerprint === d.fingerprint),
        'remote or duplicate controller'
      );
      descriptors.push(d);
    }
    const reviewer = reviewPlanner ? descriptors.pop() : null;
    arms = descriptors.map(arm);
    comparisons = arms.slice(1).map((_, i) => ({ controller: i + 1, rows: [] }));
    bridge = await openGame({ ...project, catalog, summarizeOnly: !record, fast: true });
    signal?.addEventListener('abort', abort, { once: true });
    info = bridge.info();
    const play = async (j, d, output, stage) => {
      signal?.throwIfAborted();
      const mix = { ...config, offset: (j - 1) * config.count };
      const plan = { id: d.id, model: d.model, checks, memory: 'off', board };
      await bridge.control({ action: 'start', mix, plan });
      await bridge.wait();
      signal?.throwIfAborted();
      const r = bridge.report(),
        m = r.manifest;
      if (r.status !== 'complete') throw Error(r.problem || 'Incomplete scan');
      browser ??= m.browser;
      revision ??= m.strategy.revision;
      check(
        browser === m.browser &&
          revision === m.strategy.revision &&
          m.strategy.fingerprint ===
            digest(JSON.stringify([method, d.fingerprint, d.id === 'native' ? 0 : checks])) &&
          m.strategy.remote === false &&
          m.strategy.prior.every((x) => x === null),
        'controller, browser or memory changed'
      );
      const rows = conditions(r);
      output.rows.push(...rows.rows.map((row, i) => seat(r, row, i, j, record)));
      output.accepted += rows.accepted;
      output.changed += rows.changed;
      progress({ group: j, groups, controller: label(d), played: rows.rows.length, stage });
      return { r, rows };
    };
    const snapshots = new Map();
    for (let j = 1; j <= groups; j++) {
      if (group !== null && j !== group) continue;
      let native;
      if (reviewer) snapshots.set(j, []);
      for (const [index, d] of descriptors.entries()) {
        const { r, rows } = await play(j, d, arms[index], 'scan');
        if (reviewer && index < 2) snapshots.get(j).push(captureControls(r, rows));
        if (!index) native = { ...r, history: r.history.slice() };
        else
          comparisons[index - 1].rows.push(
            ...matchStrategies(native, r).rows.map((x) => ({ ...x, group: j }))
          );
      }
    }
    if (reviewer) {
      const order = selectReview(comparisons[0].rows, reviewSeed ?? mixSeed(config.seed, 71033) >>> 1);
      const keep = new Set([...order.selected, ...order.random]);
      for (const j of snapshots.keys()) if (!keep.has(j)) snapshots.delete(j);
      sample = { ...order, parts: [] };
      const parts = ['selected', 'random'].map((kind) => ({
        kind,
        arm: arm(reviewer),
        native: [],
        scout: [],
      }));
      const selected = new Set(order.selected);
      // Interleave by roster position. Never let review output change the selection.
      for (const [j, [base, scout]] of snapshots) {
        const part = parts[Number(!selected.has(j))];
        const { r, rows } = await play(j, reviewer, part.arm, part.kind);
        part.native.push(...compareSample(base, r, rows, j));
        part.scout.push(...compareSample(scout, r, rows, j));
        snapshots.delete(j);
      }
      for (const { kind, arm: a, native, scout } of parts) {
        const reviewed = finish(a, rules);
        reviewed.label += kind === 'selected' ? ' · flagged groups' : ' · random groups';
        const chosen = new Set(order[kind]);
        const priority = matches(
          [{ rows: arms[0].rows.filter((x) => chosen.has(x.group)) }, reviewed],
          rules,
          [{ controller: 1, rows: native }]
        );
        sample.parts.push({ kind, reviewed, native, scout, priority });
      }
    }
  } finally {
    signal?.removeEventListener('abort', abort);
    catalog.close();
    await bridge?.close();
  }
  const { gameHash, policyHash, title, personas } = info;
  const controllers = arms.map((a) => finish(a, rules));
  const priority = matches(controllers, rules, comparisons);
  const unsupported = personas.unsupported.filter((i) => config.weights[i - 1]);
  const changed = comparisons.map((c) => c.rows.filter((r) => r.changed).length);
  return {
    schema: 'the-gauntlet/scan/1',
    version,
    source: 'simulation',
    title,
    id,
    created,
    browser,
    game: gameHash,
    pilot: policyHash,
    engine: personas.modelHash,
    strategy: revision,
    config,
    board,
    checks,
    group,
    record,
    profiles: arms[0].rows.length,
    controllers,
    comparisons,
    priority,
    changed,
    unsupported,
    ...(personas.highlights ? { highlights: personas.highlights } : {}),
    review: orderGroups(comparisons[0].rows),
    ...(sample ? { sample } : {}),
    ok: controllers.every((c) => c.ok) && (!sample || sample.parts.every((p) => p.reviewed.ok)),
    note: 'First ending or last active step. Missing metrics and pilot alerts fail the scan. Different controls are leads for review, not failures. No human evidence.',
  };
}
const escapeXml = (s) =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
export function junit(result) {
  const checks = [...result.controllers, ...(result.sample?.parts || []).map((p) => p.reviewed)].flatMap(
    (c, i) => [
      { name: i + ' · ' + c.label + ' · pilot alerts', ok: !c.alerts, message: c.alerts + ' alerts' },
      ...c.checks.map((x, j) => ({
        name: i + ' · ' + c.label + ' · ' + j + ' · ' + x.metric,
        ok: x.ok,
        message:
          x.pass +
          '/' +
          x.total +
          ' matched, ' +
          x.missing +
          ' missing, required ' +
          x.share +
          '. Review seats in summary.json.',
      })),
    ]
  );
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<testsuite name="Gauntlet" tests="${checks.length}" failures="${checks.filter((c) => !c.ok).length}">\n${checks.map((c) => `  <testcase classname="Gauntlet" name="${escapeXml(c.name)}">${c.ok ? '' : `<failure message="${escapeXml(c.message)}"/>`}</testcase>`).join('\n')}\n</testsuite>\n`
  );
}
export function scanRows(result) {
  const parts = result.sample?.parts || [];
  return [...result.controllers, ...parts.map((p) => p.reviewed)].flatMap((c, i) =>
    c.rows.map((r, j) => {
      const extra = parts[i - result.controllers.length];
      const pair = extra ? extra.native[j] : i ? result.comparisons[i - 1].rows[j] : null;
      return {
        scan: result.id,
        controller: c.label,
        group: r.group,
        seat: r.seat,
        player: r.number,
        profile: r.profile,
        skill: r.skill,
        board: r.seed,
        outcome: r.first,
        step: r.step,
        alerts: r.alerts,
        firstChange: pair?.first,
        changes: pair?.changed,
        shared: pair?.shared,
        ...Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => ['metric.' + k, v])),
      };
    })
  );
}
