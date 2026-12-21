// Dimensionless, bounded features from the same observation available to the teacher.
// No future outcomes, planted defect labels, random slip flags or seed identifiers.
const clip = (x) => Math.max(-3, Math.min(3, x));
export function vector(o, values, k) {
  const [precision, planning, curiosity, tolerance] = values;
  const exit = o.target - o.y,
    gem = o.gemY - o.y;
  const speed = o.v,
    t = Math.max(1, o.dt),
    u = Math.max(1, o.gemTicks);
  return [
    (o.y - 85) / 80,
    speed / 4,
    (o.target - 85) / 80,
    (o.center - o.y) / 65,
    exit / 70,
    (exit - speed * 4.3) / 24,
    exit / (t * 3.5),
    t / 80,
    t / k.delay / 6,
    t <= k.delay ? 1 : 0,
    o.gap / 20,
    (o.gemY - 85) / 80,
    gem / 70,
    (gem - speed * 4.3) / 24,
    gem / (u * 3.5),
    o.gemTicks / 60,
    o.gemTicks <= k.delay ? 1 : 0,
    o.possible ? 1 : 0,
    (o.target - o.gemY) / 60,
    Math.abs(o.gemY - o.target) / (3.6 * Math.max(12, o.dt - o.gemTicks)),
    o.seen / 2,
    k.delay / 10,
    k.horizon / 60,
    precision / 100,
    planning / 100,
    curiosity / 100,
    tolerance / 100,
  ].map(clip);
}

// Observable goal and planning assumptions shared with the reference policy.
// These describe the task before any steering command or future outcome is known.
export function goalInputs(o, seek, horizon) {
  return [Number(seek), horizon / 80, Number(o.dt <= horizon)];
}
