// Optional vocabulary. One entry must describe *every* signal of its
// type from the pilot. Keep model prose and game-supplied text out of the prompt.
const choices = {
  delivery: [
    'win',
    'completed a delivery',
    'Offer a route to beat',
    'Show the previous route length at the next start. Check if players try a shorter path.',
  ],
  boss: [
    'win',
    'defeated a boss',
    'Make the next challenge visible',
    'Preview the next opponent after a win. Check how many choose another fight.',
  ],
  timing: [
    'win',
    'landed a well-timed move',
    'Make good timing repeatable',
    'Show a brief cue on a clean hit. Check how often the next attempt repeats it.',
  ],
  clear: [
    'win',
    'cleared a stage',
    'Give the clear a follow-up',
    'Preview the next challenge and keep another attempt easy to launch.',
  ],
  solution: [
    'win',
    'solved a puzzle',
    'Let players test what they learned',
    'Offer a second puzzle with one changed rule. Watch for unprompted solutions.',
  ],
  combo: [
    'win',
    'completed a combo',
    'Offer a slightly longer chain',
    'Show one optional extension to the last successful sequence. Track attempts to use it.',
  ],
  pickup: [
    'reward',
    'collected an item',
    'Give the pickup a purpose',
    'Show one use for the item on the next attempt. Measure whether players use it.',
  ],
  score: [
    'reward',
    'scored points',
    'Make a personal target easy to spot',
    'Show the previous best at the next start. Check for another attempt at the same target.',
  ],
  upgrade: [
    'reward',
    'picked an upgrade',
    'Make the choice visible in play',
    'Show when the upgrade first helps. Count later choices to use it again.',
  ],
  checkpoint: [
    'reward',
    'reached a checkpoint',
    'Keep the next checkpoint in sight',
    'Preview the next stretch and track how many reach it without taking a shortcut.',
  ],
  explore: [
    'novelty',
    'explored a new area',
    'Leave a path to revisit',
    'Show a glimpse of a nearby path before the next start. Count voluntary detours.',
  ],
  fork: [
    'novelty',
    'found a new junction',
    'Make alternate routes worth a second look',
    'Briefly mark one untried turn. Check whether the next route changes.',
  ],
  option: [
    'novelty',
    'uncovered a new option',
    'Leave a new choice open',
    'Highlight the new option once, then check whether it gets used.',
  ],
  recipe: [
    'novelty',
    'discovered a combination',
    'Leave a combination unfinished',
    'Preview one compatible item and measure whether players try the new pairing.',
  ],
  route: [
    'practice',
    'practiced a route',
    'Make route improvement visible',
    'Show a previous split. Check whether players beat it without skipping the goal.',
  ],
  hit: [
    'practice',
    'landed a hit',
    'Make successful contact readable',
    'Keep the contact cue short. Check if players can repeat the hit.',
  ],
  dodge: [
    'practice',
    'dodged a threat',
    'Make the dodge teachable',
    'Preserve the warning and check whether the next dodge succeeds.',
  ],
  obstacle: [
    'setback',
    'ran into an obstacle',
    'Make the obstacle easier to read',
    'Test an earlier cue before contact. Count successful corrections.',
  ],
  damage: [
    'setback',
    'took damage',
    'Make the source of damage clear',
    'Highlight the approaching threat briefly and count successful recoveries.',
  ],
  miss: [
    'setback',
    'missed a target',
    'Make a near miss useful',
    'Indicate the direction of the miss and check the next attempt.',
  ],
  timeout: [
    'setback',
    'ran out of time',
    'Show where time ran out',
    'Mark the last achievable split and compare progress on the next attempt.',
  ],
};
export function validHighlights(map) {
  return (
    !!map &&
    typeof map === 'object' &&
    !Array.isArray(map) &&
    Object.entries(map).every(
      ([key, word]) => typeof word === 'string' && Object.hasOwn(choices, word) && choices[word][0] === key
    )
  );
}
export function highlight(map, key) {
  if (!validHighlights(map) || !Object.hasOwn(map, key)) return null;
  const [, fact, title, action] = choices[map[key]];
  return { fact, title, action };
}
