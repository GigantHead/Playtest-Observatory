# Does a player keep the same perspective for a whole session?

Gigant Head · The Gauntlet · 23 December 2026

A fourth, exploratory study for the player cards. We wrote this plan after reading the [COLTAG study](https://arxiv.org/abs/2507.03391), including the published frequency and co-occurrence tables, and checking the [archive](https://zenodo.org/records/17723526) for event types, field formats, row counts and alignment of its survey markers. We had not calculated these forecasts. The study was neither independently registered nor blinded. COLTAG is one intentionally puzzling prototype in one supervised setting. No participant was recruited as a card.

## Why this matters to a playtest

Would we miss important variation if we gave each bot one fixed attitude for the entire test? Separately, if an agent only saw actions, could it tell whether someone was engaged, confused or frustrated? A useful test needs both the trace and the player's answer. The three reports can overlap. None is synonymous with enjoyment.

## Unit and timing

- Confirm the exact archive digest. Use the 40 session keys to group 747 reports, never to make predictions. The study reports 40 participants. The archive's user field has just two distinct values and cannot identify 40 people. Fit on other sessions only. Never release rows, timestamps, linked predictions or keys. Ignore birth year, gender, cursor position, free text, assistance notes and software identifiers.
- Reproduce all raw combinations and compare to the paper after merging a neutral-plus-other report into its other category. Count variation within sessions and transitions at adjacent reports. Analyze each of engagement, confusion and frustration as a separate yes/no selection anywhere in the report. An unselected word may still describe the player.
- Pair the two alternating survey events in each session. Require the second to be a submission matching the self-report timestamp. Work in **report steps**. The paper describes one minute between prompts. The logs show a median of 30 seconds from submission to the next prompt. Do not assume one step equals one minute.
- For report t, only count events strictly after submission t−1 and strictly before the next prompt t. Drop boundary ties because the clock has second resolution. Never include the time spent answering or inputs on that form. Do not use total progress, future reports, session length or any feature derived from future events as a predictor. The game log covers the just-completed stretch. This tests recognizing a state at the prompt, before reading the answer. It does not forecast a state before play starts.

## Comparisons specified before calculating errors

Use report 4 onward so all models have the same targets. Exclude one complete session at a time, including from preprocessing. Train each model on the other sessions. Weight sessions equally and eligible reports equally within a session in both fitting and scoring. Fit the same linear model separately for each word, using the following inputs.

1. A constant group mean.
2. Progress through the session, using the natural log of report number.
3. Progress plus the log of one plus each of five counts in the just-finished stretch. These are mouse presses, successes and failures for interactions, and successes and failures for plans. These common indicators miss player goals and much of the game state.
4. Model 3 plus the fraction of the **first three** reports choosing this word. Hold that profile fixed for later steps.
5. Model 3 plus only the previous answer for this word. This tests short-lived carryover.
6. Model 3 plus the previous answer and the fraction of **all** earlier reports choosing this word. Update the history only after a report is revealed.
7. Progress and the same two history variables, without any game events.

The primary comparison is the error difference between 3 and 6 on engagement. Also report the other words, all baselines and every sensitivity check. Model 6 needs player input throughout play. A bot cannot supply the missing human labels by asking itself. Model 4 approximates the practical situation of a few early answers only.

Minimize average squared error plus 0.05 times the sum of squared weights on standardized predictors. Center with the training mean and divide by the training population standard deviation, using one for constant predictors. Leave the intercept unpenalized. Clip forecasts to [0,1]. Use binary Brier loss, the mean squared probability error, with lower values better. Repeat at penalties 0.01 and 0.2. Score again with reports equally weighted, holding fits fixed. Compare models 3 and 4 on report 7 onward, leaving at least three intervening reports after the fixed profile. This last comparison uses the original fits. Count how many sessions improved, tied within 1e−10, or worsened. Show quartiles of the paired session differences. No row-level significance tests. The training sets overlap.

## A separate outcome

For the 32 sessions with a recorded final MiniPXI enjoyment item, predict the rating on its original −3 to +3 scale. Eight end surveys were lost. Verify reports used as inputs precede the final response. Compare a mean, the five mean logged activity features, the three report fractions alone and both sets together. Aggregate over all available earlier reports for the fractions and report 2 onward for activity. No total duration or other MiniPXI answers. Use the same penalties and hold out the session each time. Clip to the rating range. Show mean absolute error and mean squared error. Credit only what these predictions achieve on held-out sessions. This small sample and a single item cannot establish transfer to another game.

## Audit

Use a second implementation to reconstruct open time intervals and every forecast, with a different linear algebra method. Verify that changing later answers leaves earlier held-out predictions alone. Independently check each model's error denominator. Report mixed results and inconsistencies with the published description. These exploratory numbers set benchmarks for future games. A change in self-report can reflect game events, a different interpretation of a word, repeated prompts or changes in the person. It does not identify a switch of personality.

Original study by Thomas Vase Schultz Volden and coauthors. [Data v1](https://doi.org/10.5281/zenodo.17723526) by Thomas Volden under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Gigant Head made new aggregations, features and predictions.
