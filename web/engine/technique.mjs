import { axes, check } from './population.mjs';

// An optional per-player learner over observed attempts. A selection is not
// a trial. Only unambiguous, resolved outcomes enter these sufficient statistics.
export function validMethods(methods) {
  check(
    Array.isArray(methods) &&
      methods.length >= 2 &&
      methods.length <= 8 &&
      methods.every(
        (m) =>
          typeof m.name === 'string' && m.name.length > 0 && m.name.length <= 36 && axes.includes(m.motive)
      ) &&
      new Set(methods.map((m) => m.name)).size === methods.length,
    'techniques'
  );
  return methods;
}

export function practice(agent, methods, mind, plan, signal, step) {
  agent.trials ??= methods.map(({ name, motive }) => ({ name, motive, success: 0, trials: 0 }));
  let last = null;
  if (signal !== null && signal !== undefined) {
    check(
      typeof signal === 'boolean' && Number.isInteger(plan?.technique) && methods[plan.technique],
      'technique result'
    );
    const row = agent.trials[plan.technique];
    row.trials++;
    if (signal) row.success++;
    last = { step, index: plan.technique, success: signal };
  }
  const total = agent.trials.reduce((s, t) => s + t.trials, 0);
  const rows = agent.trials.map((t, index) => {
    const n = t.trials;
    // Shrink toward two successes in three attempts. The diminishing bonus
    // encourages trying a less familiar technique. Never a human forecast.
    const estimate = (t.success + 2) / (n + 3);
    const base = mind.values[t.motive] / 100 + (mind.tactic === t.motive ? 0.14 : 0);
    const bonus = 0.35 * Math.sqrt(Math.log(1 + total) / (n + 1));
    const value = base + (mind.fixed ? 0 : 1.9 * (estimate - 2 / 3) + bonus);
    return { ...t, index, base, estimate, bonus, value };
  });
  const max = (key) => rows.reduce((a, b) => (b[key] > a[key] ? b : a)).index;
  // Give both arms an identical initial order for the same individual.
  // A method stays due until an attempt actually resolves. No outcome is
  // imputed if the session ends before the player has tried every method.
  agent.order ??= rows
    .slice()
    .sort((a, b) => b.base - a.base || a.index - b.index)
    .map((r) => r.index);
  const due = agent.order.find((i) => !rows[i].trials);
  const next = due ?? max('value'),
    prior = due ?? max('base');
  return { rows, last, total, next, prior, exploring: due !== undefined };
}
