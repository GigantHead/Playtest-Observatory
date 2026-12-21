import { PROBE_METRICS, PROBE_POLICIES, STUDY_LENGTH, STUDY_SECONDS } from './probes.mjs';
import { mean, wilson } from './analysis.mjs';
import { HZ } from './course.mjs';
import { Session } from './session.mjs';

// Joint strata only. Changing an axis creates a new row, including targeted vs unranked cases.
// Reports preserve all answer options and the participant count as well as the response count.
export function responseGroups(records) {
  const groups = new Map();
  for (const r of records) {
    const key = JSON.stringify([
      r.audience,
      r.skill,
      r.traits[r.audience],
      r.target,
      r.target ? r.seed : null,
      r.builds,
      r.selection?.mode ?? 'manual',
      r.selection?.plan?.metric,
      r.selection ? (r.selection.plan.panel ?? 'original') : null,
      r.selection?.plan?.profile,
      r.selection?.plan?.skill,
      r.selection?.plan?.traits,
    ]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()].map((rows) => {
    const eligible = rows.filter((r) => r.prediction !== 'none' && ['A', 'B'].includes(r.choice));
    const paired = rows.filter((r) => r.outcomes.every((o) => Number.isInteger(o.enjoyment)));
    const prefer = { A: 0, B: 0, tied: 0 };
    for (const {
      outcomes: [a, b],
    } of paired) {
      prefer[a.enjoyment > b.enjoyment ? 'A' : b.enjoyment > a.enjoyment ? 'B' : 'tied']++;
    }
    return {
      rows,
      participants: new Set(rows.map((x) => x.participant)).size,
      sensitivity: responseAudit(rows),
      eligible: eligible.length,
      correct: eligible.filter((x) => x.prediction === x.choice).length,
      prefer,
      rated: paired.length,
      challenge: ['low', 'fit', 'high'].map((key) =>
        [0, 1].map((i) => rows.filter((r) => r.outcomes[i].challenge === key).length)
      ),
    };
  });
}

// Keep every response. Summarize what would change if exact patterns counted once per code.
export function responseAudit(rows) {
  const patterns = new Set(),
    courses = new Set(),
    first = new Map();
  const all = [],
    unique = [];
  const earlier = rows.slice().sort((a, b) => a.created.localeCompare(b.created));
  for (const r of earlier) {
    const key = JSON.stringify([
      r.participant,
      r.choice,
      r.reason,
      ...r.outcomes.flatMap((o) => [o.enjoyment, o.challenge]),
    ]);
    const novel = !patterns.has(key);
    patterns.add(key);
    courses.add(JSON.stringify([r.participant, r.seed]));
    if (!['A', 'B'].includes(r.choice)) continue;
    const value = Number(r.choice === 'B');
    all.push(value);
    if (novel) unique.push(value);
    if (!first.has(r.participant)) first.set(r.participant, value);
  }
  const choices = (values) => ({ b: values.filter(Boolean).length, n: values.length });
  const one = choices([...first.values()]);
  return {
    repeatedAnswers: rows.length - patterns.size,
    repeatedCourses: rows.length - courses.size,
    all: choices(all),
    unique: choices(unique),
    one,
    interval: wilson(one.b, one.n),
  };
}

// A check of behavior prediction for one actual profile, independent of any prediction of preference.
// Compute one error per code, then weight codes equally within the stratum.
export function calibration(rows, metric) {
  if (!Object.hasOwn(PROBE_METRICS, metric)) throw Error('Invalid behavior measure');
  const result = {};
  const change = (pair) => (pair[1][metric] - pair[0][metric]) / (metric === 'idleTicks' ? HZ : 1);
  for (const controller of [...PROBE_POLICIES, 'varied', 'guided']) {
    const grouped = new Map();
    for (const r of rows) {
      const played = r.builds.map(
        (build) =>
          new Session(
            {
              count: 1,
              profiles: [r.audience],
              // The four-question version omits two inputs that Sky Relay never uses.
              traits: r.target ? { custom: [...r.traits.custom, 50, 50] } : r.traits,
              skill: r.skill,
              controller,
              build,
              seed: r.seed,
              length: STUDY_LENGTH,
              seconds: STUDY_SECONDS,
            },
            false
          )
            .advance(Infinity)
            .rows()[0]
      );
      const id = r.participant;
      if (!grouped.has(id)) grouped.set(id, []);
      grouped.get(id).push(Math.abs(change(played) - change(r.outcomes)));
    }
    result[controller] = mean([...grouped.values()].map(mean));
  }
  return result;
}
