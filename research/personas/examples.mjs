/* Produce examples of paired study assignments. The command never launches a game. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
globalThis.window = globalThis;
for (const name of ['cards', 'polls', 'survey', 'titles', 'questions', 'tally', 'panel'])
  await import('./' + name + '.js');
const base = resolve(process.argv[2] || 'artifacts/panel-examples');
const questionLabel = 'Fictional speed exercise only, 40 invented pairs';
const before = [6, 3, 7, 1, 10, 3, 0, 1, 9];
const cells = Tally.empty();
for (const [i, count] of before.entries()) cells[5 * Math.floor(i / 3) + (i % 3)] = count;
const shift = Tally.report(CARDS[0], QUESTIONS[0], questionLabel, cells, 'shift');
const planned = [
  [
    '01-full-deck',
    { mode: 'deck', mix: CARDS },
    216,
    2,
    'quota',
    'Two starts for every one of the 216 designed cases. Run the same start in A and B. Use for coverage only.',
  ],
  [
    '02-six-motives',
    { mode: 'deck', mix: CARDS.slice(0, 6) },
    1080,
    3,
    'quota',
    'Equal time for the first six cards. Each of the 54 cases gets 20 profiles. Designed coverage only.',
  ],
  [
    '03-rpg-scenario',
    {
      mode: 'custom',
      context: 'Fictional RPG exercise only, 40 invented answers',
      mix: [{ card: CARDS[3], counts: [10, 5, 1, 2, 6, 4, 1, 4, 7] }],
    },
    1000,
    3,
    'quota',
    'An invented joint distribution for one RPG decision, to demonstrate the file format. Rows are level, branch and gear. Columns are zero, three and ten optional fights. Replace all counts with your own before interpreting this as a local sample.',
  ],
  [
    '04-souls-poll',
    { mode: 'poll', card: CARDS[1], poll: POLLS.find((p) => p.n === 526) },
    1000,
    3,
    'quota',
    'Revisit the six answers in the 526-vote poll. The first two options concern claimed ability. No controller instructions are assigned.',
  ],
  [
    '05-manager-poll',
    { mode: 'poll', card: CARDS[23], poll: POLLS.find((p) => p.n === 136) },
    1000,
    3,
    'quota',
    'Revisit four choices combining delegation of lineups and management of games in one historical baseball poll.',
  ],
  [
    '06-action-survey',
    { mode: 'survey', card: CARDS[5], survey: SURVEY.sets[5], threshold: 75 },
    1000,
    1,
    'draw',
    'Draw from the 180-person action-interest slice. Preserve the pairing of challenge and strategic interest. These are scores only.',
  ],
  [
    '07-title-survey',
    { mode: 'title', titleChoice: [TITLES, 0, 'items'] },
    1000,
    1,
    'bootstrap',
    'A sensitivity exercise. Resample the 135 joint practice and story answers at the original size, then allocate 1,000 profiles proportionally to that resample. No behaviors or game content.',
  ],
  [
    '08-two-decisions',
    { mode: 'shift', card: CARDS[0], context: questionLabel, tally: shift },
    1000,
    2,
    'quota',
    'A made-up speedrunning example. Of 40 invented answer pairs, 25 keep the same goal and 15 change. Scaling to 1,000 profiles preserves those joint choices. The last timed attempt is a change within the scenario, separate from the A/B build comparison.',
  ],
];
await mkdir(base, { recursive: true });
const rows = [];
for (const [file, config, size, repeats, method, note] of planned) {
  const src = Panel.source(config);
  if (file === '02-six-motives') src.title = 'First six cards · balanced coverage';
  const plan = Panel.plan(src, { size, repeats, method, seed: 412 });
  const detail = Panel.json(plan, CARDS);
  const flat = Panel.csv(plan);
  const result = JSON.parse(detail);
  const keys = result.source.entries.map((e) => e.key);
  const tallies = keys.map(() => 0);
  const sizes = new Map();
  for (const pair of result.pairs) {
    assert.ok(keys.includes(pair.cell));
    if (pair.repeat === 1) {
      assert.ok(!sizes.has(pair.profile));
      sizes.set(pair.profile, pair);
      tallies[keys.indexOf(pair.cell)]++;
    } else {
      assert.equal(pair.cell, sizes.get(pair.profile).cell);
      assert.equal(pair.profileSeed, sizes.get(pair.profile).profileSeed);
    }
  }
  assert.deepEqual(tallies, plan.counts);
  assert.equal(result.pairs.length, size * repeats);
  if (file === '01-full-deck') assert.ok(tallies.every((n) => n === 1));
  if (file === '02-six-motives') assert.ok(tallies.every((n) => n === 20));
  if (file === '03-rpg-scenario') assert.deepEqual(tallies, [250, 125, 25, 50, 150, 100, 25, 100, 175]);
  if (file === '04-souls-poll') assert.deepEqual(tallies, [17, 48, 63, 321, 112, 439]);
  if (file === '05-manager-poll') assert.deepEqual(tallies, [331, 346, 73, 250]);
  if (file === '08-two-decisions') assert.deepEqual(tallies, [150, 75, 175, 25, 250, 75, 0, 25, 225]);
  if (src.kind === 'answers' || src.kind === 'scores') {
    assert.equal(
      result.briefs.some((x) => x.compare),
      false
    );
    assert.ok(result.source.entries.every((e) => !e.policy));
  }
  assert.equal(flat.split('\r\n').length, size * repeats + 2);
  await writeFile(join(base, file + '.json'), detail + '\n');
  await writeFile(join(base, file + '.csv'), flat);
  rows.push(`## ${file}

${note}

${size.toLocaleString('en-US')} profiles × ${repeats} starts = ${plan.trials.toLocaleString('en-US')} A/B pairs. Method — ${method}. Source — ${src.url ? '[' + src.title + '](' + src.url + ')' : src.title}.

${src.note}`);
}
const readme = `# The Gauntlet · Eight sample plans

Gigant Head · Player cards · First edition

These are paired assignments. No human or bot has played a game in these files. A profile keeps its assigned cell and profile seed. Each repeat changes the scenario seed. Use the same scenario in both builds, in the indicated order. A repeat adds a condition for an existing profile, never another independent player.

Start with the JSON for the full assumptions, cell definitions, any missing cells and a list of pairs. In CSV, each row is a pair. The weight on each row describes the original cell. Do not sum weights down the repeated rows. Seed 412 is fixed for all examples. Treat identifiers as local to a single example.

${rows.join('\n\n')}

Generated by research/personas/examples.mjs using public summaries and invented cases. Original contributions under Apache 2.0. The pre-release sample is from Possler, Daneels and Bowman under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Community threads and third-party materials retain their own terms. See the field guide for source limitations.
`;
await writeFile(join(base, 'README.md'), readme);
console.log(planned.length, 'paired plan examples verified in both formats.');
