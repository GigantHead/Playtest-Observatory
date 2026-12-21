# What an imitation test missed

[Research brief](README.md) · [Audience design](audience.md) · [Studies with published data](study/README.md) · [Run the app](../README.md)

**An agent can imitate controls, match the original completion rate, and still disagree about which change improves performance.** We found this in Sky Relay, the small original game in this repository. We then reproduced the disagreement on fresh courses, tested an alternative explanation and trained a second controller. The reference is a simulated planner. These experiments measure agreement with that planner. They do not establish human likeness or predict enjoyment.

**Follow-up.** When we asked whether a learner could reproduce two different choices at the same position, we found a weakness on new profile combinations. [The follow-up study](profiles.md) compares two more networks trained specifically to address it.

## The example that changed the dashboard

A pilot guides a small craft through moving gates. Each clear earns 100 points and each optional crystal earns 35. A collision restarts that gate with a delay. Each crystal can be claimed only once. A designer wants to know whether increasing speed by 35% helps an explorer collect more.

In our [initial benchmark](study/benchmark.json), the first neural controller matched **84.93%** of the planner's intended inputs on 178,410 held-out decision states on the original course. The completion rates were within 0.35 percentage points. When sped up, explorers using the planner collected **0.323 more** crystals per flight (95% seed-block interval +0.052 to +0.604). Explorers using the neural pilot collected **0.703 fewer** (−0.990 to −0.448).

We selected this discrepancy *after* looking at the first test. We then fixed a [directional replication and follow-up plan](study/disagreement-plan.md). These are in-project work logs with no independent preregistration. The [replication](study/transfer.json) used 256 new seed blocks, 768 courses and 3,072 flights across two controllers and two speeds. The three skill levels contributed equally.

| Change with faster scrolling | Planner | First neural pilot |
| --- | ---: | ---: |
| Crystals within 75 s | **+0.155** (+0.030 to +0.268) | **−1.204** (−1.346 to −1.060) |
| Distinct crystals encountered within 75 s | +0.434 | +0.680 |
| Share taken on first approach | −1.733 pp | −9.873 pp |
| Crystals within 18 gate attempts | **−1.484** (−1.615 to −1.361) | **−2.095** (−2.247 to −1.944) |

A gate attempt ends in either a pass or a collision. A retry consumes an attempt. The attempt-limited comparison is a second stopping rule on the same simulated paths. A fixed number of attempts still allows different numbers of distinct offers. We count an offer the first time a pilot crosses the crystal's horizontal position, even if the pilot misses. The first-approach rate averages the fraction captured immediately on each flight. Percentage-point changes are labeled pp.

Under the time limit, the paired difference in changes, learner minus planner, was −1.359 crystals (−1.533 to −1.190). Under the attempt limit it was −0.611 (−0.774 to −0.443). The reversal replicated under its original definition. It disappeared when the time budget was replaced with an attempt budget. Both pilots saw more opportunities in the same time and took a smaller share on the first pass. We have good reason to examine exposure and targeting separately. This does not isolate one causal mechanism.

### Who accounts for the apparent gain?

| Explorer skill | Planner, 75 s | Neural, 75 s | Planner, 18 attempts | Neural, 18 attempts |
| --- | ---: | ---: | ---: | ---: |
| Newcomer | +1.191 | −0.633 | −1.129 | −2.125 |
| Practiced | −0.480 | −2.191 | −1.945 | −2.812 |
| Expert | −0.246 | −0.789 | −1.379 | −1.348 |

The planner's overall gain depends on the newcomer row. **An audience definition that says “explorers” and omits skill can change the recommendation.** In the original 64-block benchmark, reducing clearance by seven pixels per side also affected completion differently. Across profiles, completion changed by −19.27 pp for newcomers, −34.38 pp for practiced pilots and −0.52 pp for experts. Watch for floor and ceiling effects.

The dashboard now places first-approach rates and offers beside counts, gives each skill a row and supports a follow-up with a real person. Within a group, the Results page shows pooled crystal **counts** over pooled opportunities. Compare first computes each pilot's **rate** and averages pilots equally within a block. These are different estimands when opportunities differ.

## Can the imitation policy be improved?

The [original plan](study/prototype-plan.md) used only original-course examples. Keeping those weights frozen, we trained a second network on four variants including changed speed, narrower gates and shorter recovery. We labeled trajectories visited by both the planner and the original network with the action the planner would take on that state. This is a single round of corrective demonstrations, related to [dataset aggregation](https://proceedings.mlr.press/v15/ross11a.html). Varying simulated conditions is related to [domain randomization](https://arxiv.org/abs/1703.06907). The intervention simultaneously changed the number of rows, the distribution of visited states and the builds seen in training. It cannot say which ingredient helped.

On 128 more unseen blocks, we ran 13,824 full flights. The main score was the mean of nine absolute errors. For each profile and each change from the original version, compute the change in crystals per flight for each controller and subtract the planner's change, averaging trials *before* taking the absolute value. Each of the three profiles and three changes contributes equally. The test includes the same kinds of changes present in mixed training. It is a test on unseen courses, with no claim of transfer to unseen mechanics.

| Measure | Original training | Mixed training | Change in error, mixed minus original |
| --- | ---: | ---: | ---: |
| Crystal effect error | 0.184 | 0.084 | −0.100 (−0.171 to −0.062) |
| Completion effect error | 3.328 pp | 2.604 pp | −0.723 pp (−1.997 to +1.360) |
| Intended control agreement, original | 85.03% | 86.45% | |
| Intended control agreement, faster | 84.42% | 86.64% | |

The crystal-effect error fell by about 54%. Completion remained inconclusive. Faster scrolling still had a positive point estimate for the planner's explorers (+0.164) and a negative one for the mixed pilot (−0.180). The planner interval now included zero. The paired difference shrank to −0.344 (−0.560 to −0.130). The [full results](study/mixed-results.json) include all nine cells and both secondary outcomes. The same attention to a bad subgroup is needed even when average error improves.

**Model card.** Both networks have 27 inputs, two ReLU layers of widths 48 and 32, and separate distributions for three intended controls and a binary crystal-route choice. The latter describes a predicted goal. It is a second output from shared features and has no demonstrated causal role in the selected input. Features encode a noisy current view, its motion estimate, skill parameters and the first four preference settings. They exclude future events, the outcome, fault identity, slip randomness and personal data. The simulator applies any input slip after the choice. Training uses Adam with a fixed initialization seed, batch size 512, 30 epochs and checkpoint selection by held-out intended-action log loss. The [original](study/training.json) and [mixed](study/mixed-training.json) training logs give counts, validation curves and file hashes. Neither model was trained on a person, the relaxed or custom profiles, or the specialist roles. Network scores have no calibration as human probabilities.

| Split | First seed | Blocks | Observations |
| --- | ---: | ---: | ---: |
| Original train | 10,000 | 64 | 178,616 |
| Original validation | 30,000 | 8 | 22,312 |
| Initial benchmark | 70,000 | 64 | 13,824 full flights, plus shared-state tests |
| Replication | 93,000 | 256 | 3,072 explorer flights |
| Mixed train | 14,000 | 24 | 510,041 |
| Mixed validation | 34,000 | 6 | 127,697 |
| Final comparison | 86,000 | 128 | 13,824 full flights |
| Alternative controls | 52,000 | 32 | 1,152 full flights |

The block stride is 100,003. Within each block the columns use offsets of 0, 3,959 and 7,918. Every profile sees the same course and skill within a column. Entire course seeds are checked for overlap across these splits. We resample **blocks**, keeping the builds, policies, profile labels and skill assignments paired within each draw. Intervals use 1,000 percentile bootstrap draws. They measure scenario sampling variation conditional on a fixed simulation, with no estimate of retraining uncertainty, selection among many endpoints or human variability. Error change uses the unrounded values. Absolute errors near zero can produce biased percentile intervals. The comparison is exploratory.

## Do the preferences have observable effects?

We replayed the planner's original observations through the same decision function with a different preference vector. To check for a hidden dependence on labels, we also changed the label while holding the vector fixed. The latter produced identical intended controls. An offer here means that a crystal is still ahead on the current approach. These are decision points, with repeated observations of the same opportunities. They are diagnostic counts and carry no independent sample-size interpretation.

| Two assignments | States with an offer | Same steering | Same choice to seek |
| --- | ---: | ---: | ---: |
| Discovery and precision | 83,683 | 27.56% | 4.89% |
| Strategy and precision | 83,921 | 36.27% | 19.35% |
| Discovery and strategy | 82,086 | 73.77% | 87.02% |

Two labels can cover much of the same behavior. The most interesting test for the last two groups may be a costly detour. On faster courses the initial planner's strategy pilots lost 5.37 crystals while the explorer pilots gained 0.32. Both are simulated responses to explicit design choices in [the policy](../web/engine/pilots.mjs). This test can reveal ineffective settings or redundant roles. It cannot validate a personality theory.

## Find a concrete case to show a person

The [course search](../web/engine/probes.mjs) uses the six-gate, 25-second task in Player study. Fix the audience, skill and measure first. Reserve one unranked course before searching 24 more for disagreement across the three controllers. Opposite signs rank first, then larger spread, then earlier scenario index. A tie at zero does not count as an opposite sign. The search has no access to participant responses. The unranked comparison uses a fixed deterministic offset and is not a random sample from players.

![An example in which three pilots give different answers for one practiced explorer](../docs/media/cases.png)

Use the default seed 127, compare the original to Faster flight and select Curious explorers, Practiced and Crystals. On seed 19,855,440 the estimated changes are **+2, −1 and 0**. Two of the 24 candidate seeds have opposite signs. For this specific case the planner reaches four and six offers respectively, taking every one. The learned pilots each reach six offers both times. A useful question is whether a practiced explorer changes their route or simply reaches more of it. The selected cases deliberately exaggerate disagreement and must be tracked separately. A researcher may record a prediction before handing over controls. The choice to play again and optional per-flight enjoyment and challenge answers are independent of the performance measures.

## Finding a fault depends on reaching it

We deliberately inserted three failures and implemented three matching rule checks. We ran six controllers and a recovery specialist on eight nine-pilot panels per condition. The same eight seed blocks were drawn from the initial benchmark. Each configuration had a clean reference. The 224 recorded sessions were replayed from inputs and also rerun from scratch with matching events and outcomes.

| Condition | Flights | Exposed | Flagged | Never exposed |
| --- | ---: | ---: | ---: | ---: |
| Clean | 504 | — | 0 | — |
| Extra gate reward | 504 | 459 | 459 | 45 |
| Opening narrower than the craft | 504 | 459 | 459 | 45 |
| Extra wait after a crash | 504 | 372 | 372 | 132 |

The observation rule for the wait compares the duration after recovery against the declared value. A pilot that never crashes cannot trigger it. An indefinitely missing recovery would also need a timeout rule. A general planner exposed this defect on **37/72** flights and the deliberate recovery specialist on **72/72**. The test detected all 1,290 exposures, or **85.3% of the 1,512 planted-fault flights**. Zero alerts on the 504 clean flights give no guarantee about unknown failures. This is a controlled test of instrumentation and path coverage.

## Could a different input have saved this flight?

![A recorded collision and a one-command alternative, rendered by the same game](../docs/media/controls.png)

For a collision, the [alternative control search](../web/engine/rescue.mjs) restores the state using recorded inputs. It enumerates all three legal controls for the last decision, all nine sequences for the last two, and so on until the first success or seven decisions. Gate contact time and control cadence are independent of steering in Sky Relay. The witness prioritizes preserving the crystal count, fewer edits and then greater clearance, in that order. Prior inputs, gate phase and timing stay fixed. A failed search is limited to those windows. A viable sequence is an upper bound on what a pilot with perfect hindsight and execution could do. This is not a human reaction-time estimate.

The [additional check](study/rescue.json) used 32 further blocks, 288 flights per row, and the first collision per flight. In the blocked control it uses the first contact with gate three. A [separate enumeration](../tools/check-rescue.mjs) implemented the vertical equations independently for the same starting states and confirmed the number of successful sequences at each horizon across 1,048,179 tested sequences. The two implementations still share the initial state and gate description.

| Version | Eligible contacts | Found a clear | Also preserved pickup count | Median lead time among solutions |
| --- | ---: | ---: | ---: | ---: |
| Original | 138 | 137 | 131 | 0.50 s |
| Narrow | 196 | 193 | 181 | 0.43 s |
| Faster | 177 | 175 | 141 | 0.70 s |
| Blocked control | 288 | 0 | 0 | — |

The selected contacts differ between versions. Comparing medians does not estimate the causal effect of speed on the available time. A useful follow-up pairs identical incoming states while varying only a gate's warning or clearance. Treat solvability, readability, reaction and satisfaction as separate questions.

## Reproduce the evidence

From the project root, using a current Node.js release with the checked-in weights, run the following. No provider account or browser dependency is needed for the numerical experiments.

```sh
npm test
npm run replicate
```

The second command regenerates and compares seven JSON results, writing to `artifacts/`. Its stages are `tools/benchmark.mjs`, `tools/check-transfer.mjs`, `tools/evaluate-mixed.mjs`, `tools/check-rescue.mjs`, `tools/check-profiles.mjs`, `tools/check-goals.mjs` and `tools/check-joint.mjs`. The [matched audience study](joint.md) also includes a separate implementation check. For a much shorter check, `npm run bench -- --quick --out artifacts/quick` runs only part of the first benchmark. Keep the smaller results separate.

Optional retraining uses Python 3.12 and NumPy 2.2.4 on a little-endian machine with Node on the path. The training runs use the same numeric recipe. Results can differ across math libraries and hardware. Generated files are written outside the runtime source tree. Mixed training always uses the checked-in first network as the second trajectory driver. The goals option trains the [matched pair](profiles.md) and writes to `artifacts/goals/`.

```sh
python -m pip install numpy==2.2.4
python tools/train.py
python tools/train.py --mixed
python tools/train.py --goals
```

Compare `artifacts/training/weights.mjs` and `artifacts/mixed/weights.mjs` to `web/engine/weights.mjs` and `web/engine/adapted.mjs` respectively. Compare the data fingerprints, validation curves and weight hashes in the corresponding JSON files. The software contains original synthetic weights. No external model credentials, human play logs, game art or third-party model weights are required to reproduce these studies.
