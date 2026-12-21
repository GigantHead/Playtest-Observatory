import { BUILDS, HZ } from './course.mjs';
import { SKILLS, PROFILES, CONTROLLERS, JOBS } from './pilots.mjs';
import { summarize } from './analysis.mjs';
import { describePanel } from './roster.mjs';

function csvCell(value) {
  let s = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
  if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export const csv = (rows) =>
  !rows.length
    ? ''
    : [
        Object.keys(rows[0]).map(csvCell).join(','),
        ...rows.map((obj) =>
          Object.keys(rows[0])
            .map((key) => csvCell(obj[key]))
            .join(',')
        ),
      ].join('\r\n') + '\r\n';

export function runCSV(r) {
  return csv(
    r.results.map((row, i) => ({
      run: r.id,
      build: r.config.build,
      controller: r.pilots[i].controller,
      job: r.pilots[i].job,
      pilot: r.pilots[i].name,
      ...row,
    }))
  );
}
export function eventsCSV(r) {
  return csv(
    r.events.map((e) => ({
      run: r.id,
      event: e.id,
      tick: e.t,
      pilot: r.pilots[e.agent].name,
      audience: r.pilots[e.agent].key,
      seed: r.pilots[e.agent].seed,
      type: e.type,
      title: e.title,
      data: e.data,
    }))
  );
}
export function trialCSV(r) {
  return csv(
    r.pairRecords.flatMap((block) =>
      ['left', 'right'].flatMap((key, i) =>
        block[key].map((row) => ({
          blockSeed: block.seed,
          side: i ? 'B' : 'A',
          build: r.builds[i],
          controller: (r.config.roster[row.agent] ?? r.config).controller,
          seconds: r.config.seconds,
          job: (r.config.roster[row.agent] ?? r.config).job,
          ...row,
        }))
      )
    )
  );
}

export function runReport(r) {
  const { config: c, results, events, pilots } = r;
  const stats = summarize(results);
  const first = (x) => (x == null ? '—' : x.toFixed(2) + ' s');
  const pct = (x) => (x == null ? '—' : (x * 100).toFixed(1) + '%');
  const groups = c.profiles.map((p, i) => {
    const g = summarize(results.filter((row) => row.audience === p));
    return `| ${PROFILES[p].title}${i ? '' : ' (primary)'} | ${g.n} | ${g.finished} | ${g.cleared}/${g.attempts} | ${g.crystals}/${g.offers} | ${g.crashes} | ${g.lost.toFixed(2)} s |`;
  });
  const alerts = events.filter((e) => e.type === 'finding');
  const evidence = alerts.map(
    (e) =>
      `- ${e.id} · ${pilots[e.agent].name} · ${e.data.severity} · ${e.title}. Expected ${e.data.expected}, observed ${e.data.observed}. See ${e.data.source} at tick ${e.t}.`
  );
  const clean = (s) => String(s).replace(/[\r\n<>#|*_\[\]()`]/g, ' ');
  return [
    '# Sky Relay playtest',
    '',
    clean(c.question),
    '',
    'Intended audience · ' + clean(c.audience || PROFILES[c.profiles[0]].title),
    '',
    'Synthetic play · ' + BUILDS[c.build].title + ' · ' + r.status + ' · ' + r.created,
    '',
    'Recording `' +
      r.id +
      '` uses `' +
      r.engine +
      '`, base seed ' +
      c.seed +
      ', ' +
      r.ticks +
      ' ticks at ' +
      HZ +
      ' Hz.',
    describePanel(c) + ' · ' + c.length + ' gates · ' + c.seconds + ' seconds allowed.',
    '',
    '## Audience results',
    '',
    '| Audience | Pilots | Finished | Gates per attempt | Crystals per offer | Crashes | Mean wait |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...groups,
    '',
    'Overall gate success was ' +
      pct(stats.clearRate) +
      '. Median time to first clear among ' +
      stats.firstCount +
      ' pilots with a clear was ' +
      first(stats.first) +
      '. Median finish time among ' +
      stats.finished +
      ' finishers was ' +
      first(stats.median) +
      '.',
    '',
    '## Rule checks',
    '',
    ...(!alerts.length ? ['No violations recorded on the exercised paths.'] : evidence),
    '',
    'An alert is a measured disagreement with a declared rule. Replay inputs from the complete JSON recording. Verify on a fresh run before promoting to a regression test.',
    '',
    '## Pilots',
    '',
    ...results.map(
      (row, i) =>
        `- ${pilots[i].name} · ${PROFILES[row.audience].title} · ${SKILLS[row.skill].title} · ${CONTROLLERS[pilots[i].controller]} · ${JOBS[pilots[i].job]} · seed ${row.seed} · ${row.cleared} gates · ${row.crystals} crystals · ${row.crashes} collisions.`
    ),
    '',
    '## Human question',
    '',
    'Would the primary audience choose this version again after experiencing both? Keep ties, neither and uncertain answers. Story and social play were outside this exercise. These pilots supply no human enjoyment ratings.',
    '',
  ].join('\n');
}
