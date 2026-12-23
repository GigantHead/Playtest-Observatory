# How far can we stretch three check-ins?

Gigant Head · The Gauntlet · 23 December 2026

**Follow-up, chosen after the first results.** We saw that the first three reports helped recognize later engagement more than frustration, and that recent answers were useful. Sessions had 9–37 reports. Here we specify a separate exploratory comparison before computing it. It is an internal follow-up on the same 40 sessions. The [original data](https://zenodo.org/records/17723526) by Thomas Volden are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [main session plan](session-plan.md) for timing, the source paper, sampling and limitations.

## Common target

Keep reports 8 onward, leaving at least two per session. Use the exact per-session split, standardization, penalty 0.05, clipping, weighting, five action features, progress predictor and three binary targets of the main study. Refit all models for this time window. Repeat with penalties 0.01 and 0.2. Simulate what the analyst could see by masking survey answers in both training and evaluation. Fit on other sessions using their outcomes from step 8 onward. These data were collected with frequent actual interruptions. Masking does not recreate playing with fewer interruptions.

* Fit the game-log baseline and a model using **one number** in addition to those logs, the fraction selecting the relevant word at three known prompts. Compare prompts 1, 2, 3 against prompts 1, 4, 7. Keep models and question count equal. Score their paired difference in all sessions, where a positive number favors spacing. The primary target is engagement.
* Test a single early observation (1), a single later one (7), and three consecutive later answers (5, 6, 7). This helps distinguish spacing from recency and total budget. All use the same one-number model. Also compare the model using the previous answer and running fraction of all earlier answers, as an expensive reference. No claim of an optimal schedule.
* Repeat scoring for steps 11 onward with at least three intervening reports after step 7. Keep the fitted forecasts fixed. State how many sessions and reports remain. Short sessions can drop out. Keep all results, including losses.
* As an exploratory second endpoint, compare mean, the three report fractions alone and the five logged activity averages alone for predicting the final enjoyment item on the same 32 sessions. Restrict each average to data before or at report 7. For activity, use all stretches ending at reports 2–7. For the report features try 1/2/3, 1/4/7 and 5/6/7, one feature per word. Use exactly the same held-out rating method as the main analysis. Neither this nor a good result on engagement validates a feature preference or an archetype.

The question is whether a few responses have any signal in this example, and whether moving them changes that signal. Do not turn any resulting schedule into a rule for other games. No reused response is a new participant.
