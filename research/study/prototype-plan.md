# A test of controller fidelity under design changes

**Plan recorded before fitting the learned policy.** Development included pilot simulations of the search controller on the default seed and comparisons of narrower gates on 8 and then 64 seed blocks starting at 127. Those examples informed the question. Use disjoint test seeds below. This is exploratory engineering work on an original game. No human preference claim follows.

## Question

Can a compact local policy trained to imitate a trajectory searcher preserve its answers about changes to game design? In particular, do high next-input agreement and a familiar-looking run imply that a tester gives the same advice about changing the width of a gate or the cost of a restart?

## Units and separation

- Use a declared profile, skill and game seed per pilot. The standard panel has three profiles crossed with three skills. Within each column, the courses and independent noise samples match. Across columns, the seeds differ. Each block uses all nine pilots, with three independent environmental seeds.
- Train on the original course only, up to 75 seconds, using 64 blocks starting at 10,000. Use eight validation blocks starting at 30,000. Test 64 blocks starting at 70,000. Use an increment of 100,003 per block and the engine's normal column offsets. Assert that no seed overlaps. Keep the first test set fixed. Do not select checkpoints using test results.
- Learn the controller's intended command, keeping simulated motor slips separate. Use only the same observation, profile settings and capability budget available to the policy. No future positions of moving gates, next observations, held-out labels or human records are allowed in the features. Hold out full trajectories. Log training recipe and weights.
- Evaluate imitation on the searcher's states, then on the learner's own states. Report where they diverge by skill, preference and design variation. Compare simple reactive steering and a direct chaser ignoring preferences. Score the latter's inputs on the same states too. Include an idle and random control for whole-episode comparisons.
- Compare original, narrow, fast recovery and faster scrolling. Report completion rate, crystals, failures and retry time. Pair seeds and compute B minus A per block. Compare the **change** in each measure to the searcher's change. Report sign reversals separately from negligible differences and zero shifts. Estimate uncertainty by resampling complete seed blocks. Compare the same version against itself as a control.
- For each search observation, replace only the preference vector with the two other profiles. Compare intended actions and decisions to pursue the optional reward. Repeat after equalizing preferences. Similar nominally different agents can dilute a panel. A change in behavior is also insufficient to show human resemblance.
- Test the three deliberately planted rule violations on clean and mutated levels. Count attempted slots, actual exposure, unique rules exercised, false alarms, detection delay and replay agreement. Include a blind spot when the input policy never reaches a prerequisite.

## Interpretation

A failure to transfer the searcher's behavior is evidence about an imitation method on this game. Matching the searcher is evidence of policy fidelity. Neither result estimates the probability a person will enjoy a course. A future experiment must ask real players for choices and compare against an audience-blind baseline and the wrong profile.
