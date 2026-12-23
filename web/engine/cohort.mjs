import { outcomes } from './motivation.mjs';
import { matchReports } from './matched.mjs';
import { check } from './population.mjs';

// Each person contributes one first opportunity. An episode, browser frame
// or matching control must never become an extra independent person.
function describe(report) {
  check(report.status === 'complete' && report.history.length === report.steps + 1, 'finished cohort run');
  const { personas } = report.manifest;
  return outcomes(report.history).rows.map((row) => {
    const p = personas.lanes[row.id];
    const observations = report.history.map((f) => f.lanes[row.id]).filter((l) => !l.heldFrame);
    const last = observations.at(-1),
      initial = observations[0];
    const first = row.decisions[0];
    const lesson = observations.find((l) => l.mind.practice?.next !== l.mind.practice?.prior);
    return {
      number: p.number,
      identity: p.identity,
      card: p.key,
      cell: p.cell + 1,
      name: p.name,
      lens: p.lens,
      setting: p.knob,
      tier: p.tier,
      skill: p.skill,
      gameSeed: row.seed,
      partial: personas.unsupported.includes(p.card),
      mode: personas.config.adapt ? 'adaptive' : 'fixed',
      initialGoal: initial.mind.tactic,
      finalGoal: last.mind.tactic,
      first: row.first,
      firstAt: first?.at ?? null,
      firstMs: first?.ms ?? null,
      margin: first?.margin ?? null,
      driver: first?.reason ?? null,
      // Preserve the signed first-choice breakdown for a sensitivity check.
      // Older compact studies have only the total and the leading term.
      firstTerms: first?.terms ?? null,
      firstMetrics: first ? observations.find((l) => l.step === first.at)?.metrics : null,
      starts: row.visits,
      retries: row.restarts,
      goals: row.switches,
      skillGain: row.skillGain,
      peakFriction: row.peakStrain,
      discoveries: row.discoveries,
      activeSteps: last.step,
      ms: last.ms,
      initial: row.initial,
      final: row.values,
      metrics: row.metrics,
      totals: row.totals,
      ...(last.mind.practice
        ? {
            firstDifferentRecommendation: lesson?.step ?? null,
            techniques: last.mind.practice.rows.map(({ name, trials, success }) => ({
              name,
              trials,
              success,
            })),
          }
        : {}),
    };
  });
}
export function summarizeGroup(first, second) {
  const runs = second ? [first, second] : [first];
  const result = { manifests: runs.map((r) => r.manifest), rows: runs.flatMap(describe) };
  if (second) {
    const matched = matchReports(first, second);
    result.pairs = matched.rows.map((row) => ({
      ...row,
      number: first.manifest.personas.lanes[row.id].number,
    }));
  }
  return result;
}
function tally(rows) {
  const count = (k) => rows.filter((t) => t.first === k).length;
  const stopped = count('stopped'),
    restarted = count('restarted');
  return {
    profiles: rows.length,
    restarted,
    stopped,
    eligible: stopped + restarted,
    pending: count('pending'),
    unreached: count('unreached'),
    changedGoal: rows.filter((t) => t.goals > 0).length,
    totalGoalChanges: rows.reduce((a, r) => a + r.goals, 0),
    starts: rows.reduce((a, r) => a + r.starts, 0),
    ...(rows.some((t) => t.techniques)
      ? { differentRecommendation: rows.filter((r) => r.firstDifferentRecommendation != null).length }
      : {}),
  };
}
export function summarizePool(groups, config, matched) {
  const all = groups.flatMap((g) => g.rows);
  const expected = config.pool || config.count;
  const modes = matched ? ['adaptive', 'fixed'] : [config.adapt ? 'adaptive' : 'fixed'];
  check(all.length === expected * modes.length, 'cohort size');
  const summary = {};
  for (const mode of modes) {
    const rows = all.filter((t) => t.mode === mode).sort((a, b) => a.number - b.number);
    check(rows.length === expected && rows.every((x, i) => x.number === i + 1), 'unique cohort positions');
    const by = (key) =>
      Object.fromEntries(
        [...new Set(rows.map((r) => r[key]))]
          .sort()
          .map((k) => [k, tally(rows.filter((r) => r[key] === k))])
      );
    summary[mode] = { ...tally(rows), byCard: by('card'), byGoal: by('initialGoal'), bySkill: by('tier') };
  }
  if (matched) {
    const pairs = groups.flatMap((g) => g.pairs).sort((a, b) => a.number - b.number);
    check(pairs.length === expected && pairs.every((p, i) => p.number === i + 1), 'matched cohort');
    const both = pairs.filter((r) => r.paired);
    summary.matched = {
      eligible: both.length,
      excluded: pairs.length - both.length,
      bothRestarted: both.filter((r) => r.adaptive === 'restarted' && r.fixed === 'restarted').length,
      bothStopped: both.filter((r) => r.adaptive === 'stopped' && r.fixed === 'stopped').length,
      adaptiveOnly: both.filter((r) => r.adaptive === 'restarted' && r.fixed === 'stopped').length,
      fixedOnly: both.filter((r) => r.adaptive === 'stopped' && r.fixed === 'restarted').length,
      changedInputs: pairs.filter((r) => r.changed > 0).length,
    };
  }
  return summary;
}
