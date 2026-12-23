// Choose a review order using the two CPU runs alone. Only then measure
// coverage on an additional controller. No player feedback enters this rule.
const resolved = (x) => x === 'restarted' || x === 'stopped';
const different = (a, b) => resolved(a) && resolved(b) && a !== b;
export function orderGroups(pairs) {
  const byGroup = new Map();
  for (const p of pairs) {
    const g = byGroup.get(p.group) || {
      group: p.group,
      n: 0,
      conflicts: 0,
      open: 0,
      changed: 0,
      fraction: 0,
    };
    g.n++;
    if (!resolved(p.left) || !resolved(p.right)) g.open++;
    if (different(p.left, p.right)) g.conflicts++;
    if (p.changed) g.changed++;
    g.fraction += p.shared ? p.changed / p.shared : 0;
    byGroup.set(p.group, g);
  }
  const ranked = [...byGroup.values()]
    .map((g) => ({ ...g, fraction: g.fraction / g.n }))
    .sort(
      (a, b) =>
        b.conflicts - a.conflicts ||
        b.open - a.open ||
        b.changed - a.changed ||
        b.fraction - a.fraction ||
        a.group - b.group
    );
  const budget = Math.ceil(ranked.length / 5);
  return {
    ranked,
    selected: ranked.slice(0, budget).map((g) => g.group),
    randomShare: ranked.length ? budget / ranked.length : null,
  };
}
const cases = (study, controller) => {
  const a = controller + '-fresh',
    b = '0-fresh';
  const rows = study.comparisons.find((c) => c.a === a && c.b === b)?.rows;
  if (rows?.length !== study.profiles) throw Error('Missing fresh comparison.');
  return rows.map((r, i) => ({
    ...r,
    left: study.visits[a][i].first,
    right: study.visits[b][i].first,
    group: 1 + Math.floor(i / study.config.count),
  }));
};
export function reviewBudget(study) {
  const scout = study.planners.findIndex((p) => p.id === 'scout');
  if (scout < 1) return null;
  const cpu = cases(study, scout),
    order = orderGroups(cpu);
  const chosen = new Set(order.selected);
  const extra = [];
  for (const [i, p] of study.planners.entries()) {
    if (!i || i === scout) continue;
    const after = cases(study, i);
    const coverage = (keep) => {
      const all = after.filter(keep);
      const captured = all.filter((r) => chosen.has(r.group)).length;
      return { total: all.length, captured, missed: all.length - captured };
    };
    extra.push({
      controller: i,
      label: p.label,
      model: p.model,
      changed: coverage((r) => r.changed > 0),
      decisions: coverage((r) => different(r.left, r.right)),
      surprises: coverage((r, j) => different(r.left, r.right) && cpu[j].left === r.right),
      open: coverage((r) => !resolved(r.left) || !resolved(r.right)),
    });
  }
  return { ...order, profiles: cpu.length, reviewed: cpu.filter((r) => chosen.has(r.group)).length, extra };
}
