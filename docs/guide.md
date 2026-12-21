# A first playtest

[Home](../README.md) · [Connect a game](adapter.md) · [Bot handoff](reviewers.md) · [Study design](../research/audience.md)

## Start with an audience

Open **New test**. Name the people whose experience should guide this decision. A useful question is, “For players who enjoy practicing a difficult maneuver, does shortening the retry delay make the route worth trying again?” Identify a contrasting group that may react differently. Avoid using familiarity with a franchise as an eligibility test.

The default is three groups of three on Sky Relay. A column shares a course seed and simulated ability across audiences. The presentation can differ without changing game physics. Select matching landscapes under **Route and presentation** for identical backgrounds. Mixed skill repeats newcomer, practiced, expert. The starting seed is 127, and the next two columns add 3,959 and 7,918. Each additional seed block adds 100,003. A template is a hypothesis you can edit.

| Setting | Behavior represented | What it leaves open |
| --- | --- | --- |
| Precision challenge | Higher cost for gate error, reduced willingness to detour | How much pressure a person enjoys |
| Planning depth | Longer planning lookahead within skill limits and more caution around exit risk | General intelligence or strategic expertise |
| Discovery | Incentive to seek optional crystals | Curiosity about story or hidden worlds |
| Retry tolerance | Willingness to seek a reward again after an error | Whether a person would quit |
| Story and social play | Recorded design preferences only | All narrative and social experience |

Newcomer, practiced and expert settings change input intervals, observation noise, motor slip probability and planning limits. They are artificial settings. These pilots have no physical input device and no demographic identity. A pilot labeled experienced can prefer a relaxing game.

**Assignment** specifies what to test. Audience behavior allows the policy to weigh its normal goals. Timing margins targets gates. Optional routes favors detours. First encounter forces newcomer control settings, without simulating understanding of a tutorial. Boundary, reversal and recovery probes deliberately stress game states. The recovery specialist steers into danger on the first approach to every third gate starting with the first. Do not interpret specialist results as predictions of normal customer play.

### Choose the kind of pilot

| Controller | Action selection |
| --- | --- |
| Trajectory search | Tries three legal first inputs and simulates bounded futures using a simpler steering rule |
| Neural · original | Imitates search on the original course from a bounded observation vector |
| Neural · mixed training | Learns on four variants, including corrections on states visited by the first network |
| Neural · varied profiles | Learns how to choose the objective and steer from repeated observations with different preferences |
| Neural · explicit goals | Applies the same goal rule as search, then uses a network to choose the control |
| Reactive steering | Steers toward the current target without evaluating future paths |
| Gate chaser | Follows the sensed opening, ignoring preferences |
| Random controls | Draws deterministic pseudorandom actions |
| No input | Always coasts |

All four networks support Audience behavior and First encounter. The first two trained on the three default audiences. The newer pair trained on varied preferences as well. Treat custom settings cautiously. Synthetic abilities, the numeric preference scales and their effects on policies have not been validated against people.

Use **Individual pilot roles and Grok Bot setup** to give each screen a distinct name, local controller and assignment. **Try a specialist team** fills in an editable roster. Assigning different jobs changes the question. The comparison will keep those roles fixed within each A/B pair and suppress the cross-audience interaction. Use balanced groups and one shared assignment for a cleaner comparison.

## Watch, inspect and replay

1. Choose **Start test**. Sky Relay advances at 30 simulated ticks per second, independent of playback speed. Each gate is worth 100 points, each optional crystal 35. A normal retry costs 36 ticks. A missed crystal can be collected on a later approach, at most once per gate.
2. Open any screen. The latest decision shows a chosen action, estimated target and a short policy explanation. **Inspect input** shows projected costs where available, the intended input and the applied command. A slip can change the command. A neural score is a distribution over learned controls.
3. Choose **Full log** to filter by pilot, event type or text. The compact activity feed shows a moving selection. The full log starts with the newest 100 matches, with more available. **At event** and **2s before** reconstruct an earlier state from the recorded inputs. Use **Return to run** to resume the original session. Leaving Monitor pauses Sky Relay. A separate connected browser run continues until it ends or you stop it.
4. For a collision, **Try alternatives** checks the last decision, then the last two and so on through seven. Its two views show the last pre-contact states, with signed clearances calculated at contact. Use the slider, slow playback and **Save trace**. A trace references the run, so retain its replay JSON too. See [assumptions and verification](../research/prototype.md#could-a-different-input-have-saved-this-flight).
5. **Results** shows the outcomes for each audience, a gate map, per-pilot values, rule checks and supporting event IDs. Click a gate or a pilot to inspect it. The seeded fault variants demonstrate score, geometry and recovery checks. An ordinary crash is a game event. A finding represents a contradiction with one of the implemented rules.

Space toggles playback when focus is outside an input or button. Left and right seek by one second. L opens the log. Escape closes the dialog or exits a focused pilot. Keyboard commands apply to the simulation monitor.

### Read the numbers

- **Gate success** counts clears divided by all contacts, including repeated attempts. **Completion** counts pilots who cleared the full course. The denominator includes pilots whose simulations timed out.
- **Crystals** count distinct rewards taken. **Offers** count distinct reward positions crossed. A first-approach pickup occurs before a collision on that gate. A retry can add a pickup without adding another offer.
- **Closest** is the minimum margin on successful clears. The crash log includes negative margins. A recovered gate is a distinct gate cleared after at least one crash. Lost time counts elapsed ticks with controls locked.
- First clear and finish times are conditional on reaching those events. Counts expose who failed to reach them. Means across unlike pilots describe the current team. Do not read them as an estimate of a human population.
- Rule findings are deduplicated per pilot and rule. Discovery depends on reaching the trigger. A successful run cannot rule out other bugs.

**History** contains completed runs and manually saved snapshots. A saved file includes observations, decisions, event IDs, state and settings. On import the app replays the controls and checks regenerated policy evidence as a separate integrity test. This release expects the current simulator and exact event format. Keep the source revision with important recordings. Integrity checks can detect inconsistency but cannot prove authorship. Reopening or seeking preserves the full recording for exports. Download JSON for replay, CSV for analysis or Markdown for a short report.

### Check whether a profile matters

Choose **New test → Load challenge example** to load six pilots with the same high precision preference, three skills and two planning styles. Start the run and choose **Results → Check profiles**. One policy considers two preference vectors at every recorded decision. A profile from outside the run uses its template values. The check includes every path, even those of the other profiles. The intended control precedes simulated input error. Route counts include only the first opportunity on each approach, including a retry if the reward is available. Each result links to its first differing event.

Expand **Change one preference at a time** to isolate individual effects. Single changes can interact, so the counts may not add up to the full contrast. **Save check** includes counts, settings and event IDs. Keep the recording as well. The [paired study](../research/profiles.md) describes what these measurements can show.

## Compare versions

Use **Compare** to change one course property at a time. Choose A and B and 4 to 256 seed blocks. Set both versions equal for a sham test. Every estimated change should then be zero. The computation runs in a browser worker. Leaving this page cancels work in progress. Export completed results before closing the page.

The plot shows B minus A within each audience. It uses 1,000 paired bootstrap resamples of whole seed blocks, preserving each panel. The interval summarizes resampling uncertainty in the mean effect conditional on these settings. It says nothing about the number of people represented. The skill table keeps the exposure denominator visible. An interaction subtracts the contrast group's change from the primary group's change. A screen is a path, a block is a resampling unit and neither is a person.

**Find a case for a player** replays a short task on separate courses with one declared skill level, one profile, a planner and a pair of learned pilots. Choose between the original and mixed pair or the newer varied and explicit-goal pair before searching. The search reserves one unranked comparison and tests 24 other courses for conflicting predictions. These are matched A/B changes in behavior. The task always uses six gates, 25 seconds and audience behavior, even if the original comparison used different settings. No planted faults enter this feature.

![Two cases available for a voluntary comparison](media/cases.png)

## Ask a person only what they can tell you

Choose **Player study** or transfer one of the cases from Compare. This is a local, in-person study tool for Sky Relay. It does not run a remote survey.

1. Fix the intended audience, a version pair and, optionally, a forecast. Hand over the controls after clicking **Hand to player**. During play the version labels and prediction are hidden. Distinct mechanics can reveal which version is which.
2. The participant chooses a play style and familiarity, may adjust the six preferences and can decline collection. The order starts randomly and balances within version pair, play style, skill and selection method. Playing the same route twice can teach it. The order is recorded.
3. The participant uses W/S, up/down or touch controls. The two flights each last at most 25 seconds of simulated time or six gates. After each, enjoyment and challenge are optional. At the end, choose the first or second flight, both equally appealing, neither, unsure or skip. The saved A/B assignment accounts for the actual order.
4. Only **Save response** stores this answer. **Leave** discards it before saving. A returning person can reuse their previous random code in the same tab. A code is a linkage aid, with no identity verification. A code and time identify a response for removal. Keep exports private.
5. Compare responses only within the same play preferences, ability, version pair and selection conditions. **Check pilots** replays matching simulated pilots and compares their predicted change in behavior with the observed change. Absolute errors are averaged within code and then across codes. **Check repeats and uncertainty** exposes repeated patterns, first decisive answers and the assumptions behind the displayed [Wilson interval](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm).

These are short original questions, without psychometric validation. The response table shows directions of paired enjoyment differences separately from replay choices, challenge fit and forecast accuracy. Forecasts count only for the designated play style, any targeted skill and decisive choices. They refer to the named style, so sliders may differ from the starting template. Treat the first volunteer's results as evidence for that person. Repeated flights cannot establish how a community will react. The [audience research](../research/audience.md) describes how to test transfer to new people and new content.

### Compare two target audiences

On **Player study** with manual setup, enable **Compare two target audiences**. A transferred disagreement case has its own selection rule, so choose **Use manual setup** first if necessary. Set the two versions, course and inclusive ranges before handing over the controls. The same settings remain selected for the next volunteer in the tab. A saved comparison offers **Use these ranges and course**.

![Two high-precision audiences with different planning preferences](media/target.png)

The example selects people high in interest in practicing precise timing, then compares low interest in planning with high interest in planning. The alternative examples contrast interest in optional rewards or willingness to retry. Edit the four ranges independently. These are proposed recruitment criteria. A cutoff is a design choice, without a claim about natural boundaries between people.

The participant chooses familiarity and answers four activity questions before playing. There are no preselected answers, group names or cutoffs on that screen. None, a little, moderate, high and very high encode 0, 25, 50, 75 and 100. Declining the intake means leaving the study. Ratings after play and the final preference remain optional. The four answers stay in `traits.custom`. The two unused social and narrative dimensions never enter the questionnaire. When checking pilot behavior the engine pads them with inert values.

The report separates each version pair, course seed, familiarity and set of ranges. Count the first saved response per code in each such comparison, even if it is a skip. Later responses remain in the detailed tables. Report overlapping membership and people outside the groups separately. Neither contributes to the primary comparison. A participant can start a new code, so code-level independence is an assumption. Check the two play orders and how many people chose neither before interpreting the result.

The main estimate is the difference in the share wanting to play B again, primary only minus contrast only, among decisive A/B choices. The approximate 95% range uses the [Newcombe difference of independent proportions](https://www.statsmodels.org/stable/generated/statsmodels.stats.proportion.confint_proportions_2indep.html) with [Wilson limits](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm). A blank comparison indicates a missing denominator. The enjoyment counts separately compare ratings when a person rated both versions.

**Did the profile improve predictions?** reconstructs forecasts in save order. It uses an elementary [progressive evaluation](https://riverml.xyz/latest/api/evaluate/progressive-val-score/). Each earlier decisive B choice adds one to the numerator. With one prior count per option the estimate is `(B + 1) / (A + B + 2)`. The table shows the next estimate when a group has evidence. This is conditional on a decisive answer. It does not estimate the probability a person will enjoy the game.

To score a choice, both exclusive groups must have at least one earlier decisive code. Responses saved at the same timestamp cannot inform one another. The [Brier score](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.brier_score_loss.html) averages the squared difference between the predicted probability and the actual B indicator. Compare the group, its counterpart, the two pooled groups and a 50% prediction on the same scored answers. A lower score is better. Examine coverage and both groups. One or two people cannot validate a population model. Erasing a response recomputes the sequence. A new person, route or version calls for independent validation.

### Test a pilot prediction

Choose **Player study → Load six-flight example**. The example replaces the current setup with a synthetic demonstration. It sets both groups high on precision, separates planning interest, uses seed 127 and compares Original course against Faster flight. The proposed preference rule for each group favors more crystals. The simulation pauses at the first difference between the two example pilots. At 0.40 seconds on A the low-planning newcomer dives toward a crystal while the high-planning newcomer climbs toward the opening. Press **Play**, step one tick, drag the timeline or jump to a version's first different active input. Identical inputs across the two profiles leave no jump for that version.

![Two examples and a fixed midpoint pilot, on each version](media/forecasts.png)

To design your own, enable **Compare two target audiences → Test a pilot prediction before play**. Choose a controller, a measure and a direction for each group. For instance, is a short wait after crashing more important to people who want to try again, or to those reluctant to repeat a task? Make an explicit prediction. The rule maps an outcome to a choice. The software cannot tell you whether the rule is true until you compare it against player evidence.

**Preview audiences** selects one eligible grid point nearest the center of each set of ranges by squared distance. Ties go to the first in increasing numerical order, from precision through retry tolerance. Fully overlapping ranges can leave no exclusive example. The midpoint pilot fixes all interests at 50 while retaining the same familiarity, planner, course and choice rule. It is a control for removing the interest information. It represents no measured population. In the example the high-planning newcomer earns 0 → 1 crystals, giving B. The midpoint earns 5 → 4, giving A. The low-planning newcomer earns 5 → 5 and abstains.

**Save plan** exports the two versions, course seed, ranges and optional pilot rule. **Load plan** checks a small JSON file and replaces this setup. The preview and anonymous examples do not create participant responses. Record the software revision alongside important plans.

### Look for disagreement inside one audience

After a two-group preview with a pilot rule, choose **Check all profiles**. The instrument classifies all 625 combinations of four interests rated at five levels. It simulates the exclusive members of each audience on both versions at each of three familiarity levels. Excluded and overlapping counts stay visible. The bars count A, ties and B. No survey weights are assumed.

![Counts by skill and changes between adjacent settings](media/grid.png)

- Select **See split** or **Inspect** to check one skill. Each step changes one interest by 25 while keeping membership and the other values fixed. An opposite pick moves directly from A to B or back. Moving between a pick and a tie counts separately.
- **Closest opposite picks** minimizes the sum of steps across interests. The first such pair in A then B grid order wins a tie. If possible, select an individual interest to see an adjacent reversal. **Watch this pair** replays the two settings from the same audience and a fixed midpoint. **Watch six flights** returns to one example from each group.
- **Can identical audience summaries favor opposite versions?** constructs pairs of groups that agree on the counts for single interests, pairs or triples. The [method](../research/joint.md) requires every corner in a comparison to be eligible. Each setting votes once. Compare the two vote totals, including ties, and read the members of the first reversal. A missing example means this particular search found none.
- **Test these groups on 24 more courses** holds those members fixed. The seeds add 100,003 each time, wrapping at 2³¹. The result distinguishes the same reversal, sides switched, agreement and at least one tied group. Course seeds can overlap with previous work. Keep this separate from an independent evaluation. Save the original settings and every outcome for inspection. **Save sensitivity data** saves the full grid. Waiting times in the underlying JSON are ticks, with 30 ticks per second.

### Compare predictions with real responses

When you choose **Hand to player**, the setup and simulations leave the screen. The participant sees that local predictions may be stored. After consent, before the first flight, a pilot simulates A and B from the actual four answers and familiarity. The midpoint pilot runs with the same skill. Overlap and out-of-range cases contribute no pilot prediction. A tied simulated measure gives no pick. The server recomputes the pilot results when saving and rejects inconsistent data. That check cannot certify when a design assumption was made or who played.

In **Check predictions across courses**, read the first panel for each design with a pilot rule.

1. **Direction correct** compares whether the measured quantity rose, fell or stayed level. It includes undecided answers and unchanged outcomes.
2. **Matched pick** and **Midpoint pick** use only decisive replay choices with a prediction from that pilot. Compare them on the shared cases and the disagreements shown below the table. One can appear more accurate by frequently abstaining.
3. **Actual result fits choice** applies the rule to the participant's own measured result. This is an after-play diagnostic. If the behavior prediction succeeds while this fails, reconsider the rule linking that behavior to preference.

For cross-course checks, hold ranges, pilot rule, ordered versions and familiarity fixed. In each design a code contributes its earliest saved response across all seeds, including a skip. A course's B probabilities use only the earlier decisive votes from other courses available **before its first saved response**. That first record may be outside the groups or a linked repeat. No response with the same timestamp can contribute. The probabilities stay fixed for that course. Scores begin when both groups have earlier evidence.

Compare each group's Brier error with the pooled, swapped and 50% forecasts. Positive gain means pooling did worse. **Gain by course** gives each scored course the same weight, useful when one course dominates the response count. **Which answers could each forecast use?** lists the earlier counts, the predictions and the eventual votes. **Use ranges on a fresh course** draws a seed outside the local responses while retaining the rule and versions. Verify the familiarity reported by each participant. The study never preselects an answer.

Erasing an answer changes reconstructed results. Prior exposure, linked or unlinked repeats, order and picking especially interesting courses can all affect them. An aggregate export includes small counts by seed. See [data handling](../SECURITY.md) before exporting any volunteered data.

## Headless runs

From the repository root, use any of the following.

```sh
node tools/run.mjs --help
node tools/run.mjs --seed 127 --collision E1007
node tools/run.mjs --profiles explore,mastery --count 6 --controller adapted --compare rush --blocks 64
node tools/run.mjs --job retry --build stall --fail-on-finding
node tools/run.mjs --config path/to/settings.json --out path/to/local-results
node tools/run.mjs --replay path/to/run.json
```

Each command writes to a fresh folder under `artifacts/runs` or the chosen output directory. It prints the directory and counts as JSON. The output includes a validated recording, its reusable settings, pilot and event tables, profile comparisons in `profiles.json` and a report. A paired comparison adds two outputs, and a collision adds a branch trace. The single recording and the comparison share a reference setting. Do not add their counts as independent evidence. Use `--fail-on-finding` for exit code 2 when a rule fails on either side, including the deliberately failing example above. Invalid input returns 1. Replay uses the supplied file and does not accept new controller settings.

The [configuration defaults and validation](../web/engine/session.mjs) define supported settings. Omitted settings receive defaults. A hand-authored settings file can be as small as the following.

```json
{
  "question": "Will practiced explorers reach more crystals with shorter recovery?",
  "audience": "People who seek optional routes and have played a flight game before.",
  "profiles": ["explore", "mastery"],
  "skill": "1",
  "count": 6,
  "controller": "search",
  "seed": 127,
  "build": "standard"
}
```

For original human data read the [data handling notes](../SECURITY.md). For other games follow the [adapter guide](adapter.md).
