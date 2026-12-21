# When two players both want a challenge

[Research brief](README.md) · [Human evidence](study/README.md) · [Earlier experiments](prototype.md) · [Try it](../docs/guide.md)

Imagine two pilots who enjoy exacting maneuvers and willingly retry. One acts quickly. The other wants to plan the exit before going after an optional crystal. If a model predicts the same controls for both, it may give the designer excellent overall accuracy and poor advice about those two audiences. A model that invents too many differences can mislead the team in the other direction.

We built a test of this failure and trained two local controllers. **The controller given an explicit goal matched both reference commands in 52.3% of the cases where the profiles differed**, up from 34.2% for our earlier mixed-training controller. It reduced spurious differences on commands from 25.4% to 5.1%. It still failed to reproduce almost half the distinguishing pairs, with a substantial weakness among practiced pilots.

The reference is a hand-written planner in Sky Relay. These percentages measure how well a learned policy preserves a designer's assumptions. The assumptions may be wrong about people. [Study D](study/README.md#d--does-personalization-actually-improve-a-choice) shows why validating a model against actual player choices matters.

## Try the diagnostic

1. Choose **New test → Load challenge example**. Both profiles have 90 precision challenge, 70 discovery, 80 retry tolerance and 50 for each unused dimension. Planning changes from 20 to 90. Newcomer, practiced and expert pilots see matched courses across profiles.
2. Start the test. After it ends, choose **Results → Check profiles**. Every decision is reconstructed just before an input takes effect. Both preference vectors get that game state with the same control skill, observation noise, assignment and controller. Each hypothetical decision is discarded before continuing on the recorded path.
3. Open **Change one preference at a time**. Click an event to see the actual recorded action. **Save check** preserves the counts and links. The recording is still necessary to reconstruct events.

![Same-state audit showing 395 intended input differences and 14 differences in first route choices](../docs/media/profiles.png)

On development seed 127, the planner changes its intended command on 395 of 1,889 decisions. Only 391 applied commands differ because the simulated slip mechanism can mask a difference. At the first opportunity on each approach, the two profiles differ on 14 of 104 choices. All 14 are detours taken only by the pilot with less preference for advance planning. These are observed positions from six overlapping paths on three courses. The denominators describe decisions. They cannot count as people or independent samples.

## Experiment 1 · Measure the differences a pilot invents or misses

[Plan published before evaluation](https://github.com/GigantHead/Playtest-Observatory/blob/044d6c03cb2876fc6fc30727be1475440853ee09/research/study/profile-plan.md) · [Implementation](../tools/check-profiles.mjs) · [All counts by skill and condition](study/profiles.json)

We used 64 new blocks with three courses per block on the original speed. Search drove both profiles at each skill and supplied intended commands before simulated slips. For a pair like **climb, coast**, only that order earns a match. Coast, climb counts toward the reversed-order check. Climb, dive detects a difference but predicts one command incorrectly. A third check counts spurious differences when both reference commands are identical. Each pilot sees the same observations as the others. Scoring aggregates positions, so long paths and shorter decision intervals contribute more. All uncertainty ranges here use the same 2,000 resampled blocks for both models.

| Controller on the planning contrast | Single command accuracy | Both right when different | Correct if labels reversed | False difference when same |
| --- | ---: | ---: | ---: | ---: |
| Neural, original | 74.50% | 22.45% | 2.38% | 20.05% |
| Neural, mixed | 74.12% | 33.66% | 2.88% | 25.94% |
| Reactive steering | 79.04% | 26.68% | 0.04% | 0.70% |
| Gate chaser | 40.25% | 0% | 0% | 0% |

The reference commands differed at 25,262 of 119,900 positions. The mixed controller's gain in correct pairs was 11.21 percentage points, with a paired 95% range of 10.35 to 12.13. The extra false differences matter. Among first route choices, the mixed model detected **813 of 899** true differences and invented **2,770** among the other **5,896**. Fewer than a quarter of the differences it predicted were real under this reference. The same network got 84.68% of distinguishing command pairs right in the familiar default precision-versus-discovery contrast. Both the prevalence and type of difference vary between contrasts.

The reactive pilot shares search's explicit route rule, so it necessarily gets all route choices right. This suggested a way to separate target choice and steering. The test also changed just social play and story. No policy changed its intended steering or target. An interface can expose a preference that the game cannot express.

## Experiment 2 · Give the learner the target

[Plan published before training](study/goal-plan.md) · [Training inputs](../tools/goal-teacher.mjs) · [Trainer](../tools/train.py) · [Evaluation](../tools/check-goals.mjs) · [All results](study/goals.json)

The new models saw exactly the same 398,404 synthetic examples for training and 100,564 for validation. Each observed position generated four commands from the planner with different preferences. All examples from one seed block stay in the same split. The two networks have identical initial weights and architecture. Each has 30 inputs, hidden layers of 48 and 32, and two outputs giving scores over three steering actions and two route choices. Neither can query a future game state.

- **Varied profiles** learns both decisions. The three extra inputs are zero.
- **Explicit goals** uses the planner's hand-written target rule, lookahead length and whether the gate is within that lookahead. Its neural network chooses how to steer. The route prediction head remains for matched training but is ignored at play time. Perfect route agreement in this condition is guaranteed and earns no credit as a learned result.

We kept evaluation separate from both the earlier tests and training. Each contrast used 64 fresh matched seed blocks. The primary score is the percentage of differing reference commands matched in order. The last column shows how often a pilot invented a difference in the planning contrast.

| Controller | Planning contrast | Default precision vs discovery | Discovery only | False differences, planning |
| --- | ---: | ---: | ---: | ---: |
| Earlier mixed | 34.20% | 84.92% | 66.55% | 25.35% |
| Varied profiles | 44.52% | 83.36% | 76.40% | 5.89% |
| Explicit goals | **52.31%** | **85.15%** | **77.38%** | 5.13% |
| Reactive steering | 26.85% | 69.34% | 70.62% | **0.68%** |

The explicit-goal pilot matched **13,278 of 25,383** distinguishing planning pairs and invented **4,814 of 93,925** differences where search agreed. It met the three conditions fixed in advance. The gain was 7.79 points over varied profiles alone (paired 95% range 7.22 to 8.41), 18.11 points over the earlier mixed network (17.26 to 18.96), and the false-difference rate fell relative to the earlier network. The newer training data also changed. Only the comparison with the varied-profile network isolates the additional inputs. A single training seed limits generalization to another fit.

**The weakness an overall percentage hides.** By control skill, the explicit-goal pilot reproduced 71.72% of differing planning pairs for newcomers, **26.10% for practiced pilots**, and 49.78% for experts. Its overall single-command agreement was 85.76%. For a design aimed at practiced planners, inspect the trajectories and compare several policies.

### Do these gains survive actual play?

We let five policies fly 11,520 additional flights over the three contrasts. For each pilot, compute the change from the original course to faster flight, then the absolute error against search's change on the same course. Average those errors. A completion error is measured in percentage points of the per-flight change. It can be large even if two biases cancel in a group mean.

| Planning contrast | Crystal error | Collision error | Completion error |
| --- | ---: | ---: | ---: |
| Earlier mixed | 2.664 | 1.617 | 19.79 pp |
| Varied profiles | 1.500 | **1.406** | 18.23 pp |
| Explicit goals | **1.388** | 1.464 | **16.93 pp** |
| Reactive steering | 1.563 | 2.245 | 24.74 pp |

Explicit goals helped with crystal counts and completion in this comparison. Varied profiles did better on collision changes. With the discovery-only contrast the varied pilot also did better on completion. These are descriptive diagnostics sharing courses across contrasts. Speed changes the number of opportunities under the fixed time limit. See the [stopping-rule experiment](prototype.md).

## How to use this evidence

Give a policy an explicit objective when the design genuinely supplies it. If the research question is whether a player understands what to do, a supplied objective invalidates that test. Use separate first-contact sessions without guidance. Compare actions and losses by intended audience, skill, offer frequency and control difficulty. Check for both missing and spurious differences. Keep the search controller available as a reference and use the new pilots as challengers.

The next external test is to freeze the design predictions before any participant plays, then ask for matched player choices on unseen content. Compare the outcome with a simpler profile-blind baseline and with the wrong profile. The [study protocol](audience.md) explains how to separate preference, ability and opportunity. No human play was used to train the four local networks.

Run `node tools/check-profiles.mjs` and `node tools/check-goals.mjs` for these experiments or `npm run replicate` for the complete synthetic set. Retrain the paired networks with `python tools/train.py --goals`. Compare `artifacts/goals/` with the checked-in [varied](study/varied-training.json) and [explicit](study/guided-training.json) receipts. See [environment and reproducibility](prototype.md#reproduce-the-evidence).
