// Aggregate one observation per player per treatment. Exposure to an ending
// depends on the policy, so a retry comparison has its own paired denominator.
export function visitMetrics(study) {
  const rows = Object.values(study.visits);
  return Object.keys(rows[0][0].metrics).filter((key) =>
    rows.every((group) => group.every((r) => Number.isFinite(r.metrics[key])))
  );
}
const sum = (rows, fn) => rows.reduce((s, row) => s + Number(fn(row)), 0);
const average = (rows, fn) => (rows.length ? sum(rows, fn) / rows.length : null);
const resolved = (r) => r.first === 'restarted' || r.first === 'stopped';
export function byVisit(study, metric, keep = () => true) {
  return Object.entries(study.visits).map(([key, rows]) => {
    const data = rows.filter(keep),
      eligible = data.filter(resolved),
      [index, visit] = key.split('-');
    return {
      key,
      planner: study.planners[Number(index)].label,
      visit,
      count: data.length,
      metric: average(data, (r) => r.metrics[metric]),
      skill: average(data, (r) => r.startSkill),
      checks: sum(data, (r) => r.checks),
      different: sum(data, (r) => r.changed),
      delay: sum(data, (r) => r.delay),
      eligible: eligible.length,
      restarted: sum(eligible, (r) => r.first === 'restarted'),
    };
  });
}
export function contrast(study, comparison, metric, keep = () => true) {
  const { a, b } = comparison;
  const rows = comparison.rows
    .map((r, i) => {
      const x = study.visits[a][i],
        y = study.visits[b][i];
      return {
        ...r,
        number: x.number,
        name: x.player,
        tier: x.tier,
        persona: x.persona,
        seed: x.seed,
        seat: x.seat,
        left: x.recording,
        right: y.recording,
        firstA: x.first,
        firstB: y.first,
        paired: resolved(x) && resolved(y),
        startingSkillA: x.startSkill,
        startingSkillB: y.startSkill,
        valueA: x.metrics[metric],
        valueB: y.metrics[metric],
        delta: x.metrics[metric] - y.metrics[metric],
      };
    })
    .filter((r, i) => keep(study.visits[a][i]));
  const paired = rows.filter((r) => r.paired);
  return {
    rows,
    count: rows.length,
    paired: paired.length,
    higher: sum(rows, (r) => r.delta > 0),
    same: sum(rows, (r) => r.delta === 0),
    lower: sum(rows, (r) => r.delta < 0),
    mean: average(rows, (r) => r.delta),
    different: sum(rows, (r) => r.changed > 0),
    both: sum(paired, (r) => r.firstA === 'restarted' && r.firstB === 'restarted'),
    neither: sum(paired, (r) => r.firstA === 'stopped' && r.firstB === 'stopped'),
    onlyA: sum(paired, (r) => r.firstA === 'restarted' && r.firstB !== 'restarted'),
    onlyB: sum(paired, (r) => r.firstB === 'restarted' && r.firstA !== 'restarted'),
  };
}
