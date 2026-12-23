# Live personas

[Home](../README.md) · [Player cards](../research/personas/README.md) · [Game adapter](adapter.md) · [Privacy](../SECURITY.md)

Pick a group you want to design for. Watch its members make choices, then ask whether those choices change when the same bots can learn. When people can play the build, use the same study to check whether knowing a person's starting goal actually improves a prediction.

## First run

Use Node 20 or newer, a local Chrome, Edge or Playwright Chromium browser and the checked-out source. Start with the included Garden Courier puzzle.

```sh
npm ci
npm run personas
```

1. Choose **Arcade regulars**, keep nine screens and select **Start live test**. Each screen runs its own copy of the game.
2. Pick Fizz. Read the action under the game and watch the gold priority change. **Changes** jumps to recorded turning points. **Numbers** compares the current values with the group. Click the retry margin for a breakdown.
3. Press **Pause** and advance one observation. Use the timeline to review a moment. **Live** returns to the newest frame. **Finish** ends all active games and saves a partial recording.
4. Let a test finish normally. Select **Results → Run fixed match**. At the end, open **Results → Compare recordings**. Check a first difference in actual inputs, then inspect a first ending.
5. Open **Cohorts** for a larger study. Choose **Feedback** on a completed recording or **Plan feedback** on a saved cohort to prepare a voluntary check-in.

In the live room, number keys 1–9 select a player, the arrow keys move through frames and L opens the log. Space pauses or resumes live play, or toggles playback after completion. Shortcuts are inactive while editing a field or using a button. An expanded screen returns to the wall with Escape.

![Audience editor with player weights and a nine-person lineup](media/audience.png)

## Design the population

| Control | Effect |
| --- | --- |
| Target audience | Start with one of six constructed mixes. Choosing a preset restores its starting assumptions. |
| Weight under each portrait | Relative frequency. Zero excludes that persona. Equal shares test coverage. They give no information about market size. |
| Portrait | Edit a 3 × 3 table of approach and setting. Give each combination its own weight. For example, put 3 units in one progression cell, 1 in another and zero elsewhere to model a hypothetical 3-to-1 split. |
| Skill distribution | Weight Learning, Familiar and Practiced independently of preferences. Skill effects depend on the pilot. |
| Starting preferences | Shift technique, discovery, progress, speed, safety, planning or persistence for the group. Variation adds seeded individual differences. |
| Seed and game seeds | The study seed determines the draw. Same board keeps a common game seed. Varied boards assign game seeds per profile. The game must honor the seed. |
| Fixed quotas | Use largest remainders with seeded tie breaks. Allocate cards across the entire pool, then joint settings inside each card. Allocate skill independently and shuffle. |
| Random draws | Sample each assignment with replacement. A rare interest may receive no seats. Check the realized lineup. |
| Pool size and group | Zero means one group. A pool can contain up to 10,000 profiles. Each group has 1–12 live screens. The last group can be shorter. |

**Try a coverage study.** Choose **Across the deck**, 12 screens, 216 profiles, fixed quotas and varied boards. Keep all card and cell weights equal. You get one case per cell on the 24 cards and 18 groups. This is a sensitivity check. A single case in a cell cannot estimate a population proportion. For repeat tests, change the seed and report disagreements, including missing endings. Keep the original pool and settings when moving between groups.

**Save mix** exports settings to JSON. **Import** accepts this format or an offline card planner file containing deck, coverage or custom counts. The importer takes the counts from the planner. It creates a fresh assignment for this game and leaves out the original course, repeated plays, build labels and any participant details.

### Which traits travel across games?

The [population module](../web/engine/population.mjs) gives each card seven starting priorities, one accent for each approach and a commitment setting. The accent adds 18 points to one priority. The setting changes persistence by −14, 0 or +14 and affects the threshold for reconsidering a goal. The controller draws two independent uniform values and uses their centered sum for bounded variation. Skill starts near 24, 53 or 80 on its own 0–100 scale. Final values are bounded. All numbers are editable assumptions.

A preference for a branching build could show up as planning in a game with no equipment. That is a limited substitute. The pilot labels partial matches on the card and in the cohort view. Inspect its declared scope before interpreting a result. The sample pilot can compare route lengths because the game exposes the map. The example cannot establish visual readability, motor feel or how someone discovers an undocumented control.

## Follow a player

![Live game views and a selected player's current goal and changes](media/personas.png)

The card describes a starting point. Each bot has its own state. The default Native controller carries it across attempts within the session and starts fresh on the next visit. Use [Agents and memory](agents.md) to remember practice, select a different planner, change boards independently or compare fresh and returning players. Cohorts and the adaptive versus fixed control keep their original settings. The monitor shows the selected action, observed cues and the controller's stated rationale.

- The white tick is the starting priority. The bar is the current priority. Skill, curiosity and friction show the model's history on a 0–100 scale.
- A first discovery counts once per key. Practice has diminishing skill gains. Setbacks increase friction and usually promote safety. Repeated easy successes can raise routine. Rewards build momentum. These are designed responses to events.
- Salient observations pull preferences 8.7% toward their starting values before applying updates. Changes stay within 27 points of the starting priority, or 20 for persistence. An idle frame adds no evidence.
- A goal can change only at an observation, after a minimum interval and with sufficient advantage. The three settings use 3, 6 or 9 steps and 3, 5 or 7 points respectively. See [goal ranking and updates](../web/engine/motivation.mjs).
- A pilot can also define specific techniques. Both conditions try each once in the same initial order when opportunities exist. Only a resolved trial updates that player's counts. After this phase the adaptive bot scores each technique with its current priority, recent evidence accumulated in the session and an exploration bonus. [The scoring rule](../web/engine/technique.mjs) uses `(successes + 2) / (attempts + 3)` to shrink extreme estimates from small counts. The fixed bot uses its starting priorities. The monitor distinguishes a recommended technique from one actually used.

**Log** filters by player, action, event, goal change, retry or technique trial. Each entry opens its recorded frame. **Numbers → Inspect game state** reveals the state supplied by the game and what the controller calculated. **CSV** exports one row per active observation. **JSON** includes the declared population and full decision history. Both exports can contain private game information.

### What counts as coming back?

Immediate retries, intended future play, enjoyment and later voluntary visits answer different questions. A retry can reflect frustration, mastery, curiosity or unfinished business. Scoring a game from retries alone would hide those differences.

At a genuine ending the controller votes with a signed margin. Persistence, improvement, discovery and progress can contribute positively. Friction, repetition and prior attempts can pull the other way. Values above zero request another attempt. The next game start confirms it. The breakdown also identifies terms whose removal alone would reverse that particular decision. This is sensitivity of a rule, with all other terms held constant. It cannot establish what a design change would cause.

The first-choice fraction is confirmed restarts divided by confirmed restarts plus explicit stops. Open attempts and unconfirmed restart inputs stay visible and outside this denominator. Further starts describe persistence within the same session. Held frames add no extra evidence. A score that resets at restart can be inspected at the first ending as well as the final active sample.

### Test the retry rule

Open **Results → How much does one assumption change retry choices?** Select a term with a nonzero contribution. Move its weight between 0% and 200%. **Remove** sets it to zero and **Original** restores the recorded weight. The calculation uses the same resolved first decisions and the same trajectories. It recomputes one request per eligible player, keeping all other terms fixed. The source recording and preference settings stay unchanged.

The first bar counts recorded restarts. The second counts requests the rule would make at the selected weight. The table links to the players whose decisions change. A margin of exactly zero is a stop. A missing breakdown, an unresolved attempt and a pending request cannot enter the calculation. The [calculation](../web/engine/retry-weights.mjs) uses the recorded tenths of a point and rounds the adjusted margin once.

![A Garden Courier example where removing persistence changes one of 24 first decisions](media/retry-weights.png)

### Compare like with like

The fixed control sees game events and keeps its initial skill and preferences. Its retry rule retains initial persistence and the cost of prior attempts. Each condition can take different actions and encounter different states. This comparison measures several changes together. It cannot isolate one learning rule.

A matched comparison requires two complete, opposite modes with the same game and controller hashes, model version hash, browser, viewport, seeds, initial assignments, step timing and budget. Replay copies cannot serve as extra controls. The report compares planned game inputs at common active steps, ignoring explanatory text. Counts of changed choices use only people with a resolved first ending on both sides. Always read how many were excluded. The mode might also affect whether someone reaches an ending at all.

## Run a full cohort

**Cohorts** starts at the first group, plays groups in order and shows progress. The matched option plays every profile in both modes. A confirmation shows the total number of sessions. The study can take considerable time. Use **Stop study** to cancel it. A stop keeps finished group files on disk. Only full studies appear under Saved studies. Use **Use this mix** to watch a group with normal capture.

This mode still drives the real local game through the same browser controls. It omits screenshots and the frame archive. The UI stores a plan, per-group summaries and a final summary under `cohorts/<study-id>` inside the configured recordings folder. The summary can be viewed by persona, initial goal or skill and exported as CSV or JSON. The files contain simulated assignments and potentially sensitive game measurements.

### Find a player in a large study

Choose **Explore players** on a completed study. Search by number, name or approach. Narrow the list by starting goal, skill and behavior. **Different retry choices** includes only players who reached a resolved choice in both modes. **Unresolved in any mode** finds the excluded cases. The table shows the first ending or last observation of an unfinished first attempt. Goal switches and skill gains cover the whole session.

Choose a game measurement and sort by **Largest difference**. The two averages use the same players with finite readings in both modes. Missing values stay missing. When the two modes have different durations, a difference in a cumulative measure can reflect time spent. **Filtered CSV** exports one row per player and mode, including first-attempt measurements and start and end priorities. Signed first-choice terms are available for new studies. Earlier compact files retain their results without an inferred breakdown.

Use **Inspect** to see the starting approach, setting, priorities and the first step at which controls diverged. **Watch adaptive** or **Watch fixed** starts a fresh recording of the original group, focused on that player. The server checks the group against the saved study. The interface rebuilds the selected assignment and verifies the board seed and profile before starting it. This check detects some inconsistencies and cannot certify authenticity. A new run can differ if the browser or game is nondeterministic. For evidence of the original input sequence, use a full live recording.

**Try it on Garden Courier.** In Audience import [garden-audience.json](../examples/garden-audience.json), then choose **Cohorts → Run matched study**. This plays 24 profiles twice in groups of eight on varied boards with seed 7575. In our run 23 adaptive and 18 fixed players restarted at their first opportunity. All 24 reached a decision in both modes. Under **Explore players** open the retry check, choose **Persistence** and select **Remove**. Dusk’s margin moves from −0.9 to +8.8 because the original persistence contribution was −9.7. The changed request is hypothetical. The game confirmed 23 adaptive restarts.

For a terminal run, save a mix first. Point `--runs` to the same cohorts directory as the live server if you want it to find the result.

```sh
node tools/cohort.mjs --mix gauntlet-audience.json --game examples/garden.html --pilot examples/garden-personas.mjs --matched --runs artifacts/studies/cohorts
node server.mjs --game examples/garden.html --pilot examples/garden-personas.mjs --runs artifacts/studies --open
```

By default both the CLI and local server use `~/.playtest-observatory/game-runs/cohorts`. Keep folders private. A full recording can occupy hundreds of megabytes. See [storage and removal](../SECURITY.md).

## Compare with voluntary feedback

Write down the build, intended audience, mix and question before seeing responses. Keep a separate set of future participants for any model you revise. Access to a game, invitations, rewards, reminders, playtime and the definition of an ending can change the comparison. Record them in the study protocol. This is a local workflow for willing participants. Arrange privacy, data retention and withdrawal with participants before collecting anything.

1. Finish a recording or choose a saved study in **Cohorts**. Use **Plan feedback → Get offline form**. Each file is bound to a particular build and recording or study ID. A matched cohort uses the adaptive forecasts. The form reveals no individual bot profiles or predictions.
2. Give the form to the volunteer before play. Ask them to choose a goal and familiarity level. They can also rate how much each of seven interests matters to them. These can overlap. They can decline, skip ratings or discard their entry. Let them choose whether to retry. Do not require an extra attempt.
3. After play, the form can save a JSON file. It asks about enjoyment and frustration separately, the first retry, willingness to play another day and the main reason for the first choice. An optional last goal helps distinguish a change of plans from a single intention. A player can give high enjoyment and choose to stop because they achieved their goal.
4. After seven full days, players can reopen the original file in the form and voluntarily report whether they returned between 24 and 168 hours after the first session. A follow-up uses the same random code. It asks separately what influenced the decision to return or stay away. A skipped follow-up or lack of access never becomes a negative outcome.
5. **Load responses** in the linked study. Imports validate the schema, consent, build, study and allowed answers. Duplicate codes merge only for consistent responses. The code does not verify a unique person. Check the response library before and after withdrawal. Save a collection outside the repository if needed. Closing or reloading the tab clears its in-memory responses.

Compare distributions before means. A 1–7 rating is a person's ordered answer. Its mean is a descriptive convenience. The reason table shows the denominators for first retries, intentions and later visits separately. Choose a starting goal, prior experience and one declared interest level together to inspect a specific audience. Filters change the displayed human sample and keep the bot forecasts fixed. Interest filters exclude unanswered items. The original response format remains readable. New forms use version 2 and can complete a follow-up from a version 1 file without supplying missing interests. A stated reason can suggest what to test next. It cannot demonstrate a cause.

**Where did experience and behavior differ?** Look for players who rated enjoyment 6 or 7 and stopped, or reported frustration 6 or 7 and retried. These high-rating bands are an exploratory choice. Each row counts only reports with both answers. Later visits require a yes or an explicit no with access. Comparing pre-play and final goals uses only specific named goals at both times. Do not count the same volunteer twice when their interests overlap. The optional interest questions are self-reports and do not automatically set the distribution for a future study.

**Does the starting goal help?** Freeze the simulated retry fractions before inviting people. Score each eligible self-reported first choice as 1 for a restart and 0 for a stop. The dashboard uses the mean of `(simulated fraction − reported choice)²` twice. One fraction comes from the entire simulated group, the other from the player's declared starting goal. The two scores use identical people with a matching goal, a resolved choice and at least one eligible bot in that goal. Report exclusions. Lower error means closer predictions on these responses. It is possible for both forecasts to be poor. A handful of exact matches is weak evidence. Neither score predicts fun or week-long retention.

For a future game-side integration, [observedOutcomes](../web/engine/fieldwork.mjs) is a pure event reducer. It does not install tracking, store events, identify a person, send data or silently join survey records. Feed it only consented, time-ordered events. A host should supply a separate voluntary session as a `visit`, record a `choice` only when the player really can stop or restart, and log a deliberate `leave` separately from a crash, disconnect or unknown exit.

```js
import { observedOutcomes } from './web/engine/fieldwork.mjs';

// Constructed example for testing the integration.
const day = 86_400_000;
const result = observedOutcomes({
  optIn: true,
  events: [
    { type: 'start', ms: 0 },
    { type: 'choice', ms: 70_000 },
    { type: 'leave', ms: 74_000 },
    { type: 'visit', ms: 3 * day, voluntary: true }
  ],
  coveredThroughMs: 7 * day,
  followupAvailable: true
});
// { source: 'game-events', again: 'no', week: 'yes' }
```

A fully covered week with access and no qualifying visit is a negative. Otherwise absence can mean pending observation or unavailable access. Do not submit game events as self-reports. When comparing retention across releases, define an eligible return, account for cross-device gaps, incentives and loss of access, and count people rather than sessions.

## Give the agents a game

Implement the [standalone browser contract](adapter.md) and keep your controller in a trusted local module. [Garden Courier's persona controller](../examples/garden-personas.mjs) is a complete example. Use `spec.personas` in place of a hard-coded `spec.lanes` list.

| Contract | Meaning |
| --- | --- |
| `spec.personas.preset` | One of `arcade`, `mastery`, `progress`, `curiosity`, `relaxed` or `all`. |
| `spec.personas.scope` | Explain inputs, privileged knowledge, missing mechanics and limits in plain language. |
| `spec.personas.unsupported` | One-based card IDs with only a partial match in this game. |
| `spec.personas.actions` | Six short labels in technique, discovery, progress, speed, safety and planning order. Persistence affects quitting. |
| `decide({state, events, memory, mind, profile, seed, step})` | Return legal inputs using the previous observation. Use `mind.tactic`, `mind.values`, `mind.skill` and per-lane memory to make different choices. The controller enforces any lag or visibility limit. |
| `measure(context)` | Report game metrics and status. Leave a retryable ending nonterminal so the model can choose. |
| `signals({state, events, plan, profile, seed, step, elapsed, counts})` | Convert only newly observed cues into learning events. This function runs at step zero too. Make it deterministic without relying on `decide` side effects. |
| `spec.personas.techniques` and `trial({state, events, plan})` | Optional array of 2–8 unique `{name, motive}` items. Use `mind.practice.next` to select a method. Mark its zero-based `technique` in the input plan. A trial returns true or false only on an unambiguous resolution. Otherwise return null, including at step zero. |

A signal has a `type` and a short `label`. Practice, breakthrough and reward may set `axis` to `precision`, `discovery`, `progress`, `pace`, `safety` or `planning`. A `novelty` needs a stable `key` so repeated contact does not earn a first-discovery bonus. Use `setback` for a meaningful loss and `stalled` for repeated lack of progress. Avoid granting both practice and a breakthrough for one action. Emit `start` when the game starts and `finish` when a genuine retry decision is available. If the bot chooses to retry, send the actual restart input and wait for the new `start` signal. A missing confirmation beyond six observations stops the test with a controller error.

```sh
node server.mjs --game build.html --pilot my-personas.mjs --open
npm run test:live
```

The optional `--count` caps the number of simultaneous profiles in this server. The `--against` option is reserved for the fixed-lane build comparison. To reproduce a recording, use the [replay procedure](adapter.md#replay-and-verify) with the pinned game and pilot files. Model identity also covers the card data, population and motivation modules and, when used, technique code. The project checks those inputs for compatibility. It cannot verify the authenticity of files supplied by another person.
