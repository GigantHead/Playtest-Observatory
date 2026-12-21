import { HZ, ENGINE, BUILDS, course, startState, tick, metrics, inspect } from './course.mjs';
import { PROFILES, JOBS, CONTROLLERS, agents, decide } from './pilots.mjs';
import { compatible, validateRoster } from './roster.mjs';

export const DEFAULT = {
  question: 'How does each audience trade safe passage for optional crystals?',
  audience: 'People who enjoy mastering precise flight through repeated attempts.',
  profiles: ['mastery', 'explore', 'strategy'],
  traits: {},
  seed: 127,
  count: 9,
  job: 'choice',
  build: 'standard',
  length: 18,
  seconds: 75,
  controller: 'search',
  skill: 'mixed',
  themes: 'varied',
  roster: [],
};
export const SCHEMA = 'playtest-observatory/run-v1';
export const EVENT_KINDS = [
  'decision',
  'entry',
  'crash',
  'gate',
  'bypass',
  'crystal',
  'retry',
  'finish',
  'limit',
  'finding',
];

const valid = (ok, name) => {
  if (!ok) throw Error('Invalid ' + name);
};
const bounded = (v, a, b, name) => valid(Number.isInteger(v) && v >= a && v <= b, name);
const enumKey = (v, obj, name) => valid(typeof v === 'string' && Object.hasOwn(obj, v), name);

export function settings(input = {}) {
  const out = {};
  for (const [k, v] of Object.entries(DEFAULT)) out[k] = input[k] ?? v;
  bounded(out.seed, 0, 2147483647, 'seed');
  bounded(out.count, 1, 12, 'bot count');
  bounded(out.length, 1, 60, 'gate count');
  bounded(out.seconds, 5, 180, 'time budget');
  enumKey(out.build, BUILDS, 'build');
  enumKey(out.controller, CONTROLLERS, 'controller');
  enumKey(out.job, JOBS, 'assignment');
  valid(Array.isArray(out.roster), 'roster');
  out.roster = out.roster.length ? validateRoster(out.roster, out.count) : [];
  if (!out.roster.length && !compatible(out.controller, out.job))
    throw Error('Choose Audience behavior or First encounter for the trained pilot.');
  valid(['mixed', '0', '1', '2'].includes(out.skill), 'skill');
  valid(['varied', 'paired'].includes(out.themes), 'landscape setting');
  valid(
    typeof out.question === 'string' && out.question.trim().length > 0 && out.question.length <= 180,
    'design question'
  );
  valid(typeof out.audience === 'string' && out.audience.length <= 220, 'audience description');
  valid(
    Array.isArray(out.profiles) &&
      out.profiles.length > 0 &&
      out.profiles.length <= Math.min(3, out.count) &&
      new Set(out.profiles).size === out.profiles.length,
    'audience list'
  );
  out.profiles = [...out.profiles];
  const traits = {};
  for (const key of out.profiles) {
    enumKey(key, PROFILES, 'audience');
    const t = out.traits[key] ?? PROFILES[key].values;
    valid(Array.isArray(t) && t.length === 6, 'profile dimensions');
    for (const v of t) bounded(v, 0, 100, 'preference');
    traits[key] = [...t];
  }
  out.traits = traits;
  out.question = out.question.trim();
  if (!out.roster.length && out.job === 'opening') out.skill = '0';
  return out;
}

export class Session {
  constructor(options = {}, record = true) {
    this.config = settings(options);
    this.record = record;
    this.id = crypto.randomUUID();
    this.created = new Date().toISOString();
    this.t = 0;
    this.events = [];
    this.limit = this.config.seconds * HZ;
    this.ended = false;
    this.stopped = false;
    this.lanes = agents(this.config).map((a) => {
      const lane = {
        a,
        s: startState(),
        level: course(a.seed, this.config.build, this.config.length),
        next: 0,
        decision: null,
        lastEvent: null,
        signals: [],
        decisions: 0,
        seeks: 0,
      };
      lane.emit = (type, title, data) => {
        const e = this.log(lane, type, title, data);
        if (!['entry', 'bypass'].includes(type)) lane.lastEvent = e;
        const finding = inspect(lane.s, lane.level, type, data);
        if (finding && !lane.signals.some((x) => x.data.code === finding.code)) {
          lane.signals.push(
            this.log(lane, 'finding', finding.title, { ...finding, source: e.id, gate: data.gate })
          );
        }
      };
      return lane;
    });
  }

  log(lane, type, title, data) {
    const event = { id: 'E' + (this.events.length + 1), t: this.t, agent: lane.a.id, type, title, data };
    if (this.record || type === 'finding') this.events.push(event);
    return event;
  }

  advance(steps = 1) {
    for (let i = 0; i < steps && !this.ended; i++) {
      this.t++;
      let allDone = true;
      for (const lane of this.lanes) {
        const { s, a, level } = lane;
        if (s.finished) continue;
        if (!s.wait && this.t >= lane.next) {
          const d = decide(s, level, a);
          lane.decision = this.log(lane, 'decision', d.label, d);
          lane.next = this.t + d.ticks;
          lane.decisions++;
          if (d.seeking) lane.seeks++;
        }
        tick(s, level, s.wait ? 0 : lane.decision.data.move, lane.emit);
        if (s.wait) lane.next = this.t + 1;
        if (!s.finished) {
          allDone = false;
          if (this.t === this.limit) this.log(lane, 'limit', 'Reached time budget', { ticks: this.t });
        }
      }
      if (allDone || this.t === this.limit) this.ended = true;
    }
    return this;
  }

  stop() {
    if (!this.ended) this.stopped = this.ended = true;
  }

  rows() {
    return this.lanes.map((l) => ({
      agent: l.a.id,
      audience: l.a.key,
      skill: l.a.skill,
      seed: l.a.seed,
      ...metrics(l.s),
      observations: l.decisions,
      detourChoices: l.seeks,
      findings: l.signals.map((x) => x.data.code),
    }));
  }

  snapshot() {
    return {
      schema: SCHEMA,
      engine: ENGINE,
      id: this.id,
      created: this.created,
      config: this.config,
      ticks: this.t,
      status: this.stopped ? 'stopped' : this.ended ? 'complete' : 'snapshot',
      pilots: this.lanes.map((l) => l.a),
      results: this.rows(),
      events: this.events.slice(),
      states: this.lanes.map((l) => ({ ...l.s })),
    };
  }
}

// Events are indexed by the first tick consuming a decision. Playback uses inputs only,
// regardless of whether the controller's current implementation would make that choice.
export function playback(snapshot) {
  valid(snapshot?.schema === SCHEMA && snapshot.engine === ENGINE, 'recording version');
  valid(
    typeof snapshot.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(snapshot.id),
    'recording ID'
  );
  valid(
    typeof snapshot.created === 'string' && new Date(snapshot.created).toISOString() === snapshot.created,
    'date'
  );
  valid(['snapshot', 'stopped', 'complete'].includes(snapshot.status), 'recording status');
  const session = new Session(snapshot.config);
  valid(JSON.stringify(snapshot.config) === JSON.stringify(session.config), 'recording configuration');
  session.id = snapshot.id;
  session.created = snapshot.created;
  bounded(snapshot.ticks, 0, session.limit, 'recording length');
  const count = session.lanes.length;
  valid(Array.isArray(snapshot.events) && snapshot.events.length <= 50000, 'event stream');
  const byLane = session.lanes.map(() => ({ moves: new Map() }));
  let prev = 0;
  for (const [i, e] of snapshot.events.entries()) {
    bounded(e.agent, 0, count - 1, 'agent');
    bounded(e.t, Math.max(1, prev), snapshot.ticks, 'event time');
    valid(EVENT_KINDS.includes(e.type) && e.id === 'E' + (i + 1), 'event ID');
    prev = e.t;
    const rec = byLane[e.agent];
    if (e.type === 'decision') {
      bounded(e.data.move, -1, 1, 'input');
      valid(!rec.moves.has(e.t), 'decision count');
      rec.moves.set(e.t, e);
    }
  }
  const checkpoints = new Map();
  function remember() {
    checkpoints.set(session.t, {
      size: session.events.length,
      lanes: session.lanes.map((l) => ({
        s: { ...l.s },
        decision: l.decision,
        lastEvent: l.lastEvent,
        signals: l.signals.slice(),
        decisions: l.decisions,
        seeks: l.seeks,
        next: l.next,
      })),
    });
  }
  remember();
  function restore(t) {
    const c = checkpoints.get(t);
    session.t = t;
    session.events.length = c.size;
    session.lanes.forEach((l, i) =>
      Object.assign(l, c.lanes[i], { s: { ...c.lanes[i].s }, signals: c.lanes[i].signals.slice() })
    );
  }
  function replayLog(l, type, title, data) {
    const i = session.events.length;
    const e = snapshot.events[i];
    valid(
      e &&
        e.agent === l.a.id &&
        e.t === session.t &&
        e.type === type &&
        e.title === title &&
        JSON.stringify(e.data) === JSON.stringify(data),
      'event at E' + (i + 1)
    );
    session.events.push(e);
    return e;
  }
  session.log = replayLog;
  const seek = (to) => {
    bounded(to, 0, snapshot.ticks, 'seek');
    if (to < session.t) restore(Math.floor(to / 90) * 90);
    while (session.t < to) {
      session.t++;
      for (const l of session.lanes) {
        if (l.s.finished) continue;
        const d = byLane[l.a.id].moves.get(session.t);
        if (!l.s.wait && session.t >= l.next) {
          valid(
            d && d.id === snapshot.events[session.events.length].id,
            'recorded input at tick ' + session.t
          );
          bounded(d.data.ticks, 1, 60, 'decision delay');
          session.events.push(d);
          l.decision = d;
          l.next = session.t + d.data.ticks;
          l.decisions++;
          if (d.data.seeking) l.seeks++;
        } else valid(!d, 'unexpected input');
        tick(l.s, l.level, l.s.wait ? 0 : l.decision.data.move, l.emit);
        if (l.s.wait) l.next = session.t + 1;
        if (!l.s.finished && session.t === session.limit)
          session.log(l, 'limit', 'Reached time budget', { ticks: session.t });
      }
      if (session.t % 90 === 0 && !checkpoints.has(session.t)) remember();
    }
    session.ended = session.t === snapshot.ticks;
    session.stopped = snapshot.status === 'stopped' && session.ended;
    return session;
  };
  function verify(checkPolicy = false) {
    const current = session.t;
    seek(snapshot.ticks);
    valid(
      session.events.length === snapshot.events.length &&
        (snapshot.status !== 'complete' ||
          session.t === session.limit ||
          session.lanes.every((l) => l.s.finished)) &&
        JSON.stringify(snapshot.pilots) === JSON.stringify(session.lanes.map((l) => l.a)) &&
        JSON.stringify(snapshot.states) === JSON.stringify(session.lanes.map((l) => l.s)) &&
        JSON.stringify(snapshot.results) === JSON.stringify(session.rows()),
      'playback result'
    );
    // Validate labels when accepting an untrusted file, separately from input playback.
    if (checkPolicy) {
      const regenerated = new Session(snapshot.config).advance(snapshot.ticks);
      valid(JSON.stringify(regenerated.events) === JSON.stringify(snapshot.events), 'policy evidence');
    }
    seek(current);
    return true;
  }
  return { session, seek, verify, ticks: snapshot.ticks };
}
