// Editorial prompts are hypotheses. The observations are counted from the
// first attempt. Never quote a generated rationale as a player's words.
import { highlight } from './highlights.mjs';
import { rosterKeys } from './population.mjs';
import { moments, validMoments } from './moments.mjs';

const angles = {
  speedrunner: [
    'Speedrunner',
    'win',
    'beating a personal split',
    'Show the time lost at one recoverable mistake and make the next try quick to launch.',
  ],
  duelist: [
    'Duelist',
    'recovery',
    'turning a narrow loss into a clean win',
    'Show one readable warning before the hard move. Keep the timing window intact.',
  ],
  alchemist: [
    'Alchemist',
    'novelty',
    'trying a combination that just became possible',
    'Preview one untested pairing at the end and leave its outcome a surprise.',
  ],
  outfitter: [
    'Outfitter',
    'reward',
    'building a style that feels their own',
    'Let players compare one upgrade with their current setup before committing.',
  ],
  strategist: [
    'Strategist',
    'shift',
    'testing a different plan',
    'Show what changed after one consequential choice and leave the alternative open.',
  ],
  hotshot: [
    'Hotshot',
    'win',
    'landing the next big hit',
    'Make the contact easy to read and return control straight away.',
  ],
  pathfinder: [
    'Pathfinder',
    'novelty',
    'following an unexplored lead',
    'Leave a glimpse of one reachable detour without marking the whole route.',
  ],
  lorekeeper: [
    'Lorekeeper',
    'novelty',
    'finding the next piece of a story',
    'Carry one unresolved clue into the next visit and let the player pursue it.',
  ],
  roleplayer: [
    'Roleplayer',
    'shift',
    'seeing a choice acknowledged',
    'Let one later reaction reflect the approach the player chose.',
  ],
  completionist: [
    'Completionist',
    'reward',
    'finishing a set within reach',
    'Show the closest unfinished set and where its next piece can be found.',
  ],
  builder: [
    'Builder',
    'reward',
    'coming back to a creation in progress',
    'Preserve one unfinished design and offer a quick way to resume shaping it.',
  ],
  optimizer: [
    'Optimizer',
    'practice',
    'improving on a known result',
    'Show the previous result next to one comparable measure of efficiency.',
  ],
  rival: [
    'Rival',
    'recovery',
    'winning a close rematch',
    'Offer a rematch under the same rules and show the deciding exchange.',
  ],
  lifeline: [
    'Lifeline',
    'recovery',
    'helping someone recover',
    'Make the effect of one assist visible to both players without taking control away.',
  ],
  host: [
    'Host',
    'reward',
    'getting the group together again',
    'Try a shared restart that keeps the group together and lets everyone opt out.',
  ],
  caretaker: [
    'Caretaker',
    'recovery',
    'seeing something they protected thrive',
    'Preserve a small sign of care between visits without penalizing time away.',
  ],
  solver: [
    'Solver',
    'win',
    'solving a problem with one new insight',
    'After a repeated mistake, offer a clue about the rule and leave the solution open.',
  ],
  'thrill-seeker': [
    'Thrill Seeker',
    'setback',
    'choosing to take a bigger risk',
    'Offer a clearly signposted risky choice with a visible way back to safety.',
  ],
  virtuoso: [
    'Virtuoso',
    'practice',
    'putting together a cleaner sequence',
    'Show where a streak broke and let players rehearse that beat.',
  ],
  instigator: [
    'Instigator',
    'novelty',
    'reproducing an odd interaction',
    'Let players retry an unusual move under the same starting conditions.',
  ],
  ghost: [
    'Ghost',
    'recovery',
    'pulling off a cleaner escape',
    'Let players recover from being spotted and compare that route with staying hidden.',
  ],
  survivor: [
    'Survivor',
    'recovery',
    'making a scarce resource last longer',
    'Signal the cost of the next risk while a safer route is still available.',
  ],
  driver: [
    'Driver',
    'practice',
    'nailing a difficult line',
    'Make the difference between two approaches visible at the exit of a turn.',
  ],
  coach: [
    'Coach',
    'shift',
    'seeing a tactical adjustment pay off',
    'Give one short comparison before and after a tactical change, then let the player decide.',
  ],
};
const groupName = (key) => angles[key]?.[0] || 'Other players';
const has = (key) => (r) => r.moments?.[key] != null;
const done = (r) => ['restarted', 'stopped'].includes(r.first);
const tally = (ls) => ({
  n: ls.length,
  again: ls.filter((r) => r.first === 'restarted').length,
  stop: ls.filter((r) => r.first === 'stopped').length,
  pending: ls.filter((r) => r.first === 'pending').length,
  still: ls.filter((r) => r.first === 'unreached').length,
});
const number = (v) => v.toLocaleString('en-US');
const share = (n, d) => number(n) + ' of ' + number(d);
const say = (stats) => {
  const { n, again, stop, still, pending } = stats;
  if (!n) return 'No supported profiles were observed.';
  if (n === 1)
    return again
      ? 'This bot started again.'
      : stop
        ? 'This bot stopped at the first ending.'
        : pending
          ? 'The bot requested another try, but a new start was never observed.'
          : 'This bot had yet to reach an ending when observation stopped.';
  if (again === n) return 'All ' + number(n) + ' bots started again.';
  if (stop === n) return 'All ' + number(n) + ' bots stopped at the first ending.';
  if (still === n) return 'None of the ' + number(n) + ' bots reached an ending during the test.';
  const s = [];
  if (again) s.push(number(again) + ' restarted');
  if (stop) s.push(number(stop) + ' stopped');
  if (still) s.push(number(still) + ' had no ending');
  if (pending) s.push(number(pending) + ' requested a restart without a confirmed start');
  return (
    'Of ' +
    number(n) +
    ' bots, ' +
    s.slice(0, -1).join(', ') +
    (s.length > 1 ? ' and ' : '') +
    s.at(-1) +
    '.'
  );
};
const facts = {
  setback: 'had a setback',
  rough: 'had a setback before any recorded success',
  cluster: 'had consecutive setbacks with no success in between',
  recovery: 'recorded a success after a setback',
  win: 'reached a breakthrough',
  novelty: 'discovered something new',
  reward: 'earned a reward',
  practice: 'completed a practice action',
  shift: 'changed their main goal',
};
function paragraph(key, rows, highlights) {
  const [title, favorite, why, proposal] = angles[key];
  const stats = tally(rows);
  const canCount = rows.every((r) => r.moments);
  const pattern =
    canCount &&
    [
      ...new Set([
        favorite,
        'cluster',
        'recovery',
        'rough',
        'win',
        'novelty',
        'reward',
        'shift',
        'setback',
        'practice',
      ]),
    ].find((k) => rows.some(has(k)));
  const affected = pattern ? rows.filter(has(pattern)) : [];
  const evidence = pattern
    ? (rows.length === 1
        ? 'It '
        : affected.length === rows.length
          ? 'Each bot '
          : share(affected.length, rows.length) + ' ') +
      (highlight(highlights, pattern)?.fact || facts[pattern]) +
      ' on the first attempt. '
    : '';
  const text = say(stats) + ' ' + evidence + 'One reason to return could be ' + why + '. ' + proposal;
  const example = affected[0] || rows[0];
  return {
    key,
    title,
    stats,
    text,
    pattern: pattern || null,
    affected: affected.length,
    example: { seat: example.seat, step: pattern ? example.moments[pattern] : example.step },
  };
}
const ideas = [
  [
    'cluster',
    'Give players room to recover',
    'two setbacks without a recorded success between them',
    'Try one earlier warning. Check whether the next action succeeds before another setback.',
  ],
  [
    'rough',
    'Teach the opening through play',
    'a setback before a first success',
    'Make the first useful action easier to spot. Check how many reach it before a setback.',
  ],
  [
    'recovery',
    'Keep the comeback visible',
    'a success after a setback',
    'Call out what worked right then. Check if players can repeat it without help.',
  ],
  [
    'win',
    'Give a good move a follow-up',
    'a breakthrough',
    'Try one optional target based on that move. Track whether players attempt it again.',
  ],
  [
    'novelty',
    'Leave a new possibility open',
    'a discovery',
    'Show one related possibility at the next break. Check whether players take a different path on their next try.',
  ],
  [
    'reward',
    'Make progress worth revisiting',
    'a reward',
    'Show one concrete use for what players earned. Track whether they use it on the next attempt.',
  ],
  [
    'shift',
    'Make changing plans easier',
    'a change of goal',
    'Check the moment just before the switch. Test a reversible choice and measure successful recoveries.',
  ],
  [
    'practice',
    'Let players recognize improvement',
    'a practice action',
    'Show one comparable earlier attempt. Check if the same action improves next time.',
  ],
  [
    'setback',
    'Make the cause of a miss clear',
    'a setback',
    'Show one actionable clue after a miss. Look for a successful follow-up.',
  ],
];
function themes(rows, stats, highlights) {
  const { n, again, stop } = stats;
  const out = [];
  if (!n)
    return [
      {
        title: 'Check the audience',
        body: 'Choose a supported profile or give the game pilot a way to act on those goals before drawing conclusions.',
      },
    ];
  if (!again && !stop)
    out.push({
      title: 'Observe an actual choice',
      body: 'There is no confirmed decision yet. Extend the test through the first ending and leave time for a new start before changing the game.',
    });
  const rich = rows.every((r) => r.moments);
  if (rich) {
    const candidates = ideas
      .map(([key, title, description, action]) => {
        const matches = rows.filter(has(key));
        const interests = new Set(matches.map((r) => r.persona)).size;
        const named = highlight(highlights, key);
        const who =
          n === 1
            ? 'The bot '
            : matches.length === n
              ? 'All ' + number(n) + ' bots '
              : share(matches.length, n) + ' bots ';
        const what = named?.fact || 'recorded ' + description;
        return {
          key,
          title: named?.title || title,
          body: who + what + '. ' + (named?.action || action),
          n: matches.length,
          interests,
        };
      })
      .filter((t) => t.n > 0);
    // Prefer the most widespread specific interruption, then the broadest
    // observed opportunities. Never add counts across overlapping themes.
    const trouble = candidates.filter((x) => ['rough', 'cluster'].includes(x.key));
    const rank = (a, b) => b.n - a.n || b.interests - a.interests;
    if (trouble.length) out.push(trouble.sort(rank)[0]);
    const next = candidates.filter((x) => !['rough', 'cluster', 'setback'].includes(x.key));
    if (!trouble.length && !next.some((x) => x.key === 'recovery'))
      next.push(...candidates.filter((x) => x.key === 'setback'));
    out.push(...next.sort(rank));
  }
  if (!out.length || !rich) {
    out.push({
      title: 'Find the turning point',
      body: rich
        ? 'The pilot recorded no specific turning point. Check the event mapping before interpreting the last action.'
        : 'This study lacks first-attempt event markers. Inspect a replay or run a new test before attributing a stop to a specific moment.',
    });
  }
  if (out.length < 3 && (again || stop))
    out.push({
      title: stop ? 'Check the last decision' : 'Check the next attempt',
      body: stop
        ? 'Inspect a stop and the last chance to recover. Test a small, optional next goal and count confirmed starts.'
        : 'Every resolved choice led to another start. Check whether the second attempt brings a different plan before adding more incentives.',
    });
  return out.slice(0, 3);
}

const pairText = (left, right) => {
  let resolved = 0,
    leftOnly = 0,
    rightOnly = 0;
  for (let i = 0; i < left.length; i++) {
    const a = left[i],
      b = right[i];
    if (!done(a) || !done(b)) continue;
    resolved++;
    if (a.first !== b.first) a.first === 'restarted' ? leftOnly++ : rightOnly++;
  }
  return { resolved, leftOnly, rightOnly, n: left.length };
};
function difference(left, right, heading, label) {
  const { resolved, leftOnly, rightOnly, n } = pairText(left, right);
  const differences = leftOnly + rightOnly;
  if (!resolved)
    return heading + ' No player had a confirmed decision in both tests (' + number(n) + ' paired starts).';
  return (
    heading +
    ' ' +
    share(differences, resolved) +
    ' resolved pairs had different decisions. ' +
    number(leftOnly) +
    ' restarted only ' +
    label[0] +
    ' and ' +
    number(rightOnly) +
    ' only ' +
    label[1] +
    '.' +
    (resolved < n
      ? ' Another ' + number(n - resolved) + ' pairs lacked a decision on at least one side.'
      : '')
  );
}
function reviewText(part) {
  const { kind, scout, native } = part;
  const both = scout.filter((x) => x.paired);
  const newCases = scout.filter(
    (x, i) => x.paired && x.left !== x.right && native[i].left === x.left
  ).length;
  const base = kind === 'selected' ? 'Flagged groups' : 'Random groups drawn from the rest';
  const prefix = base + ' (' + number(scout.length) + ' bots). ';
  return (
    prefix +
    (both.length
      ? 'The local reviewer and Scout made different decisions in ' +
        share(both.filter((x) => x.left !== x.right).length, both.length) +
        ' resolved pairs. In ' +
        number(newCases) +
        ' of those disagreements, both CPU bots had agreed.'
      : 'No pair had two resolved decisions.')
  );
}

export function makeBrief({ rows, scope, highlights, unsupported = [], comparisons = [], warnings = [] }) {
  const allowed = new Set(rosterKeys);
  const blocked = new Set(unsupported.map((id) => rosterKeys[id - 1]).filter((v) => allowed.has(v)));
  const usable = rows.filter((r) => allowed.has(r.persona) && !blocked.has(r.persona));
  const excluded = rows.length - usable.length;
  const profiles = rosterKeys
    .filter((k) => usable.some((r) => r.persona === k))
    .map((k) =>
      paragraph(
        k,
        usable.filter((r) => r.persona === k),
        highlights
      )
    );
  const stats = tally(usable);
  const notes = [...warnings];
  if (excluded)
    notes.push(
      number(excluded) +
        ' simulated ' +
        (excluded === 1 ? 'player was' : 'players were') +
        ' left out because the pilot cannot test those goals. ' +
        [...blocked]
          .filter((k) => rows.some((r) => r.persona === k))
          .map(groupName)
          .join(', ') +
        '.'
    );
  if (rows.some((x) => x.moments && !validMoments(x.moments, x.step)))
    throw Error('Invalid first-attempt evidence.');
  return {
    scope,
    stats,
    summary: say(stats),
    profiles,
    comparisons: excluded ? [] : comparisons,
    themes: themes(usable, stats, highlights),
    warnings: notes,
    caveat:
      'The bots use a shared rule to decide whether to try again. Only players can tell us what felt fun or brought them back later.',
  };
}

export function liveBrief(manifest, history, outcomes, stage) {
  const flags = manifest.personas;
  const warnings = [];
  if (stage !== 'complete')
    warnings.push(
      'This is a snapshot of an incomplete run. Refresh after it ends before prioritizing changes.'
    );
  if (manifest.replayOf) warnings.push('This replays existing inputs. Count the original once.');
  if (!flags.config.adapt)
    warnings.push('This is the fixed comparison. Initial persistence alone determines restart requests.');
  if (history.some((f) => f.lanes.some((l) => !l.heldFrame && l.alerts?.length)))
    warnings.push('Inspect the pilot alerts in the log before changing gameplay.');
  if (history.some((f) => f.lanes.some((l) => !l.heldFrame && l.mind?.strategy?.missed)))
    warnings.push(
      'Some planner checks were missed. Inspect the strategy log before comparing controllers.'
    );
  const rows = outcomes.rows.map((r) => {
    const step = r.decisions[0]?.at ?? history.at(-1).lanes[r.id].step;
    return {
      persona: flags.lanes[r.id].key,
      seat: r.id,
      first: r.first,
      step,
      moments: moments(history, r.id),
    };
  });
  return makeBrief({
    rows,
    scope: 'Current run · first attempt',
    highlights: flags.highlights,
    unsupported: flags.unsupported,
    warnings,
  });
}
export function scanBrief(data) {
  const [native, scout, ...rest] = data.controllers;
  const comparisons = [
    difference(scout.rows, native.rows, 'Scout and Native.', ['with Scout', 'with Native']),
  ];
  if (data.sample) {
    comparisons.push(
      ...data.sample.parts.map(reviewText),
      'The model rechecked two separate samples. Flagged groups were chosen for their CPU results. Do not pool these groups to estimate a rate for everyone.'
    );
  }
  rest.forEach((other, i) =>
    comparisons.push(
      difference(other.rows, scout.rows, 'Additional local model ' + (i + 1) + ' and Scout.', [
        'with this model',
        'with Scout',
      ])
    )
  );
  const rows = scout.rows.map((r) => ({ ...r, persona: r.profile }));
  return makeBrief({
    rows,
    scope: 'Fresh Scout players · first attempt',
    highlights: data.highlights,
    unsupported: data.unsupported,
    comparisons,
    warnings: data.ok
      ? []
      : [
          'A pilot alert or a required measurement failed. Inspect the failing cases before acting on this summary.',
        ],
  });
}
export function studyBrief(study) {
  const scout = study.planners.findIndex((p) => p.id === 'scout');
  const id = scout < 0 ? 0 : scout;
  const fresh = study.visits[id + '-fresh'],
    returning = study.visits[id + '-returning'];
  const comparisons = [
    difference(returning, fresh, 'After one assigned practice visit.', ['after practice', 'when fresh']),
  ];
  if (id)
    comparisons.push(
      difference(fresh, study.visits['0-fresh'], 'Scout and Native.', ['with Scout', 'with Native'])
    );
  let model = 0;
  study.planners.forEach((p, i) => {
    if (i > 0 && i !== id)
      comparisons.push(
        difference(
          study.visits[i + '-fresh'],
          fresh,
          'Additional local model ' + ++model + ' and ' + (id ? 'Scout' : 'Native') + '.',
          ['with this model', 'with the CPU baseline']
        )
      );
  });
  const warnings = Object.values(study.visits).some((list) => list.some((r) => r.alerts))
    ? ['The pilot reported alerts. Check the affected visits before interpreting this study.']
    : [];
  return makeBrief({
    warnings,
    rows: fresh,
    highlights: study.highlights,
    scope: 'Fresh ' + (id ? 'Scout' : 'Native') + ' players · first attempt',
    unsupported: study.unsupported,
    comparisons,
  });
}

// Use only known profile copy, counts and controlled labels. Do not echo
// titles, alerts, adapter notes, API replies, credentials or player data.
export function improvementPrompt(brief) {
  return [
    'Help me improve this game. Inspect the build, the current controls and its tests before proposing changes. Check what already exists.',
    'Evidence from The Gauntlet',
    brief.scope + '. ' + brief.summary,
    brief.caveat,
    'A restart requires another observed start after the first ending. No ending and an unconfirmed request are separate from a stop. The audience is a designed sample. The suggestions below are hypotheses, never player quotes.',
    ...brief.warnings,
    '\nPriorities to investigate',
    ...brief.themes.map((t, i) => i + 1 + '. ' + t.title + '. ' + t.body),
    'Reach can overlap. Never sum the themes. A success here means a recorded practice action, reward or breakthrough.',
    ...(brief.profiles.length
      ? ['\nReasons to try again by starting goal', ...brief.profiles.map((p) => p.title + ' — ' + p.text)]
      : []),
    ...(brief.comparisons.length ? ['\nChecks on the interpretation', ...brief.comparisons] : []),
    '\nWhat I need',
    '1. Verify the evidence first. If a run is incomplete, lacks a usable choice, or fails a measurement, fix the test or request the missing evidence before tuning the game.',
    '2. Rank the smallest changes by reach, effort and risk. Pick ONE reversible experiment that fits this game. Explain who might benefit and who might lose a valued challenge or discovery. Avoid coercive rewards.',
    '3. Specify the exact change and an off switch. Preserve saves, controls, accessibility and difficulty options. Keep game files and data private. Avoid unrelated edits.',
    '4. Compare the unchanged build and the variant with identical players, boards and time limits. Report first-attempt outcomes by starting goal and skill, including unresolved attempts. Track a concrete behavior the change should affect, a possible downside and a rollback rule. Keep the bot decision rule fixed.',
    '5. End with one neutral player question and a plan to check voluntary replay and later return separately. State what the simulation cannot establish.',
  ].join('\n');
}
