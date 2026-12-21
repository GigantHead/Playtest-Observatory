import { csv } from './outputs.mjs';

export const kinds = {
  state: 'State',
  input: 'Controls',
  metrics: 'Metrics',
  events: 'Events',
  outcome: 'Status',
  alerts: 'Alerts',
  clock: 'Time',
  explanation: 'Goal or reason',
};
const keys = (row) => row.last.flatMap((l) => Object.keys(l.metrics));
export const measures = (rows) => [...new Set(rows.flatMap(keys))];
export function contrast(row, key) {
  const [a, b] = row.last.map((l) => (Object.hasOwn(l.metrics, key) ? l.metrics[key] : null));
  return { a, b, delta: a != null && b != null && Number.isFinite(b - a) ? b - a : null };
}
export function pairCSV(data) {
  return csv(
    data.pairs.flatMap((r) => {
      const metrics = measures([r]);
      return (metrics.length ? metrics : [null]).map((key) => ({
        phase: data.status,
        recordingA: data.sources[0].id,
        recordingB: data.sources[1].id,
        buildA: data.sources[0].gameHash,
        buildB: data.sources[1].gameHash,
        policy: data.sources[0].policyHash,
        pilot: r.name,
        lane: r.id,
        seed: r.seed,
        assignment: r.lens,
        audience: r.audience,
        sharedSamples: r.shared,
        differentSamples: r.differing,
        ...Object.fromEntries(Object.entries(r.first).map(([k, v]) => ['first_' + k, v])),
        stepsA: r.last[0].step,
        stepsB: r.last[1].step,
        msA: r.last[0].ms,
        msB: r.last[1].ms,
        terminalA: r.last[0].terminal,
        terminalB: r.last[1].terminal,
        statusA: r.last[0].status,
        statusB: r.last[1].status,
        alertsA: r.alerts[0],
        alertsB: r.alerts[1],
        eventsA: r.events[0],
        eventsB: r.events[1],
        metric: key,
        ...(key == null ? { a: null, b: null, delta: null } : contrast(r, key)),
      }));
    })
  );
}

export function matchStep(row, filter, query) {
  if (filter === 'different' && !row.changes?.length) return false;
  if (filter === 'single' && row.changes !== null) return false;
  if (filter === 'events' && !row.samples.some((s) => s?.events.length)) return false;
  if (filter === 'alerts' && !row.samples.some((s) => s?.alerts.length)) return false;
  if (filter === 'input' && !row.changes?.includes('input')) return false;
  if (filter === 'metrics' && !row.changes?.includes('metrics')) return false;
  if (filter === 'terminal' && !row.samples.some((s) => s?.terminal)) return false;
  return !query || JSON.stringify(row).toLowerCase().includes(query.trim().toLowerCase());
}

// A missing or finished lane breaks its line. The chart only uses active measurements.
export function chartData(rows, key) {
  if (key == null) return null;
  const points = [0, 1].map((i) =>
    rows.map((r) => {
      const m = r.samples[i]?.metrics;
      return m && Object.hasOwn(m, key) ? m[key] : null;
    })
  );
  const values = points.flat().filter(Number.isFinite);
  if (!values.length) return null;
  const low = Math.min(...values),
    high = Math.max(...values);
  if (!Number.isFinite(high - low)) return null;
  const x = (step) => Number(((step / Math.max(1, rows.length - 1)) * 680 + 10).toFixed(2));
  const y = (v) => (low === high ? 53 : Number((96 - ((v - low) / (high - low)) * 86).toFixed(2)));
  const series = points.map((line) => {
    const paths = [];
    for (const [step, v] of line.entries()) {
      if (!Number.isFinite(v)) continue;
      if (!Number.isFinite(line[step - 1])) paths.push([]);
      paths.at(-1).push([x(step), y(v)]);
    }
    return paths;
  });
  return { low, high, series };
}
