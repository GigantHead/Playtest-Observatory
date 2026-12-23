# Validate a playtest forecast against players

[Developer setup](developers.md) · [Agents and memory](agents.md) · [Data handling](../SECURITY.md)

The question is deliberately narrow. **Among first-time players who wanted the same thing and had a free choice after an ending, how often did they start another attempt?** A player can love a short game and stop after finishing it. Another can retry despite frustration. The Gauntlet keeps first decisions, enjoyment and later visits separate.

![Worked example with four fictional activities, simulated estimates, unresolved ranges and invented player responses](media/validation.png)

*The image uses fictional data. It illustrates the interface and cannot establish the accuracy of any controller.*

## Freeze first

1. Choose the build, audience, session budget, supported starting activities, primary source and question before inspecting volunteer outcomes. Save a dated plan privately. An [example plan](../examples/study-plan.md) is included.
2. Run `npx gauntlet study courier` using the [starter project](developers.md). For a complete local comparison in the studio, open **Agents → Agent studies → New comparison**. Use an isolated bank and a board seed different from the roster seed. Native and Scout are built in. Choose another local planner first to include it.
3. Inspect coverage. An activity is eligible only when the pilot supports it and **every controller** has at least three resolved first decisions. The floor prevents comparing a controller with no evidence. It is much too small to establish precision. Increase coverage before inviting players or describe the excluded population explicitly.
4. Open **Validate against players** for that study. Save `forecast.json` before accepting any responses. Preserve the game, pilot, plan, study folder and version separately. The command-line study already saves the kit under `.gauntlet/forecasts/STUDY_ID`. From the studio, **Load forecast** also accepts a saved file without its original study.
5. Give volunteers only `check-in.html` and the intended game build. The form contains neither a game nor any agent predictions. Use `invite.json` for game instrumentation. Keep the forecast, model labels, bot logs and analysis away from participants.

The SHA-256 fingerprint binds a response to one set of simulated outcomes, build, pilot, controller identities and settings. It detects accidental mismatch. Anyone able to edit files can also create a new set. A fingerprint cannot establish authorship, independent participation or when the predictions were frozen. Preserve an independent dated record before human play.

## Collect two different kinds of evidence

### Voluntary self-report

The HTML file runs offline. Before play, the participant chooses one primary activity from neutral descriptions, an optional second interest and whether they have played the build before. They can decline or skip. Keep the form open while the game runs in a separate window. At the end they can report a free retry, enjoyment and frustration from 1 to 7, what mattered, changes of goal and intent to return. They review a JSON download and choose whether to share it privately.

At least seven full days later they may reopen the same form, select their **original response file**, confirm timing and consent, and update the answer about voluntary return and its reason. The first session stays fixed. Visits between 24 and 168 hours inclusive count. Exclude required tests and prompted play. No reminder or scheduling service is built in.

### Game events

After a separate opt-in, an instrumented game can record the first offer and the resulting action. Use the included demo to see how this works on a local machine.

```sh
npx gauntlet play courier --study STUDY_ID
```

The sample player accepts only the matching, unmodified Garden Courier game. It launches a separate loopback page with a keyboard game. The page can be used without recording. It chooses a random board from the simulated activity’s fresh boards, falling back to all study boards for an unmatched starting goal. No answers are posted to the server. The first completed delivery creates the choice. Pressing R **after** delivery confirms a new start. Ending the session first records a stop. Resetting midway leaves the first choice unresolved. The demo records no week-long observation and that outcome stays pending.

Use `the-gauntlet/players` in an ESM game project or bundler. The module is dependency-free and works in a browser with Web Crypto. The package includes TypeScript declarations for `the-gauntlet/players`, `the-gauntlet/forecast`, `the-gauntlet/validation` and `the-gauntlet/check-in`. See [typed examples](../tests/types.mts) in the source distribution. Here is a minimal integration into an existing game that offers a retry after a run.

```js
import { startPlayer } from 'the-gauntlet/players';

// Load the organizer's invitation and compare it with a trusted build ID.
// Obtain the first two answers and a separate, explicit opt-in from the player.
const session = startPlayer(invitation, {
  optIn: consentChecked,
  build: deployedGameHash,
  profile: startingActivity,
  firstVisit: firstVisitAnswer,
});

// Use elapsed milliseconds from the beginning of the initial session.
session.offer(42000); // A genuine, optional retry appeared.
session.retry(45000); // The player chose it and the new run actually started.
// If the player deliberately left instead, call session.stop(45000).

const firstFile = session.snapshot({ coveredThroughMs: 50000 });
// Show this object and let the player choose whether to export it.
```

Only call `startPlayer` after consent. Let the game work without it. Use `session.stop(ms)` before any offer for a player who finishes the session early. If the choice is unknown, do not turn closing a window, disconnection or inactivity into a negative label. `session.discard()` clears the in-memory event list and prevents another snapshot. Nothing is stored or transmitted by this helper. The [playable example](../examples/player/play.mjs) shows how to observe starts and endings without storing individual inputs.

To link both sources, the volunteer may copy the pairing record shown before play in the form. Pass the parsed object as `link` instead of `profile` and `firstVisit`. The game still needs separate consent. Never use names, account IDs, emails, hardware identifiers or IP addresses as player codes. Without explicit linkage, keep both sources independent.

### A later visit from game telemetry

A client in memory cannot observe the following week after it closes. Integrate with your own consented, access-controlled records. Use the original random token, build, starting answers, ordered event times relative to the first visit and actual observation coverage. `gameEntry` accepts only the small fields shown below. The following times are illustrative.

```js
import { gameEntry } from 'the-gauntlet/players';

const weekFile = gameEntry(invitation, {
  optIn: renewedConsent,
  token: firstFile.token,
  profile: firstFile.profile,
  firstVisit: firstFile.firstVisit,
  events: [
    { type: 'start', ms: 0 },
    { type: 'choice', ms: 42000 },
    { type: 'retry', ms: 45000 },
    { type: 'visit', ms: 172800000, voluntary: true },
  ],
  coveredThroughMs: 604800000,
  followupAvailable: true,
});
```

The raw events stay with the game. Only a derived response is imported. `choice` means a real unforced opportunity. `retry` means the next attempt actually began. `leave` means an explicit choice to end play. A later `visit` requires a Boolean `voluntary` flag. Use `false` for an assigned follow-up or prompted play. Mark `followupAvailable` true only if the game remained available and the full window was observed. Elapsed wall time alone cannot establish coverage. A known voluntary return counts after the window closes. An incomplete observation remains pending. Without evidence of access and observation, an absence cannot count as a no.

## Import, inspect and withdraw

In **Validate agents** choose **Import answers**. Select response JSON files or a private saved collection. The tab holds the collection in memory. Reloading clears it. **Save private collection** preserves both sources and codes. Save that separately from aggregate reports. To withdraw a participant, use **Remove a player** with the full random code. Replace the old collection and remove any source files, copies and affected reports under your control.

The command line accepts individual files, directories containing only response JSON files, or collections. Use one source at a time.

```sh
npx gauntlet score --forecast forecast.json --responses answers --source game-events --out event-report
npx gauntlet score --forecast forecast.json --responses answers --source self-report --profile speedrunner --out speed-report
```

The commands assume the current directory contains the forecast and a separate `answers` folder. Repeat `--responses` for another path. The default source is `game-events`. Missing or ineligible data produce empty scores, never fabricated outcomes. The console and `report.json` list denominators. `profiles.csv` has one row per controller and starting activity. Personal codes are absent from these reports, though small groups and sensitive model names can still identify people or projects.

- One code contributes at most one record per source. Exact duplicates have no extra weight. Reimporting the original after a follow-up cannot undo the update. A conflicting choice, build or code rejects the entire incoming batch.
- Starting activity and first-visit status must agree for a linked code. The agreement check covers all linked pairs with resolved answers, including returning and unmatched players. The primary score has stricter eligibility. Two sources never become two independent people in one score.
- No form prevents the same individual from creating fresh codes. Organizers must manage one invitation per person and study. The application checks format and consistency. It cannot verify identity, consent or truthfulness.
- Older single-run and cohort forms remain under **Feedback**. They cannot be scored as responses to this new forecast. Opening a saved forecast checks its contents. Rebuilding from local study files additionally checks the underlying visits and paired inputs.

## How the estimates work

**Primary outcome.** Each volunteer names a starting activity. The study matches that activity to a simulated profile, without assigning a fixed identity or inferring skill. Someone who enjoys speed and also likes exploration can name both. Only the first activity chosen before play determines the prediction. Answers after play cannot move the participant into a more favorable group.

For each supported profile and controller we count fresh confirmed retries `Y`, deliberate stops `N` and unresolved visits `U`. No practice outcome or forced return enters the prediction. The estimated probability of retry is `(Y + 1) / (Y + N + 2)`. This adds one of each outcome so a small sample cannot predict certainty. Missing choices are reported separately. If they all resolved as stops or all resolved as retries, the range would be `(Y + 1) / (Y + N + U + 2)` through `(Y + U + 1) / (Y + N + U + 2)`. The range describes sensitivity to those choices. It does not quantify sampling uncertainty.

For example, with 8 retries, 1 stop and 1 open visit, the estimate is 9/11, about 82%. Resolving the last visit would move it to 75% or 83%. Against one observed stop the squared error is about 0.67. Against a retry it is about 0.03. One observation should never be treated as a reliable ranking.

The primary denominator requires a first-time player, a supported and sufficiently sampled starting activity and a confirmed first decision. The report assigns each exclusion to its first applicable reason, so counts add up. The activity filter limits the primary rows. Every forecast in a comparison uses the same eligible people.

| Output | How to interpret it |
| --- | --- |
| Mean squared error, or binary Brier score | Average of `(forecast − actual)²` with retry coded 1 and stop 0. Lower is better. Forecast accuracy also depends on how well groups are separated. Inspect the [calibration table separately](https://scikit-learn.org/stable/modules/calibration.html). |
| Pooled | Apply the same smoothing once to all qualifying bot counts for that controller. This reference is fixed before filtering volunteer activities. Compare it with the personalized row. |
| Fixed 50% | Every choice has an even prediction and a squared error of 0.25. A weak model can lose to this simple reference. |
| Difference vs Native | Mean of paired per-person loss differences. The descriptive standard error is the sample standard deviation of those differences divided by the square root of the pair count. It ignores clustering, volunteer selection and uncertainty in the bot sample. |
| Equal goals | Average the per-activity errors with each represented starting activity weighted equally. The primary score instead gives every eligible person equal weight. Neither automatically represents your market. |
| Reliability by range | Five equally spaced probability bins compare predicted and observed rates. Sparse bins are noisy. Similar averages can hide opposing subgroup errors. |

## Could missing choices change the result?

Consider two forecasts `p` and `q` for the same person. A difference of `(p − y)² − (q − y)²` favors the first forecast when negative. The **missing choices** check holds all known outcomes fixed. For each submitted, otherwise eligible first visit marked `unknown`, it considers three possible resolutions. The player could have had no real choice and stay excluded, retried, or stopped. A resolution always applies to both forecasts together.

For each number of newly resolved answers, add the smallest possible paired differences to the observed sum, then divide by the enlarged count. Repeat with the largest differences. Taking the extremes across all counts, including zero, gives the full range. Sorting the per-person minima and maxima once makes this practical. The report also gives the fewest missing answers that could tie or reverse the observed ordering. A current tie needs zero. Without any known choices there is no ranking.

The comparisons cover each activity-based forecast against Native, that controller’s pooled forecast and fixed 50%. The range leaves the bot estimates fixed. It cannot account for people who never submitted anything, explicitly unavailable decisions, errors in known answers or the representativeness of the sample. It is a sensitivity check, with no probability assigned to any resolution.

### Reproduce two misleading rankings

From the source folder, run `npm run verify:forecast`. The [script](../tools/validate-forecast.mjs) uses fictional numbers for four activities in order of speedrunning, planning, collecting and solving. A predicts `[9, 6, 3, 9] / 11` and B predicts `[4, 8, 5, 8] / 11`. Each row starts with 110 imaginary people per activity unless indicated. Lower error is better. Fixed 50% always scores 0.2500.

| Constructed outcomes | Known choices | Error A | Error B |
| --- | ---: | ---: | ---: |
| B matches the retry rates | 440 | 0.2893 | 0.2190 |
| Each rate is reversed | 440 | 0.3388 | 0.3430 |
| Every activity retries half the time | 440 | 0.3140 | 0.2810 |
| Same people, half their answers selectively hidden | 220 | 0.2893 | 0.2190 |
| 90, 80, 50 and 80 retries per 110 | 440 | 0.2169 | 0.2500 |
| Same rates, activities weighted 1 to 5 to 5 to 5 | 1,760 | 0.2340 | 0.2237 |

**Missing answers can create apparent accuracy.** In row four, only 55 choices per activity are retained, selected by both activity and outcome to agree with B. B now appears to beat fixed 50% by 0.0310. The possible difference ranges from −0.0847 to +0.0841. Just 25 of the 220 unknown choices could erase that advantage.

**Changing the mix can change the winner.** The final two rows have identical retry rates within each activity. A wins the balanced sample. B wins when the first activity is rarer. Their equal-activity errors stay at 0.2169 and 0.2500. Choose the target audience and weighting in advance, show per-activity counts and disclose thin coverage.

These are arithmetic tests. No games, models or volunteers supplied the observations.

## Does a player come back?

Separate exploratory checks ask whether categories based on simulated retry forecast **voluntary later return** and, for self-reports, **high enjoyment**. High enjoyment means a chosen rating of 6 or 7 on the optional seven-point scale. The full distribution and frustration ratings remain available. The cut point is a design assumption. There is no general human fun score.

- Use all matched first visits for the selected source across activities, regardless of the activity filter or an immediate retry answer. A known later choice or enjoyment rating is required for its own analysis. Pending, unavailable and skipped answers stay outside the corresponding denominator.
- A random v4 code stays in training when its first byte is 0–169 and in evaluation when it is 170–255. The same person keeps the same assignment across linked sources and follow-ups. There must be at least 20 training and 10 held-out answers for that outcome. This is a reporting floor, with no claim of statistical power. As in [standard held-out evaluation](https://scikit-learn.org/stable/common_pitfalls.html#data-leakage), fitting uses only training outcomes.
- The training average is `(yes + 1) / (n + 2)`. The starting-goal model groups by the original activity. Each controller groups activities by its frozen retry forecast, split at one-third and two-thirds, with exact boundaries in the higher group. Each group estimate is `(group yes + 4 × training average) / (group n + 4)`. An unseen group falls back to the training average.
- These coarse controller groups test whether pooling similar goals is useful. They cannot distinguish two people with the same starting goal. They may discard information. Compare their held-out squared error against starting goal alone on the same people. Return benchmarks marked **after play** instead group by actual retry, stated intent or reported enjoyment. They use the same training rule with a separate category for missing first-session answers.
- The return screen also shows the reasons offered by people who stopped, retried, came back or stayed away. Those answers suggest design questions. They cannot establish the cause of a choice.

Do not optimize the cut points, cards or controller on a holdout and reuse it as a fresh test. Repeated inspection, recruiting more people based on an observed result and choosing favorable segments can all bias outcomes. Predeclare a collection window, inspect missingness and report inconclusive findings. Freeze a new study and recruit independent players for a new design.

## What the data cannot resolve

A volunteer sample may overrepresent enthusiasts. One starting answer is an imperfect indicator of an individual’s preferences. A player’s device, opportunity to retry, play history, access to the build and available time can change their decision. The tool does not reconstruct unobserved people who never saw an ending. If agents differ sharply in how often they even reach a choice, inspect that before comparing conditional retry rates.

Keep stored answers and downloaded reports private. The form is a template. Decide who can volunteer, what is disclosed, how long files will be retained and how to honor withdrawals before collecting any data. See [privacy and data handling](../SECURITY.md).
