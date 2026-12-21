// A separate, operator-selected excerpt for external games. No game-supplied text goes into the draft.
export const labels = {
  score: 'Points',
  progress: 'Progress',
  remaining: 'Remaining',
  health: 'Health',
  rewards: 'Rewards',
  targets: 'Targets hit',
  errors: 'Mistakes',
  actions: 'Actions',
  travel: 'Distance',
  resource: 'Resources',
  measure: 'Measure',
};
export const questions = {
  progress: 'How closely do the two measures track each other?',
  recovery: 'What would you test next about recovery?',
  contrast: 'What comparison would distinguish the two strategies?',
  stability: 'What follow-up could check consistency?',
};
const number = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(6))) : 'unavailable');
const valid = (ok, msg) => {
  if (!ok) throw Error(msg);
};

// The report can contain held frames for a pilot that ended earlier than its peers.
// Always reference the active observation, even if only a final state is on screen.
export function browserPacket(report, { at, start = 0, ids, metrics, question }) {
  const { history, manifest } = report;
  valid(
    Number.isSafeInteger(at) &&
      at >= 0 &&
      at < history.length &&
      Number.isSafeInteger(start) &&
      start >= 0 &&
      start <= at,
    'Choose an earlier start within the displayed steps.'
  );
  valid(typeof question === 'string' && Object.hasOwn(questions, question), 'Choose a review question.');
  valid(
    Array.isArray(ids) &&
      ids.length >= 1 &&
      ids.length <= 2 &&
      new Set(ids).size === ids.length &&
      ids.every((k) => Number.isInteger(k) && k >= 0 && k < manifest.count),
    'Choose one pilot or two different pilots.'
  );
  valid(
    Array.isArray(metrics) &&
      metrics.length >= 1 &&
      metrics.length <= 2 &&
      metrics.every(
        (m) => typeof m.key === 'string' && typeof m.label === 'string' && Object.hasOwn(labels, m.label)
      ) &&
      new Set(metrics.map((m) => m.label)).size === metrics.length &&
      new Set(metrics.map((m) => m.key)).size === metrics.length,
    'Choose one or two distinct measurements with different public labels.'
  );
  const facts = [];
  const comparable = ids.length === 2 && history[at].lanes[ids[0]].seed === history[at].lanes[ids[1]].seed;
  for (const [index, id] of ids.entries()) {
    const end = history[at].lanes[id].step;
    valid(
      Number.isInteger(end) && end >= start && end <= at,
      'One pilot finished earlier. Choose an earlier start.'
    );
    for (const n of new Set([start, end])) {
      const row = history[n].lanes[id];
      valid(
        !row.heldFrame && row.step === n && row.id === id && Number.isFinite(row.ms),
        'Invalid active step.'
      );
      const values = metrics.map(({ key, label }) => {
        valid(
          Object.hasOwn(row.metrics, key) && Number.isFinite(row.metrics[key]),
          'Select metrics available at both steps for every chosen pilot.'
        );
        return labels[label] + ' ' + number(row.metrics[key]);
      });
      const event = 'E' + (facts.length + 1);
      const text =
        event +
        ' P' +
        (index + 1) +
        ' ' +
        number(row.ms / 1000) +
        's ' +
        values.join(', ') +
        (row.terminal ? ' ended' : '') +
        (row.alerts.length ? ' alerts ' + row.alerts.length : '');
      facts.push({ id: event, agent: id, step: n, text, alert: row.alerts.length > 0 });
    }
  }
  const runID = 'R' + crypto.randomUUID().slice(0, 12);
  const summary =
    'Run ' +
    runID +
    '. Automated browser play. Times are simulated. ' +
    (ids.length === 2 ? (comparable ? 'Same seed. ' : 'Different seeds. ') : '') +
    facts.map((f) => f.text).join('. ') +
    '.';
  const draft =
    questions[question] +
    ' ' +
    summary +
    ' Give one observation and one test. No causal claims or guesses about enjoyment. Cite listed IDs only. Use investigate only with a cited alert, otherwise watch or uncertain. Return only JSON {"run":"' +
    runID +
    '","verdict":"...","evidence":["E1"],"observation":"...","next":"..."}.';
  valid(draft.length <= 1000, 'Shorten the selection.');
  return {
    runID,
    ids: facts.map((f) => f.id),
    findingIDs: facts.filter((f) => f.alert).map((f) => f.id),
    facts,
    draft,
    summary,
  };
}
