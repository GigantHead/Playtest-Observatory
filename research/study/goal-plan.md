# Can a policy learn to steer while keeping the audience's goals explicit?

A follow-up after inspecting the [profile experiment](profile-plan.md). The mixed controller reproduced only 33.66% of ordered pairs of differing commands in the demanding planning contrast. It also produced a difference on 46.98% of opening route decisions where search agreed. This plan sets the comparisons before generating the next training set and the new test results.

## Mechanism and comparison

Train two small networks with identical decisions and labels, starting weights, capacity, optimizer, shuffle, validation criterion and epochs. Sample four preference vectors on each training observation. Include the driving profile, a random mix, the same mix with planning altered and a copy with a different single preference altered. The steering and route targets come from the fixed search policy on those observations. The driver remains that original policy with its original profile. Only the training labels change when re-evaluating an observation.

1. The **varied-profile** network receives the original features plus three zeros. It predicts route and steering together.
2. The **explicit-goal** network gets the same features with the last three positions filled. Supply the hand-written crystal decision, the planning horizon and whether the gate lies within that horizon. At inference the same explicit rule chooses the route. The network chooses steering. There is no future trajectory, winning command or slip flag among the inputs. This is privileged knowledge of the designer's objective. Its route agreement is guaranteed by construction. Compare **steering** to learn if that knowledge helps.

Use the original optimizer and 30 epochs on a 30 × 48 × 32 × 5 network. Select each checkpoint by validation command loss. Train on original and faster speeds, 20 blocks starting at 21,700. Use five validation blocks starting at 40,300. Keep new test blocks starting at 78,300 out of every fit. Use stride 100,003 and check the actual course seeds for overlap with every earlier published synthetic training and evaluation split. The previous tests guided this redesign.

## What would count as improvement

Use 64 new test blocks. Repeat the same-observation experiment with the high-precision planning contrast and the two default profiles from the [previous plan](profile-plan.md). Add a discovery contrast with precision 75, planning 65, retry tolerance 55, both unsupported dimensions 50, and discovery 25 or 90. Keep the simulated skills equally represented by design.

The primary endpoint is the percentage of **differing** search command pairs reproduced in the correct order for the planning contrast. Require a gain over **both** the varied-profile network and the earlier mixed model, with both paired 95% bootstrap ranges above zero using 2,000 resamples of whole seed blocks. Require no increase in the rate of spurious command differences on positions where the reference agrees, compared to the earlier mixed model. Report individual command agreement, wrong order, results by skill and the two other contrasts. Report any regression. The training changes relative to the earlier mixed model include data, so that comparison cannot isolate a mechanism.

As a separate diagnostic, let every tested controller fly for itself. Compare the change in crystals, crashes and completion when switching the same pilot and course from the original speed to the faster speed. Report the mean absolute difference between the reference and each learner's change across matched flights, along with the signed average changes. These are conditional 75-second outcomes. They are vulnerable to differences in opportunities. Do not infer human preference or apply the result to another game.
