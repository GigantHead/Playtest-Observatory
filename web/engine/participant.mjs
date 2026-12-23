// An offline interchange for one voluntary player per study. This module never
// connects to a server, reads device identifiers or writes to storage.
import { observedOutcomes, factors, laterFactors } from './fieldwork.mjs';

export const INVITE = 'the-gauntlet/invite/1';
export const ENTRY = 'the-gauntlet/player/1';
export const COLLECTION = 'the-gauntlet/players/1';
// Wording is fixed before play. The form does not name bots or show forecasts.
export const activities = Object.freeze({
  speedrunner: 'Finish as quickly as I can',
  duelist: 'Master a demanding fight',
  alchemist: 'Discover powerful combinations',
  outfitter: 'Build up my character or gear',
  strategist: 'Plan several moves ahead',
  hotshot: 'Enjoy fast action and impact',
  pathfinder: 'Explore an unfamiliar place',
  lorekeeper: 'Uncover a story or secret',
  roleplayer: 'Make choices in character',
  completionist: 'Complete a collection or checklist',
  builder: 'Make something of my own',
  optimizer: 'Refine a system for efficiency',
  rival: 'Compete against other players',
  lifeline: 'Help my team succeed',
  host: 'Spend time with people I know',
  caretaker: 'Relax and tend to something',
  solver: 'Figure out a puzzle',
  'thrill-seeker': 'Take a risk for the excitement',
  virtuoso: 'Perfect my timing or execution',
  instigator: 'Try unusual actions to see what happens',
  ghost: 'Get past something without being noticed',
  survivor: 'Keep going with limited resources',
  driver: 'Enjoy the feel of movement and control',
  coach: 'Teach someone how to improve',
});
export const other = { other: 'Something else', unsure: 'I have no preference or would rather skip' };
export const choices = { ...activities, ...other };
export const sources = ['game-events', 'self-report'];
export const NEW = {
  yes: 'Yes, this is my first visit',
  no: 'I have played this build before',
  unknown: 'Unsure or prefer to skip',
};
export const endChoice = {
  yes: 'I chose to play again and another attempt began',
  no: 'I had a choice and decided to stop',
  unavailable: 'No ending, no choice or someone asked me to play again',
  unknown: 'Unsure or prefer to skip',
};
export const returnChoice = {
  pending: 'No follow-up yet',
  yes: 'I came back by choice',
  no: 'I had access and did not come back',
  unavailable: 'I had no opportunity to play',
  unknown: 'Unsure or prefer to skip',
};
export const suitable = (s) =>
  typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
export const fingerprint = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
export function valid(ok, what) {
  if (!ok) throw Error('Invalid ' + what + '.');
}
export function fields(obj, keys) {
  valid(
    obj &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length &&
      keys.every((k) => Object.hasOwn(obj, k)),
    'fields. Use only the documented schema'
  );
}
const ids = ['study', 'build', 'lock'];
export function checkInvite(t) {
  fields(t, ['schema', ...ids]);
  valid(
    t.schema === INVITE && suitable(t.study) && fingerprint(t.build) && fingerprint(t.lock),
    'player invitation'
  );
  return t;
}
const compatible = (r, t) => ids.every((k) => r[k] === t[k]);
const common = ['schema', ...ids, 'source', 'consent', 'token', 'profile', 'firstVisit', 'again', 'week'];
const extras = ['secondary', 'after', 'enjoyment', 'frustration', 'intent', 'reason', 'weekReason'];
export const definitions = {
  ENTRY,
  sources,
  activities,
  choices,
  NEW,
  endChoice,
  returnChoice,
  factors,
  laterFactors,
  common,
  extras,
};
// Also embedded intact into the offline form. Keep this pure and self-contained.
export function validateEntry(row, invite, defs) {
  const {
    ENTRY,
    sources,
    activities,
    choices,
    NEW,
    endChoice,
    returnChoice,
    factors,
    laterFactors,
    common,
    extras,
  } = defs;
  const valid = (ok, what) => {
    if (!ok) throw Error('Invalid ' + what + '.');
  };
  const answer = (set, v) => typeof v === 'string' && Object.hasOwn(set, v);
  const rating = (v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 7);
  const reported = row?.source === 'self-report';
  const keys = reported ? [...common, ...extras] : common;
  valid(
    row &&
      typeof row === 'object' &&
      !Array.isArray(row) &&
      Object.keys(row).length === keys.length &&
      keys.every((k) => Object.hasOwn(row, k)),
    'fields. Use only the documented schema'
  );
  valid(
    row.schema === ENTRY && sources.includes(row.source) && row.consent === true,
    'player source or consent'
  );
  valid(
    ['study', 'build', 'lock'].every((k) => row[k] === invite[k]),
    'study, game build or forecast. Use the original invitation'
  );
  valid(
    typeof row.token === 'string' &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-)4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(row.token),
    'random v4 player code'
  );
  valid(
    answer(choices, row.profile) &&
      answer(NEW, row.firstVisit) &&
      answer(endChoice, row.again) &&
      answer(returnChoice, row.week),
    'player choices'
  );
  if (reported) {
    valid(
      (row.secondary === null || (answer(activities, row.secondary) && row.secondary !== row.profile)) &&
        answer(choices, row.after),
      'activity'
    );
    valid(rating(row.enjoyment) && rating(row.frustration) && answer(NEW, row.intent), 'ratings or intent');
    valid(
      answer(factors, row.reason) &&
        answer(laterFactors, row.weekReason) &&
        (['yes', 'no'].includes(row.week) || row.weekReason === 'skip'),
      'reported reason'
    );
  }
  return Object.fromEntries(keys.map((k) => [k, row[k]]));
}
export function player(row, invite) {
  checkInvite(invite);
  return validateEntry(row, invite, definitions);
}
export function gameEntry(
  invite,
  { optIn, profile, firstVisit, token, events, coveredThroughMs, followupAvailable }
) {
  checkInvite(invite);
  valid(typeof followupAvailable === 'boolean', 'follow-up availability');
  valid(Array.isArray(events) && events.length <= 50000, 'event list');
  for (const e of events) {
    fields(e, e?.type === 'visit' ? ['type', 'ms', 'voluntary'] : ['type', 'ms']);
    if (e.type === 'visit') valid(typeof e.voluntary === 'boolean', 'voluntary visit');
  }
  const outcome = observedOutcomes({ optIn, events, coveredThroughMs, followupAvailable });
  // Wait for the full window on both positive and negative records to avoid
  // overrepresenting early returns in a rolling study.
  if (coveredThroughMs < 7 * 86400000) outcome.week = 'pending';
  return player(
    { ...invite, schema: ENTRY, consent: optIn, token, profile, firstVisit, ...outcome },
    invite
  );
}
export function newPlayerCode() {
  return crypto.randomUUID();
}
export function collection(invite, players) {
  checkInvite(invite);
  return { ...invite, schema: COLLECTION, players: mergePlayers(invite, players) };
}
// Import is transactional. An updated seven-day outcome can only complete a
// pending row with identical first-session fields. No duplicate gains weight.
export function mergePlayers(invite, payloads) {
  checkInvite(invite);
  valid(Array.isArray(payloads) && payloads.length <= 50000, 'input files');
  const people = new Map();
  let n = 0;
  for (const packet of payloads) {
    const group = packet?.schema === COLLECTION;
    if (group) {
      fields(packet, ['schema', ...ids, 'players']);
      valid(compatible(packet, invite) && Array.isArray(packet.players), 'collection for this forecast');
    }
    for (const value of group ? packet.players : [packet]) {
      valid(++n <= 100000, 'import size');
      const r = player(value, invite);
      const key = r.source + '/' + r.token;
      const prev = people.get(key);
      if (prev) {
        const pending = prev.week === 'pending' || r.week === 'pending';
        valid(
          Object.keys(prev).every(
            (k) => prev[k] === r[k] || (pending && ['week', 'weekReason'].includes(k))
          ),
          'conflicting duplicate. Check the first answers and follow-up'
        );
        if (prev.week !== 'pending') continue;
      }
      const mate = people.get((r.source === 'self-report' ? 'game-events' : 'self-report') + '/' + r.token);
      valid(
        !mate || (mate.profile === r.profile && mate.firstVisit === r.firstVisit),
        'conflicting starting profile for this player code'
      );
      people.set(key, r);
      valid(people.size <= 50000, 'collection size');
    }
  }
  return [...people.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, r]) => r);
}

// Parse the optional code printed by the offline form. Linking is separate
// from giving the game permission to observe a choice.
export function pairing(invite, link) {
  checkInvite(invite);
  fields(link, ['schema', ...ids, 'token', 'profile', 'firstVisit']);
  const { token, profile, firstVisit } = link;
  valid(link.schema === INVITE && compatible(link, invite), 'pairing record for this invitation');
  // Check the response fields before a game starts.
  valid(
    typeof token === 'string' &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-)4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token),
    'random player code'
  );
  valid(
    Object.hasOwn(choices, profile) &&
      typeof profile === 'string' &&
      Object.hasOwn(NEW, firstVisit) &&
      typeof firstVisit === 'string',
    'initial activity'
  );
  return { token, profile, firstVisit };
}
// The game supplies relative times and explicit observations. Nothing is read
// from the device, saved or sent by this helper. A paired session must use the
// same profile and first-visit answer as the form.
export function startPlayer(invite, { optIn, build, profile, firstVisit, link }) {
  const pinned = { ...checkInvite(invite) };
  valid(optIn === true, 'consent');
  valid(build === pinned.build, 'game build');
  const identity = link
    ? pairing(pinned, link)
    : pairing(pinned, { ...pinned, token: newPlayerCode(), profile, firstVisit });
  valid(!link || (profile === undefined && firstVisit === undefined), 'duplicate starting answers');
  const events = [{ type: 'start', ms: 0 }];
  let closed = false,
    offered = false,
    finished = false;
  const add = (type, ms, extra = {}) => {
    valid(
      !closed && Number.isSafeInteger(ms) && ms >= events.at(-1).ms && events.length < 50000,
      'session or elapsed time'
    );
    events.push({ type, ms, ...extra });
  };
  return Object.freeze({
    ...identity,
    offer(ms) {
      valid(!offered && !finished, 'first choice');
      add('choice', ms);
      offered = true;
    },
    retry(ms) {
      valid(offered && !finished, 'retry without a choice');
      add('retry', ms);
      finished = true;
    },
    stop(ms) {
      valid(!finished, 'first choice already resolved');
      add('leave', ms);
      finished = true;
    },
    visit(ms, voluntary) {
      valid(typeof voluntary === 'boolean', 'voluntary visit');
      add('visit', ms, { voluntary });
      finished = true;
    },
    snapshot({ coveredThroughMs, followupAvailable = false }) {
      valid(!closed && finished, 'unfinished or discarded session');
      return gameEntry(pinned, { ...identity, events, optIn, coveredThroughMs, followupAvailable });
    },
    discard() {
      closed = true;
      events.length = 0;
    },
  });
}
