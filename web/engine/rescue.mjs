// Exact finite-horizon control search for a Sky Relay collision.
// Horizontal motion, contact time and input cadence do not depend on steering in this game.
// Search over legal executed controls, without imposing the policy or simulated motor errors.
import { course, startState, tick, HZ } from './course.mjs';

export const MAX_DECISIONS = 7;

function approach(recording, contact) {
  if (contact?.type !== 'crash') throw Error('Choose a recorded collision.');
  const a = recording.pilots[contact.agent];
  const level = course(a.seed, recording.config.build, recording.config.length);
  const events = recording.events.filter(
    (e) => e.agent === a.id && e.t <= contact.t && e.type === 'decision'
  );
  const commands = new Map(events.map((e) => [e.t, e]));
  const s = startState();
  let actions = [],
    move = 0;
  // Restore the exact state before each decision on the final approach using only the recorded input tape.
  for (let t = 1; t <= contact.t; t++) {
    const d = commands.get(t);
    if (d) {
      if (!s.stage) actions = [];
      move = d.data.move;
      actions.push({ before: { ...s }, id: d.id, t, move });
    }
    tick(s, level, s.wait ? 0 : move);
  }
  if (
    !s.wait ||
    s.lastMargin !== contact.data.margin ||
    s.gate + 1 !== contact.data.gate ||
    !actions.length
  )
    throw Error('Could not reproduce the collision.');
  return { actions, level, original: s, pilot: a };
}

function apply(s, level, move, ticks) {
  const next = { ...s };
  for (let i = 0; i < ticks; i++) tick(next, level, move);
  return next;
}

function inspectWindow(actions, level, contact, baseline) {
  let tested = 0,
    clears = 0,
    keep = 0,
    best = null;
  const moves = [];
  const initial = actions[0].before;
  function walk(index, state, changes) {
    const decision = actions[index];
    const stop = actions[index + 1]?.t ?? contact.t + 1;
    for (const move of [-1, 0, 1]) {
      const next = apply(state, level, move, stop - decision.t);
      const different = changes + Number(move !== decision.move);
      moves.push(move);
      if (index + 1 < actions.length) walk(index + 1, next, different);
      else {
        tested++;
        if (next.attempts !== initial.attempts + 1 || next.t !== contact.t)
          throw Error('Contact time changed.');
        if (next.gate === initial.gate + 1) {
          clears++;
          const retained = next.gems >= baseline.gems;
          if (retained) keep++;
          // Prefer preserving the pickup count, then fewer edits, then more clearance.
          if (
            !best ||
            Number(retained) > Number(best.retained) ||
            (retained === best.retained &&
              (different < best.changes || (different === best.changes && next.lastMargin > best.margin)))
          ) {
            best = {
              retained,
              changes: different,
              margin: next.lastMargin,
              crystals: next.gems - initial.gems,
              moves: moves.slice(),
            };
          }
        }
      }
      moves.pop();
    }
  }
  walk(0, initial, 0);
  return {
    start: actions[0].t,
    leadTicks: contact.t - actions[0].t + 1,
    decisions: actions.length,
    tested,
    clears,
    keep,
    best,
  };
}

function path(level, start, commands, contact) {
  const s = { ...start },
    frames = [];
  let i = 0,
    move = 0;
  while (s.t < contact.t) {
    if (s.t + 1 === commands[i]?.t) move = commands[i++].move;
    frames.push({ ...s, move });
    tick(s, level, move);
  }
  return { frames, margin: s.lastMargin, cleared: s.gate === start.gate + 1 };
}

export function rescue(recording, eventID, max = MAX_DECISIONS) {
  if (!Number.isInteger(max) || max < 1 || max > MAX_DECISIONS) throw Error('Invalid search horizon.');
  const contact = recording.events.find((e) => e.id === eventID);
  const { actions, level, original, pilot } = approach(recording, contact);
  const windows = [];
  let changed;
  for (let n = 1; n <= Math.min(actions.length, max); n++) {
    const suffix = actions.slice(-n);
    const result = inspectWindow(suffix, level, contact, original);
    windows.push(result);
    if (result.clears) {
      changed = suffix.map(({ id, t, move }, i) => ({ id, t, original: move, move: result.best.moves[i] }));
      break;
    }
  }
  const latest = windows.at(-1),
    before = actions.at(-latest.decisions).before;
  const tape = actions.slice(-latest.decisions).map(({ id, t, move }) => ({ id, t, move }));
  const observed = path(level, before, tape, contact);
  const alternative = changed ? path(level, before, changed, contact) : null;
  if (
    observed.cleared ||
    observed.margin !== contact.data.margin ||
    (changed && (!alternative.cleared || alternative.margin !== latest.best.margin))
  )
    throw Error('Failed branch replay.');
  const summary = {
    schema: 'playtest-observatory/branch-v1',
    engine: recording.engine,
    run: recording.id,
    build: level.build,
    seed: pilot.seed,
    actor: pilot.id,
    collision: eventID,
    gate: contact.data.gate,
    contact: contact.t,
    hz: HZ,
    margin: contact.data.margin,
    scope:
      'Last decisions of one approach. Legal executed inputs at the original cadence. No policy or slip constraints.',
    attempted: actions.length,
    exhaustedApproach: latest.decisions === actions.length,
    rescueTicks: changed ? latest.leadTicks : null,
    windows,
    original: tape,
    alternative: changed ?? null,
  };
  return { summary, pilot, level, observed, alternative };
}
