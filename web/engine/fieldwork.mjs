// Explicit, opt-in evidence. No account, browser storage, identifiers from a
// device, free text, automated transmission, or implicit consent.
export const SURVEY = 'the-gauntlet/response/1';
export const DETAILED = 'the-gauntlet/response/2';
export const GROUP = 'the-gauntlet/responses/1';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const digest = /^[a-f0-9]{64}$/;
export const goals = {
  precision: 'Improve a technique',
  discovery: 'Discover something surprising',
  progress: 'Earn or complete something',
  pace: 'Move quickly',
  safety: 'Keep a run going',
  planning: 'Work out a strategy',
  other: 'Something else',
  unsure: 'No particular plan',
};
export const factors = {
  learn: 'I was getting better',
  new: 'There was more to discover',
  next: 'I had a goal in reach',
  feel: 'The actions felt satisfying',
  people: 'Other people mattered',
  stuck: 'I could not make progress',
  repeat: 'It felt repetitive',
  difficulty: 'The challenge felt wrong',
  time: 'I ran out of time',
  enough: 'I had done what I came for',
  other: 'Something else',
  skip: 'Prefer not to answer',
};
export const level = {
  new: 'New to similar games',
  regular: 'Some experience',
  expert: 'Very experienced',
  skip: 'Prefer not to answer',
};
// The volunteer can skip each interest. Interests overlap and are never
// converted to player types, control skill or a population distribution.
export const interests = {
  precision: 'Refining a technique',
  discovery: 'Finding things I did not expect',
  progress: 'Making lasting progress',
  pace: 'Playing at speed',
  safety: 'Protecting what I have earned',
  planning: 'Planning several moves ahead',
  persistence: 'Trying again after a setback',
};
export const importance = {
  low: 'A little or not at all',
  some: 'Somewhat',
  high: 'A lot',
  skip: 'Prefer not to answer',
};
export const finalGoals = { ...goals, skip: 'Prefer not to answer' };
export const laterFactors = {
  improve: 'I wanted to improve',
  goal: 'I still had a goal to finish',
  discover: 'I wanted to discover more',
  feel: 'I liked how it felt to play',
  social: 'Someone else wanted to play',
  routine: 'It became part of my routine',
  repeat: 'It felt repetitive',
  stuck: 'I felt stuck',
  complete: 'I had done what I wanted',
  time: 'Other things took priority',
  forgot: 'I forgot about it',
  other: 'Something else',
  skip: 'Prefer not to answer',
};
export const ratings = Object.fromEntries(
  [1, 2, 3, 4, 5, 6, 7, 'skip'].map((x) => [x, x === 'skip' ? 'Prefer not to answer' : String(x)])
);
export const retry = {
  yes: 'I started another attempt',
  no: 'I had the choice and stopped',
  unavailable: 'No ending or no free choice',
  unknown: 'Unsure / skip',
};
export const answers = { yes: 'Yes', no: 'No', unsure: 'Unsure / skip' };
export const week = {
  pending: 'No follow-up yet',
  yes: 'Reported a later visit',
  no: 'No visit with access',
  unavailable: 'No opportunity to return',
  unknown: 'Unknown',
};
function requireValue(ok, why) {
  if (!ok) throw Error('Invalid ' + why + '.');
}
export function linkStudy(manifest) {
  const { id, gameHash } = manifest;
  requireValue(
    typeof id === 'string' && uuid.test(id) && typeof gameHash === 'string' && digest.test(gameHash),
    'study identity'
  );
  return { study: id, build: gameHash };
}
const choices = {
  goal: goals,
  experience: level,
  enjoyment: ratings,
  frustration: ratings,
  intent: answers,
  again: retry,
  reason: factors,
  week,
};
const expected = ['schema', 'source', 'consent', 'study', 'build', 'token', ...Object.keys(choices)]
  .sort()
  .join(',');
const detailedKeys = [...expected.split(','), 'interests', 'finalGoal', 'weekReason'].sort().join(',');
const interestKeys = Object.keys(interests).sort().join(',');
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
export function response(x, study) {
  const detailed = x?.schema === DETAILED;
  requireValue(
    plain(x) && Object.keys(x).sort().join(',') === (detailed ? detailedKeys : expected),
    'response fields'
  );
  requireValue(
    (detailed || x.schema === SURVEY) && x.source === 'self-report' && x.consent === true,
    'response source or permission'
  );
  requireValue(x.study === study.study && x.build === study.build, 'study or game build');
  requireValue(typeof x.token === 'string' && uuid.test(x.token), 'response token');
  const out = {
    schema: x.schema,
    source: 'self-report',
    consent: true,
    study: x.study,
    build: x.build,
    token: x.token,
  };
  for (const [field, values] of Object.entries(choices)) {
    requireValue(typeof x[field] === 'string' && Object.hasOwn(values, x[field]), 'answer to ' + field);
    out[field] = x[field];
  }
  if (detailed) {
    requireValue(
      plain(x.interests) && Object.keys(x.interests).sort().join(',') === interestKeys,
      'interests'
    );
    out.interests = {};
    for (const key of Object.keys(interests)) {
      const v = x.interests[key];
      requireValue(typeof v === 'string' && Object.hasOwn(importance, v), 'interest level');
      out.interests[key] = v;
    }
    requireValue(typeof x.finalGoal === 'string' && Object.hasOwn(finalGoals, x.finalGoal), 'last goal');
    requireValue(
      typeof x.weekReason === 'string' &&
        Object.hasOwn(laterFactors, x.weekReason) &&
        (['yes', 'no'].includes(x.week) || x.weekReason === 'skip'),
      'follow-up reason'
    );
    out.finalGoal = x.finalGoal;
    out.weekReason = x.weekReason;
  }
  return out;
}
// A follow-up can replace "pending" only if the original answers match.
// Never count a second submission for the same response token as another player.
export function combine(previous, payloads, study) {
  const byId = new Map();
  for (const payload of [...previous, ...payloads]) {
    const rows = payload?.schema === GROUP ? payload.responses : [payload];
    requireValue(Array.isArray(rows) && rows.length <= 50000, 'response set');
    for (const item of rows) {
      const row = response(item, study);
      const before = byId.get(row.token);
      if (before) {
        const same = Object.keys(before).every((k) => {
          if (k === 'week') return true;
          if (k === 'weekReason' && (before.week === 'pending' || row.week === 'pending')) return true;
          if (k === 'interests') return JSON.stringify(before.interests) === JSON.stringify(row.interests);
          return before[k] === row[k];
        });
        requireValue(
          same && (row.week === before.week || row.week === 'pending' || before.week === 'pending'),
          'conflicting duplicate'
        );
        if (before.week !== 'pending') continue;
      }
      byId.set(row.token, row);
      requireValue(byId.size <= 50000, 'response set size');
    }
  }
  return [...byId.values()];
}
export function evidence(rows) {
  const count = (k, v) => rows.filter((r) => r[k] === v).length;
  const band = (k) => {
    const xs = rows
      .map((r) => r[k])
      .filter((a) => a !== 'skip')
      .map(Number);
    return {
      n: xs.length,
      mean: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null,
      hist: [1, 2, 3, 4, 5, 6, 7].map((n) => xs.filter((x) => x === n).length),
    };
  };
  const rate = (k) => ({
    yes: count(k, 'yes'),
    no: count(k, 'no'),
    eligible: count(k, 'yes') + count(k, 'no'),
  });
  return {
    n: rows.length,
    enjoyment: band('enjoyment'),
    frustration: band('frustration'),
    intent: rate('intent'),
    again: rate('again'),
    week: rate('week'),
    missing: count('week', 'pending'),
    reasons: Object.entries(factors)
      .map(([key, label]) => ({ label, n: count('reason', key) }))
      .filter((r) => r.n)
      .sort((a, b) => b.n - a.n),
  };
}
// Optional integration with the host game's own consent and event system.
// Inputs are elapsed milliseconds relative to the first start. A later visit
// must be a distinct voluntary session between 24 and 168 hours inclusive.
export function observedOutcomes({ optIn, events, coveredThroughMs, followupAvailable }) {
  requireValue(optIn === true, 'consent');
  requireValue(Array.isArray(events) && events.length > 0 && events.length <= 50000, 'events');
  let last = -1,
    offered = false,
    first = 'unknown',
    returned = false;
  const day = 86400000;
  for (const [i, e] of events.entries()) {
    requireValue(
      e &&
        Number.isSafeInteger(e.ms) &&
        e.ms >= 0 &&
        e.ms >= last &&
        ['start', 'choice', 'retry', 'leave', 'visit'].includes(e.type),
      'event or time'
    );
    requireValue(i !== 0 ? e.type !== 'start' : e.ms === 0 && e.type === 'start', 'initial start');
    last = e.ms;
    if (e.type === 'choice' && first === 'unknown') offered = true;
    if (e.type === 'retry' && first === 'unknown') {
      requireValue(offered, 'retry without an opportunity');
      first = 'yes';
    }
    if ((e.type === 'leave' || e.type === 'visit') && first === 'unknown')
      first = offered && e.type === 'leave' ? 'no' : 'unavailable';
    if (e.type === 'visit' && e.voluntary === true && e.ms >= day && e.ms <= 7 * day) returned = true;
  }
  requireValue(Number.isSafeInteger(coveredThroughMs) && coveredThroughMs >= last, 'observation window');
  const later = returned
    ? 'yes'
    : coveredThroughMs < 7 * day
      ? 'pending'
      : followupAvailable === true
        ? 'no'
        : 'unavailable';
  return { source: 'game-events', again: first, week: later };
}

// Prospective, descriptive check of two forecasts frozen before human play.
// Both errors cover EXACTLY the same yes/no answers. No personalization or
// fitting on the human outcomes. Do not score intentions or later visits with it.
export function goalCounts(simulated) {
  const cells = {};
  for (const bot of simulated) {
    requireValue(Object.hasOwn(goals, bot.goal), 'initial goal');
    const cell = (cells[bot.goal] ??= { restarted: 0, eligible: 0 });
    cell.eligible += Number(['restarted', 'stopped'].includes(bot.first));
    cell.restarted += Number(bot.first === 'restarted');
  }
  return cells;
}
export function checkRetries(cells, answers) {
  let eligibleBots = 0,
    yes = 0;
  for (const cell of Object.values(cells)) {
    requireValue(
      Number.isInteger(cell.restarted) &&
        Number.isInteger(cell.eligible) &&
        cell.restarted >= 0 &&
        cell.restarted <= cell.eligible,
      'forecast counts'
    );
    eligibleBots += cell.eligible;
    yes += cell.restarted;
  }
  const overall = eligibleBots ? yes / eligibleBots : null;
  let pooled = 0,
    byGoal = 0,
    used = 0,
    missingGoal = 0,
    unresolved = 0;
  for (const answer of answers) {
    if (!['yes', 'no'].includes(answer.again)) {
      unresolved++;
      continue;
    }
    const cell = cells[answer.goal];
    if (!cell?.eligible) {
      missingGoal++;
      continue;
    }
    const actual = Number(answer.again === 'yes');
    pooled += (overall - actual) ** 2;
    byGoal += (cell.restarted / cell.eligible - actual) ** 2;
    used++;
  }
  return {
    used,
    missingGoal,
    unresolved,
    eligibleBots,
    pooled: used ? pooled / used : null,
    byGoal: used ? byGoal / used : null,
  };
}

// Look for disagreements between enjoyment, immediate action, intention and
// later return. Answering one question does not make another one eligible.
export function returnGroups(rows) {
  const names = { ...factors };
  return Object.entries(names)
    .map(([key, label]) => {
      const group = rows.filter((r) => r.reason === key);
      const stats = evidence(group);
      return {
        key,
        label,
        n: stats.n,
        enjoyment: stats.enjoyment,
        again: stats.again,
        intent: stats.intent,
        week: stats.week,
      };
    })
    .filter((group) => group.n > 0)
    .sort((a, b) => b.n - a.n);
}

// Each comparison has its own denominator. Stated intent, a same-session
// retry and a reported later visit are separate observations, even when the
// same random response token links them. Never count nonresponse as a no.
export function reportedPatterns(rows) {
  const binary = (x) => x === 'yes' || x === 'no';
  const explicit = (k) => Object.hasOwn(goals, k) && !['other', 'unsure'].includes(k);
  const ratio = (inScope, positive) => {
    const matched = rows.filter(inScope);
    return { yes: matched.filter(positive).length, eligible: matched.length };
  };
  const visit = (prior) =>
    ratio(
      (r) => prior(r) && binary(r.week),
      (r) => r.week === 'yes'
    );
  const reasons = Object.entries(laterFactors)
    .filter(([k]) => k !== 'skip')
    .map(([key, label]) => {
      const selected = rows.filter((r) => r.weekReason === key && binary(r.week));
      return {
        key,
        label,
        yes: selected.filter((r) => r.week === 'yes').length,
        no: selected.filter((r) => r.week === 'no').length,
      };
    })
    .filter((q) => q.yes + q.no)
    .sort((a, b) => b.yes + b.no - a.yes - a.no);
  const transitions = {};
  for (const row of rows) {
    if (!explicit(row.goal) || !explicit(row.finalGoal)) continue;
    const k = row.goal + '>' + row.finalGoal;
    const t = (transitions[k] ??= { start: row.goal, end: row.finalGoal, n: 0 });
    t.n++;
  }
  return {
    enjoymentAndStop: ratio(
      (r) => Number(r.enjoyment) >= 6 && binary(r.again),
      (r) => r.again === 'no'
    ),
    frictionAndRetry: ratio(
      (r) => Number(r.frustration) >= 6 && binary(r.again),
      (r) => r.again === 'yes'
    ),
    visitAfterStop: visit((r) => r.again === 'no'),
    visitAfterRetry: visit((r) => r.again === 'yes'),
    visitIfIntended: visit((r) => r.intent === 'yes'),
    visitIfUnintended: visit((r) => r.intent === 'no'),
    changed: ratio(
      (r) => explicit(r.goal) && explicit(r.finalGoal),
      (r) => r.goal !== r.finalGoal
    ),
    transitions: Object.values(transitions).sort((a, b) => b.n - a.n),
    reasons,
  };
}
export function segment(
  rows,
  { goal = 'all', experience = 'all', interest = 'all', strength = 'high' } = {}
) {
  return rows.filter(
    (r) =>
      (goal === 'all' || r.goal === goal) &&
      (experience === 'all' || r.experience === experience) &&
      (interest === 'all' || r.interests?.[interest] === strength)
  );
}
