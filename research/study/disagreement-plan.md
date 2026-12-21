# Follow-up to the pilot fidelity check

Recorded after examining the first 64-block test and before running the comparisons below. This is a post-selection follow-up on the same game. Independent scenarios will address sampling variability, without addressing shared simulation assumptions.

## Confirm the direction reversal

Freeze the existing neural weights and trajectory-search teacher. Use **256 new seed blocks** starting at 93,000 with step 100,003. Check no overlap with training, validation or the initial benchmark at the level of the actual course seeds. The primary test is the original explorer profile with each of the three skills equally weighted. Compare the same courses at normal speed and at 1.35× speed. Use only crystal events and final triggers recorded by the simulation. Count the searcher's change, the learner's change and the difference of the paired changes (learner minus search).

A directional replication requires one positive and one negative mean change in the same directions as before, with 95% seed-block percentile ranges excluding zero for each change. Preserve a failure. Include the paired difference and show results by skill. Do not rerank groups after viewing the follow-up.

**Time mechanism.** A faster game lets the player travel further in a fixed period. Recompute independently using a fixed budget of 18 gate attempts, counting both hits and clears. Every trajectory can make these 18 attempts regardless of controls. Report both estimates and how many offers and pickups occurred, as well as the fraction of offers captured on the first approach. Report counts per gate, not per displayed frame. Changes in exposure can explain a reversal without implying a better collection policy.

This verification uses an event-driven loop separate from the batch summarizer. Use the public game physics and decision functions. Check that score and terminal counters reconcile. These scenarios must never be used to train updated pilots. No human outcomes were observed.

## Can additional training improve fidelity under changes?

A separate engineering extension will try a fixed mixture of original speeds, faster scroll, narrow gates and quick recovery examples. Include search trajectories plus corrective labels from the frozen searcher on trajectories visited by the first learned controller. This is extra training data and compute. It does not isolate the cause of any gain. Keep the original available for comparison. Select the checkpoint only by validation action loss.

Allocate separate training blocks at 14,000, separate validation blocks at 34,000, then **128 new blocks at 86,000** for scoring both frozen pilots. Use 24 training and six validation blocks per variant, with the same paired environments reused across variants. Assert disjoint actual course seeds across splits. The primary endpoint is mean absolute disagreement with the searcher's **change in crystal count per pilot**, averaged equally across the three audience profiles and three changes. Secondary outcomes are analogous completion differences, the previously seen explorer reversal, and accuracy imitating controls on previously unseen states. Preserve all estimates. These evaluations test agreement with an artificial teacher alone.
