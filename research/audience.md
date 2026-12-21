# Designing a playtest for a particular audience

[Research brief](README.md) · [Human evidence](study/README.md) · [Agent capabilities](frontier.md)

A game can be the favorite of one group and uninteresting to another. A population mean hides the proportions and sometimes the direction of that difference. The statistical issue here is **mixing groups with different preferences**. Regression to the mean is a separate phenomenon involving noisy repeated measurements. Neither guarantees that any individual will prefer the midpoint.

**Try this in the prototype.** [Compare two target audiences](../docs/guide.md#compare-two-target-audiences) uses a four-question intake, explicit ranges, overlapping membership and code-level choice forecasts. [Check profiles](profiles.md) tests the simulator's sensitivity to the corresponding preferences. The former needs voluntary human responses. The latter runs locally with simulated behavior alone.

## The test starts with a promise to a player

Write one sentence the team could prove wrong. For example, “Players who enjoy learning precise patterns will want another attempt after a readable defeat, even when their initial success rate is low.” Describe who would count as a participant **before** showing results. A franchise name can suggest interview questions. It is insufficient as a classifier. Research on [Soulslike games](https://link.springer.com/article/10.1007/s11042-024-19628-4) discusses challenge alongside other attractions. Our [survey reanalysis](study/README.md#e--can-a-title-or-one-trait-stand-in-for-an-audience) illustrates both a group difference and disagreement within it.

| Design decision | Example for a demanding action game | What to record |
| --- | --- | --- |
| Primary audience | Players who choose to practice precise timing | Explicit opt-in, preference strength and confidence |
| Contrasting audience | Players who enjoy solving difficult problems while taking time to plan | Same challenge appetite with a different preferred activity |
| Secondary need | Keep repeated practice possible in short sessions | Available minutes and interruption cost |
| Ability distribution | New to this control scheme, familiar, highly practiced | Separate calibration course, device, assists and prior exposure |
| Proposed change | Reduce the wait after failure | Two builds or one precisely documented setting |
| Primary outcome | Which version would they freely return to? | Paired choice, both equally appealing, neither, unsure, skip |
| Disconfirmation | Extra attempts increase while reported desire to replay falls | Preserve both measures and inspect contradictory cases |
| Guardrails | Readable cues, meaningful losses, no unwinnable entry state | Objective checks plus player reports where relevant |
| Scope | One encounter, controller family and session length | Record what the experiment leaves unknown |

The audiences can overlap. Recruitment might let a person qualify for both. Count a participant once per analysis, keep overlaps explicit, and use participant-level resampling. A person can also want a hard solo challenge one night and low-pressure cooperation the next. Store the context and allow profiles to change across sessions.

## Five independent layers

1. **Preference.** Desired execution pressure, planning depth, discovery, narrative, expression, completion, social play and recovery cost. Ask “Which would you choose today?” and allow no preference. Inspiration includes [trait-based play preferences](https://hcigames.com/player-traits/) and the [DEEP model](https://www.sciencedirect.com/science/article/pii/S1875952125000102). Our profiles are design hypotheses with hand-set behavior parameters. They have no psychometric validation.
2. **Capability.** Reaction delay, control precision, planning horizon, working knowledge, reading time and input device. Use separate probes. Someone can be highly skilled and prefer relaxation, or have weak execution and enjoy a steep learning curve. Keep access needs distinct from skill.
3. **Exposure.** First sight, repeated attempt, guided practice and learned route are different experiments. Reset history deliberately or carry forward a bounded record of observed facts. Mark privileged knowledge.
4. **Assignment.** The test lens specifies a job, such as finding dead ends or probing the opening. Apply the same assignment across audiences before comparing them. A specialist trying to break the rules is useful without representing a target customer.
5. **Controller and observer.** A person, deterministic script, search policy, trained agent and model critique have different provenance. A summary may describe a play session it never controlled. Preserve the identity of the actor and the reviewer separately.

The [challenge inventory literature](https://www.sciencedirect.com/science/article/pii/S1071581920300756) distinguishes action, analytic, emotional and insight-related demands. A single difficulty slider can move several of these at once. The [Platformer Experience Dataset](https://ped.institutedigitalgames.com/dataset-description/) provides a useful example of collecting more than a binary comparative response.

### Nine windows, one interpretable comparison

Use columns for **matched skill and exposure** and rows for **preferred activity**. Each column gets the same map, input limits, random disturbances and initial information. Repeat across seeds. On the next pass replay the same assignments with the proposed change. The nine windows are convenient displays. Neither screen count nor repeated seeds measure human sample size.

| Profile | First encounter | Practiced control | Highly precise |
| --- | --- | --- | --- |
| Precision practice | Can I discover what to time? | Is there a visible path to improvement? | Is skill rewarded beyond basic success? |
| Deliberate strategy | Can I form a plan? | Can I execute more than one plan? | Does one tactic dominate? |
| Discovery | Can I reach an optional route? | Do detours pay off? | Can optimal play still reveal surprises? |

Rotate specialist checks independently. Run a random or greedy baseline, a scripted success route, a search for impossible states, a constrained explorer, a careful resource manager and a retry learner when those match the game. Make each preference change measurable. On identical visible states, compare which path a bot chooses, the hazards it accepts and the opportunities it actually saw. If two personalities make indistinguishable choices, count one behavior until evidence separates them. If a game contains no dialogue, a story-related result is **unobserved**.

## What to measure and where it can fail

| Question | Operational measures | Competing interpretation or check |
| --- | --- | --- |
| Did the build work? | Startup, exceptions, progress invariants, resource conservation, stuck paths, reproducible defects | Separate game failure, adapter failure, harness timeout and intentional waiting |
| Could the player act? | Visible cue to response, input acknowledgments, ignored legal actions, frame-time p50/p95/p99, longest hitch | A simulated clock conceals physical lag. Repeat unthrottled and under single-client load |
| Was it learnable? | First independent success, own best improvement, recovery after loss, transfer to a new pattern | Repeating the same deterministic seed can teach memorization |
| Was it hard in the intended way? | Failure location, decision margin, risk accepted, policy skill gradient, outcomes by capability | Opponent strength, random spikes and prior knowledge can all shift success |
| Was retry worthwhile? | Time to next meaningful choice, new strategies after losses, cost of restoring progress | Repetition may be mandatory. Ask about desire to retry separately |
| Was there agency? | Feasible alternatives, choice shares conditional on opportunities, outcome sensitivity to action, strategy concentration | Menu size can grow while all options lead to the same result |
| Was discovery supported? | Distinct reachable regions, hidden content encountered, novel routes, voluntary detours per visible offer | Wandering and confusion can look identical |
| Did the opening communicate? | Time to first meaningful input, independent objective completion, hint dependency, reversals after cues | Agents with an objective in their prompt cannot test whether people infer it |
| Was a social setting healthy? | Role distribution, waiting time, communication opportunities, score disparity | Cooperation, trust and belonging need reports from real participants |
| Did the player enjoy it? | Separate self-reports, comparative preference, willingness to continue when stopping is free, reasons with timestamps | Engagement, arousal, length and success each measure something else |

Always publish the denominator. “Two exceptions in 500 starts” and “two crashes among the ten starts reaching the final room” describe different risks. Keep unfinished attempts in the table. For time-to-success, report completion at a fixed horizon and the distribution among finishers. Under plausible noninformative censoring, [Kaplan–Meier curves](https://www.itl.nist.gov/div898/handbook/apr/section2/apr215.htm) can include right-censored attempts. Voluntary quitting may be informative. Report it as its own competing outcome.

## A proposed test of localized enjoyment

**Research proposal.** Test whether a small set of diagnostic choices predicts *which change* someone will enjoy. The novelty to investigate is the comparison against shared and mismatched profiles under matched opportunities. Every part of the proposal can fail. No claim of a research breakthrough is implied.

### Phase 1 · Create independent contrasts

In a single encounter vary (a) the execution window, (b) advance warning and (c) time lost to retry independently. A full 2 × 2 × 2 design yields eight conditions. Check with invariant tests that one setting hasn't silently changed another. Include a sham change with identical behavior. Use separate random streams for environment, policy mistakes and cosmetic effects so branch-dependent random draws do not move the next obstacle. Mirror starting positions and sides in competitive games.

Define the primary test before seeing any human choice. For example, a shorter retry is expected to win among practice-oriented players when the warning is clear. An equally difficult but deliberative audience may care more about advance information. The **interaction** is the difference between those changes in preference by audience. Show both group estimates and their uncertainty. Two separately significant within-group effects are unnecessary and insufficient to establish an interaction.

### Phase 2 · Test the simulated players

- Run the same observations through each policy. Change one profile dimension at a time, then permute profile labels. Report action overlap and opportunity-conditioned divergence. Give each test the same compute and input limits.
- Identify **informative encounters**. Favor contrasts where profiles predict different choices, replay is reliable, and the choices concern the same goal. Reserve some randomly sampled contrasts to estimate how much the selection process exaggerates success.
- Select the next test by expected reduction of uncertainty per minute, while reserving coverage for less common groups and rare high-severity failures. Freeze a separate, untouched final evaluation set. Do not use the discovery queue as the final test.
- Run a blinded critic on exactly the same event packets in both orders, then on independently collected runs. Track order flips, unsupported evidence IDs and coverage. The critic sees the question and the inputs it needs, never the designer's desired result.

### Phase 3 · Use limited human time well

Start with one person's repeated, randomized choices if that is all that is available. Label the inference **for this person**. Repeated self-tests cannot represent a community. With additional volunteers, create nonidentifying participant codes, explain what is collected and allow withdrawal. Collect only task-related responses. Record measured skill separately from declared preference. Avoid collecting names, video, audio, faces, chat or demographics by default.

Counterbalance two variants and alternate equivalent unseen seeds. Mask build labels. Provide the same instructions. Collect a preference before discussing the design or showing bot judgments. Permit a tie, neither, unsure or a skipped answer. Follow with a time-local question such as “At what moment did you decide?” and one on the reason, such as wanting more control, clearer information or another attempt. These are custom prompts. They have no validated scale interpretation.

Use published instruments only according to their instructions. The [Player Experience Inventory](https://playerexperienceinventory.org/instrument) separates functional and psychosocial dimensions. Check [miniPXI reliability](https://arxiv.org/abs/2407.19516) for the use intended. [PENS](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/) has conditions including commercial permission. [AGAIN](https://again.institutedigitalgames.com/) offers arousal annotations, which cannot distinguish excitement from distress by themselves. Do not embed restricted items in a public project without rights.

### Phase 4 · Evaluate an actual preference model

A first candidate is a regularized paired-choice model. For decisive choices predict the log odds that a player prefers B over A from these terms.

- Difference in evidence between B and A, including opportunity-normalized route variety, improvement, timing margin and retry cost.
- Interactions of those differences with declared play preferences and measured skill. Include order, exposure and device controls. Use [partial pooling](https://mc-stan.org/learn-stan/case-studies/pool-binary-trials.html) to shrink sparse audience and person effects toward broader estimates. Mark unsupported profiles as unknown.
- Separate predictions for giving a decisive answer, finding both appealing, rejecting both, and declining to answer. A conditional B win rate with half the players rejecting both can still indicate a poor design. For continuous feedback, model participants' rating scales separately from their response to changes.

Start with the baselines shown below. Estimate uncertainty by resampling independent participants and content groups, or use an explicitly justified hierarchical model. For a new person, estimate any personal terms from prior probes alone. For a new design, estimate content effects without future outcomes.

| Challenger | What it can rule out |
| --- | --- |
| Chance and always pick the common winner | An imbalanced sample producing easy apparent wins |
| Overall game mean and player scale only | Apparent personalization from generous use of the scale |
| Success rate, elapsed time, stated trait only | A complicated system rediscovering one cheap feature |
| Same model with shuffled or opponent profiles | A prediction driven by the item regardless of person |
| Model without bot features | Whether running bots adds enough value for the cost |
| Human repeat or split-panel agreement | How much target instability limits prediction |

Use [grouped cross-validation](https://scikit-learn.org/stable/modules/cross_validation.html) and a locked later build. Report four settings separately, covering familiar or new people crossed with familiar or new content. Hold out paired participants, repeated maps, tutorials and near-duplicates together where appropriate. Tune only inside training folds. Track accuracy on strict preferences, Brier score, log loss, [calibration](https://scikit-learn.org/stable/modules/calibration.html), per-group reversals and error among the weakest supported groups. Show both prevalence-weighted and equal-group results with an explicit target mix. For abstention show [risk against retained coverage](https://arxiv.org/abs/2407.01032).

**A prospective success rule.** Before recruitment select one audience interaction, a minimum practically useful improvement, coverage target, stopping rule and maximum study cost. Simulate precision under expected disagreement and participant clustering. Compare the locked model to the best baseline selected on development data. Require improvement on held-out choices at the target coverage and no prespecified material harm to a supported subgroup. Test transfer on the next build. If the evidence is too sparse or the negative control does equally well, keep the forecast experimental.

For scale, even eight of ten independent decisive votes for B has an approximate 95% Wilson interval of **49% to 94%**. Ten votes from the same person don't buy that population precision. Designing a small number of revealing comparisons is often more useful than asking the same question repeatedly.

### What we should be willing to conclude

| Evidence available | Defensible output |
| --- | --- |
| Only bot play | Observed mechanics, conditional behavior, suspected friction and reproducible defects |
| Bot play and developer self-tests | Above plus a personal preference record and testable explanations |
| Small audience panel | Per-profile observations, order effects, uncertainty and disagreements |
| Held-out, calibrated evaluation | Bounded forecasts for supported profiles, game family and version range |
| Distribution shift, new control scheme or new audience | Renew exploration, collect targeted comparisons and revalidate |

The most valuable negative finding may be that a particular enjoyment dimension remains unpredictable. That tells a small team exactly where to preserve human judgment.
