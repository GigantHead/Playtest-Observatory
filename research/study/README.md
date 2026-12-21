# Secondary analyses of published human data

[Research brief](../README.md) · [Initial analysis plan](plan.md) · [Individual preferences plan](audience-plan.md)

The unit of analysis changes from rule variants to moments, levels and people. The results answer different questions. We specify the unit before quoting a number. None estimates how often a new agent will match the next human tester. Studies A through E use the commands below. [Study F](#f--do-repeated-answers-inflate-a-player-profile) uses separately obtained tabular data.

## Reproduce the calculations

Reference environment is 64-bit Python 3.12.6 on Windows. Use a fresh virtual environment with the interpreter active. NumPy runs the analyses. pandas is for cross-checks. Enable assertions and allow HTTPS to the source archives. The app itself has no dependency on this analysis environment.

```sh
cd research/study
python -m pip install -r requirements.txt
python fetch.py
python levels_fetch.py
python analyze.py
python followup.py
python verify.py
python levels.py
python verify_levels.py
python audiences.py
python traits.py
python verify_audiences.py
python figures.py
```

The downloaders request public data files, range-read three small entries in a larger ZIP and verify [content hashes](checksums.json) and [level hashes](levels_checksums.json). If the hosting service blocks byte ranges, download [model-data-paper.zip](https://zenodo.org/records/21348139) separately. Copy the three files ending in `local_model_readout_fun_features.csv`, `random_model_readout_fun_features.csv` and `expert_model_readout_fun_features.csv` to `cache/local.csv`, `cache/random.csv` and `cache/expert.csv` respectively, skipping macOS metadata. Rerun `fetch.py`. A checksum mismatch means the inputs need reconciliation. Leave the checks enabled.

The [OSF file](https://osf.io/au863/) is separately fetched in memory and verified by [traits.py](traits.py) and [verify_audiences.py](verify_audiences.py). No individual survey file is included. Keep `cache/` out of releases, backups shared with others, and Git. The data may contain pseudonyms, open text or participant records. Delete the local cache when finished. Source access and reuse are subject to each publisher's terms. This repository distributes calculations, original code and summaries.

The fixed seeds are for repeatability. Most quoted intervals are 2.5th and 97.5th percentiles of 5,000 cluster resamples of **already held-out errors**. Clustering units are named below. This conditions on the fits and understates uncertainty from model selection and retraining. Some comparisons reuse the same people, games and folds. Treat the intervals as sensitivity descriptions. The plans were written after inspecting the papers, file structures and counts. No study is preregistered. Bins, thresholds, alternatives, multiple outcomes and follow-ups are exploratory. Roundoff may vary across numerical libraries.

## A · Ranking unseen rules

[Collins et al., paper](https://www.nature.com/articles/s41586-026-10722-1) · [Model specification](https://arxiv.org/html/2510.11503v1) · [Ratings and metadata at a fixed revision](https://github.com/collinskatie/intuitive-game-reasoning/tree/9e52b3acf1a95f81e20d2e4644b01c219557e81e) · [Model archive](https://zenodo.org/records/21348139) · [Results](computed.json) · [Selection analysis](exploratory.json)

Each of 41 games gets one equal vote. Predict the mean of the authors' filtered post-play ratings, 798 ratings, 14 to 129 per game. A separate group's 970 expected-enjoyment ratings on those games correlate with the post-play means at Spearman 0.586. They are a comparison target and an explicit human reference only. The models below do not receive human expectations or observed human outcomes as features. They **do** learn from post-play human rating means on training games.

Hold out one of ten rule-family labels at a time. Family sizes range from three to eight. Fit ridge regression with training-fold centering, population standard deviations, unpenalized intercept and penalty 3 on summed squared error. Clip to the response range of 0 to 100. For simulation, use the released balance distance, incremental benefit of thinking over random moves, length and squared length. Exclude human payoff columns. For the archived model pool, average runs within each of five conditions and then weight the conditions equally. These include variations of prompting the same model. We made no new inference calls.

| Inputs | Post-play MAE ↓ | Expected MAE ↓ | Order within family ↑ | Families beating mean |
| --- | ---: | ---: | ---: | ---: |
| Training mean | 11.00 | 12.86 | 50.0% | 0 |
| Area, area² | 10.01 | 12.31 | 69.3% | 8 |
| Length, length² | 9.99 | 12.19 | 71.1% | 5 |
| Balance and benefit of thinking | 7.94 | 9.52 | 71.1% | 9 |
| Random simulation | 8.98 | 10.48 | 75.9% | 7 |
| Expert simulation | 8.16 | 11.02 | 80.7% | 8 |
| Bounded simulation | 7.91 | 9.48 | 78.3% | 8 |
| Archived model pool | 7.42 | 8.39 | 81.9% | 7 |
| Bounded simulation and pool | 7.15 | 7.97 | 79.5% | 7 |

MAE means mean absolute error in points. Order uses all 83 within-family non-tied pairs, with half credit for a prediction tie. One game participates in multiple pairs. The last two columns use post-play targets. The combined model's paired MAE change was −3.85 points versus the training mean (family resampling interval −5.56 to −1.33) and −0.76 versus bounded simulation (−1.65 to +0.38). Penalties of 0.3 and 30 gave combined errors of 7.33 and 7.31. The pool alone got 68/83 orders right, versus 66/83 combined. No winner across metrics.

In 1,999 refitted within-family shuffles the central 95% of combined-model order agreements fell between 32.5% and 67.5%. That diagnostic preserves family means and assumes games are exchangeable within a family. It cannot test participant independence. Selecting cases after seeing results risks optimism. Requiring agreement and five points of predicted separation retained 45/83 and got 40/45. Ranking the combined model's absolute margins and keeping 45 got 39/45. Only eight families survived agreement selection. Two contributed 33 of its 40 correct decisions. Report retained cases and missing groups alongside performance.

The rule families share mechanics, the ratings are noisy, the model pool may have seen related rules in training, and the source experiment selected these variants. Removing the original rating filters changes the ranking of methods slightly, as shown in D. No method here is validated for an action game.

## B · Which moments deserve review?

[Thomas Volden, COLTAG v1](https://zenodo.org/records/17723526) · [Codebook and source revision](https://github.com/TVolden/coltag-data/tree/4c594ca1c6f7b4e9b1f9e0cef8e646ecbaf7daf5) · [All targets and device checks](computed.json) · [Early feedback](exploratory.json)

Forty sessions, two device IDs and two corresponding builds. The device groups have 36 and four sessions. IDs do not establish independent participants. Thirty-three sessions logged interventions. Pair 747 survey opens and submissions within session by timestamp and check event types. Treat either response field as endorsement. There are 307 two-label responses. Confusion was selected 400 times, engagement 301, frustration 144, boredom 30 and neutral 179. Confusion and engagement overlap 97 times.

Only use actions strictly after consent or the prior submission and strictly before the next survey opens. Timestamp precision is one second. Dropping boundary seconds protects against including answer clicks, at a cost of missing actions. Time features are prompt number, elapsed time and interval. Gameplay features count presses, distinct targets, repeated targets, successes, failures, plans, repeated failures at one target, examinations and inactivity. Take log(1+x), normalize within training, clip to six standard deviations. Fit separate logistic regressions with an unpenalized intercept and L2 penalty 20. Weight sessions equally and hold out a complete session per fold. The last column additionally uses the person's earlier answers in that session.

| Label | Training prevalence | Time | Actions | Time and actions | Plus response history |
| --- | ---: | ---: | ---: | ---: | ---: |
| Confusion | .2524 | .2427 | .2410 | .2370 | .1991 |
| Engagement | .2476 | .2462 | .2423 | .2442 | .1722 |
| Frustration | .1522 | .1511 | .1534 | .1528 | .1252 |
| Boredom | .0371 | .0371 | .0375 | .0375 | .0361 |
| Neutral | .1827 | .1815 | .1831 | .1830 | .1508 |

Cells are mean squared probability error (Brier), first averaged within session, lower is better. Rare labels have low base errors. For confusion, adding actions to time changes error by −.0058 (session interval −.0132 to +.0016). When testing across devices, the combined features did worse than prevalence on **both** groups (.269 vs .249 and .279 vs .250). Actions alone did better (.241 and .236). Device, version and small group size cannot be separated.

Selecting the highest-risk quarter per session, rounded up with ties split fractionally, selects 202 of 747 moments. Combined features raise session-weighted confusion yield by 0.66 percentage points over time alone (−4.46 to +5.75). With the first three prompts always excluded from evaluation, 627 moments remain. Providing 0, 1, 2 or 3 early engagement answers gives .2463, .2292, .2271 and .2195. Each difference from zero answers has an interval spanning no change. These signals require actual self-reports.

Final enjoyment was available for 32 sessions. Its Spearman correlations with prompt count, failures per window, engagement share and frustration share were −.14, +.07, +.57 and −.53 respectively. These post-hoc correlations share a respondent and session. Interventions and missing end reports can distort them. The experiment does not turn an artificial agent's hesitation into a person's emotion.

## C · How useful is an optimal difficulty?

[Brändle, Wu and Schulz, Scientific Reports](https://www.nature.com/articles/s41598-025-14628-2) · [Level tables at the analyzed revision](https://github.com/franziskabraendle/fun_learning_progress/tree/aa12f631b53a46c7b98918717a6bbd7db8b57c54) · [Results](level_results.json)

Fit separate linear, quadratic and twenty-bin predictors for each game. Normalize difficulty using training values. Group levels into five folds by hash of the trimmed case-folded creator label. Keep missing labels together. Two different people can share a name and a creator can change names. A label is an imperfect grouping key. Compare each model with the training fold's mean. Report 100 × (1 − held-out squared error / held-out baseline squared error). The final column reweights evaluation so creators contribute equally.

| Game and outcome | Levels | Linear | Quadratic | Binned | Quadratic by creator |
| --- | ---: | ---: | ---: | ---: | ---: |
| RoboZZle, like fraction | 7,994 | 14.746% | 19.783% | 19.567% | 18.979% |
| Trackmania, award count | 138,662 | 1.014% | 1.527% | 1.532% | 0.657% |
| Super Mario Maker, stars per player | 115,032 | 0.006% | 0.064% | 0.244% | −0.025% |

For the puzzle sample, require known difficulty and at least one vote. Dislikes are signed in the file. For racing use reported difficulty and awards. For the platformer keep the record with most attempts and then most stars, checking unresolved ties. Use one minus clears per player rounded to two decimals. Totals match 376,341 puzzle votes, 614,770 racing awards and 795,313 platformer stars on 32,665,615 attempts. The 50-vote or 50-player sensitivity gives quadratic reductions of 20.81% (1,182 puzzles) and 0.21% (20,937 platformer levels).

These are associations after release. Clear rate shares a denominator with star rate. Discovery, vote opportunity, creator popularity and survival to a level are uncontrolled. The puzzle game directly asks people to rate difficulty. Awards are counts, so exposure matters. A negative quadratic term alone does not even ensure an interior peak. This comparison asks about predictive value of difficulty alone, separate from the paper's broader analysis of expectations and learning.

## D · Does personalization actually improve a choice?

[Same release as A, including the authors' filtering notebook](https://github.com/collinskatie/intuitive-game-reasoning/blob/9e52b3acf1a95f81e20d2e4644b01c219557e81e/analysis/post_experience_judgement_analyses.ipynb) · [Analysis](audiences.py) · [All results including folds](audience_results.json)

There were 76 two-person arenas, 152 raters and 911 finite own ratings from 912 slots. Each arena received one of eight sets of six games. One variant was shared across sets. We replicated the authors' filtering by flagging nine people with concentrated response patterns (54 ratings), then removing the floor of 10% per game by greatest distance from the other retained ratings (59). The result matched **all 41 published lists** after sorting. Retaining unusual answers could preserve real preferences or reintroduce low-quality responses. Both presentations matter. On untrimmed game means, A's MAEs become 9.08 for the mean, 7.15 for simulation, 6.55 for the model pool and 6.58 combined.

With no such filters, compare two games played by both opponents. On 539 comparisons they agreed on the order, on 426 they disagreed, and on 170 at least one tied. Among comparisons matching each person's outcome twice, those counts were 182, 165 and 81. Outcomes include draws. Opponents share events and can face different sides and opponents' strategies.

For each person and each possible target pair, leave the **entire arena** out of the shared estimate of that game's rating. The person's remaining three or four ratings are examples, with no claim that they came earlier. Subtract the shared predictions on those examples. Shrink their residual sum by dividing by the example count plus two for the personal shift. Fit residual ridge slopes on centered simulation attributes, penalty 6. Standardization uses the whole known catalog of unlabeled attributes. The alternative profile replaces the slope inputs' residuals with the opponent's while retaining the person's own shift. Missing opponent residuals are set to zero. Clip for absolute errors only. Half credit for predicted ties. Exclude actual ties only from order evaluation.

| Predictor | MAE on 2,275 hidden pairs | Order on 2,097 strict pairs | Same outcome, 771 strict pairs | Unseen sets, 1,387 strict pairs |
| --- | ---: | ---: | ---: | ---: |
| Shared | 23.03 | 66.31% | 66.74% | 65.54% |
| Personal shift | 18.32 | 66.31% | 66.74% | 65.54% |
| Shift and deliberation benefit | 18.03 | 66.89% | 66.29% | 64.79% |
| Shift and three features | 18.00 | 64.46% | 63.70% | 64.19% |
| Opponent's slopes | 18.80 | 64.37% | 65.26% | 63.80% |

Average first by person, resample intact arenas. For the three-feature model compared to the personal shift, ΔMAE was −0.32 (−0.89 to +0.18). Δ order accuracy was −1.85 percentage points (−3.74 to −0.05). On unseen sets, remove the shared game, hold out every person assigned to the target set and use A's combined predictor on the remaining sets for the shared estimates. Each person now has two or three examples. The order difference there was −1.35 points (−3.51 to +0.90). The results file also reports length alone, balance alone and penalties 1 and 24.

**Exploratory grouping.** Use the two rated games with the largest and smallest simulated benefit of thinking as anchors. Compare the person's difference to the difference from other arenas. At least ten points above, within ten and at least ten below define the groups. Across the remaining pairs with simulated feature gaps of at least .05, mean within-person shares favoring more benefit were **67.6% (50 people), 60.9% (44), 54.6% (58)**, counting a tie as half. These are correlated, reused games. The groups mix content, outcomes, noise and preferences. There is no self-report of liking deliberation here. This is a hypothesis for future controlled probes.

## E · Can a title or one trait stand in for an audience?

[Tondello et al., Player Characteristics and Video Game Preferences](https://www.gamefulbits.com/wp-content/uploads/2019/08/2019-Player-Characteristics-and-Video-Game-Preferences.pdf) · [Trait scale and naming, section 4.3](https://www.gamefulbits.com/wp-content/uploads/2019/06/2019-A-Trait-Model-and-Scale-of-Game-Playing-Preferences.pdf) · [OSF project](https://osf.io/au863/) · [Calculations](traits.py) · [Results](traits_results.json)

Use only the 332-person 2018 file with the relevant measures. A case-insensitive match for “Dark Souls” in any of three favorite-game fields captures 16 respondents, matching the article's count for this sample. The comparison group includes people who may also like or play these games. `Score_Action` corresponds to challenge and `Score_Immersion` to narrative. Mean challenge was 82.71 against 63.93. The 84 with challenge at least 80 include nine of the 16. Among the 84, apply the full sample's lower and upper social quartile boundaries, approximately 33.33 and 70 inclusive, retaining ties. These groups of 15 and 30 average 86.22 and 86.67 in challenge, 24.07 and 85.00 in multiplayer, 93.70 and 88.33 in solo play, 83.33 and 75.22 in narrative. The multiplayer difference is +60.93 (51.11 to 70.19). Intervals in E resample respondents within fixed subgroups.

Is the multidimensional view useful for other survey items? Compare ridge regression on challenge with ridge on all five scores (challenge, social, narrative, goal, aesthetic). Fit penalty 10, training-only standardization, 20 repeated five-fold splits by person with identical splits for each model. The numbers are percent reduction in held-out squared error over the corresponding training mean across the repeats.

| Stated style | Challenge | Five dimensions |
| --- | ---: | ---: |
| Casual | 2.28% | 3.63% |
| Solo | 5.10% | 18.89% |
| Multiplayer | 6.34% | 66.68% |
| Community | 6.68% | 22.13% |
| Abstract | 1.39% | 0.02% |
| Puzzle score | 4.87% | 5.84% |

This is an exploratory extension motivated by an example, outside the initial plan. The same instrument measures related constructs at the same sitting, especially social and multiplayer interest. Expect overlap, selection effects and weak transport to other populations. No model here observes a person trying a new game. No individual was assigned a psychological diagnosis or an inferred identity.

## F · Do repeated answers inflate a player profile?

[Karpouzis, Yannakakis, Shaker and Asteriadis, The Platformer Experience Dataset, ACII 2015](https://yannakakis.net/wp-content/uploads/2015/11/ACII2015final.pdf) · [Study protocol](https://ped.institutedigitalgames.com/dataset-description/) · [Release and codebooks](https://ped.institutedigitalgames.com/download/) · [Analysis plan](platformer-plan.md) · [Code](platformer.py) · [Aggregate results](platformer_results.json)

Use only the separate preference tables in the published release. From a local directory with one `Pref.csv` or `*_Pref.csv` per subfolder, run `python platformer.py /path/to/tables` from this directory. No video, demographics, game build or participant identifiers are needed. Compare `normalized_sha256` in the result to the archived output. This hashes the sorted numerical panels rather than filenames, delimiters or line endings. The calculation here used the public text of those tables. Raw tables remain with their publishers.

**Source check.** There were 58 nonempty preference tables with 193 numbered pair rows. One skips a pair number. Keep the existing order and leave the gap empty. The paper distinguishes 380 games played from 321 usable video sessions. Across the folders with preferences we counted 380 event CSV filenames. In three folders, file counts differ from two per preference row. As an additional check, excluding those three left all primary estimates unchanged. Pass `--audit-counts` with the A/B CSV filenames present to reproduce `event_check`. It only inspects names. The first calculation with preference tables alone reproduces every other field. There were no identical full files after numerical normalization. Within 22 of the 58 tables, every row repeated the same six ratings and three direct choices, excluding pair numbers. This accounts for 49 additional rows. Possible explanations include genuine consistency and a recording or export issue. We cannot tell them apart.

The website describes higher ratings as stronger. Both release codebooks label zero as the strongest response. Among pairs with unequal valid engagement ratings and a decisive direct choice, the lower numerical rating agreed with the direct choice in **72 of 79**. The reverse mapping agreed in seven. The corresponding lower-number counts were 90/99 for frustration and 82/105 for challenge. Use only direct choices for the following analysis, avoiding that coding ambiguity.

**Task.** Take the first pair where both engagement and challenge have a direction. Classify the person by whether they found the more challenging level more engaging. In later decisive pairs, ask whether the same relationship holds. The comparator uses the majority relationship on the first eligible pair from the other files. Average each person's score first. This asks about *association after both levels have been experienced*. Knowing which level someone found more challenging is extra information. It cannot be treated as a forecast from game code.

| Handling of repeats | People with a later pair | Later comparisons | Personal rule | Other people's rule | Difference and 95% range |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keep all | 35 | 65 | 76.67% | 72.86% | +3.81 pp (−11.43 to +19.05) |
| Retain first instance per answer vector and person | 23 | 37 | 64.49% | 67.39% | −2.90 pp (−21.74 to +15.94) |
| Exclude files with any complete repeat | 23 | 37 | 64.49% | 67.39% | −2.90 pp (−21.74 to +15.94) |

All 193 rows contribute to the response audit. The engagement choices were 62 first, 64 second, 62 equal, four neither and one invalid. Both challenge and engagement must have a direction to test the association. In the distinct-vector analysis, the 13 initially aligned files had 78.2% alignment later, compared with 53.3% among the ten initially unaligned files. Both groups still lean toward alignment, which explains why a single preference bit fails to beat the majority rule. For frustration in place of challenge the estimated advantage falls from 10.0 to 4.76 points. Both intervals include zero.

Intervals resample respondent-level paired differences 5,000 times with predictions fixed. They omit uncertainty in shared training votes. Removing repeats changes who remains eligible. The comparison is a sensitivity check, without a causal estimate of bias. No labels were inferred for discarded choices. An independent tabulation also reproduced the denominators, both primary accuracies and the count of repeated rows.

## G · Can the timing of enjoyment define a player group?

[Results](progress.md) · [Plan](progress-plan.md) · [Code](progress.py) · [Output](progress_results.json) · [Verification](verify_progress.py)

Earlier ratings on two career jobs in PowerWash Simulator separated 300 consistent histories among 2,476 people with three measured jobs. On the third job the rates favoring late play were 48.7% and 48.9% among unequal answers. The profile forecast missed its practical threshold and failed one group's comparison with a simpler content model. See the [reproduction instructions](progress.md#reproduce) and [content comparison](content.md).

## H · Does a content preference transfer to new jobs?

[Results](content.md) · [Plan](content-plan.md) · [Code](content.py) · [Output](content_results.json) · [Verification](verify_content.py)

On a third comparison of a vehicle with a location, assigning people the category they had previously rated higher was correct for 48.3% of the 596 eligible people with unequal ratings. Adding this group to a predictor with job identity and order also missed the target. This follow-up uses the same study release as G. [Reproduce](content.md#reproduce).

## Attribution and integrity

- Studies A and D use the released ratings and model features of Collins, Zhang, Wong, Barba da Costa, Todd, Weller, Cheyette, Griffiths and Tenenbaum. The [Zenodo record](https://zenodo.org/records/21348139) provides license and version information. We changed aggregation, split design and modeling.
- Study B transforms [Volden's event and self-report data](https://zenodo.org/records/17723526) into pre-prompt windows, counts and fitted comparisons. For the above Zenodo releases see [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the authors when reusing the derived summaries.
- Studies C and E link to public source repositories. No permission to redistribute their raw contents, questionnaires, software or game assets is implied. Consult the authors and applicable terms for reuse.
- Studies G and H use [Vuorre, Magnusson, Johannes and Przybylski's cleaned in-game reports](https://doi.org/10.17605/OSF.IO/WPEH6). These add new chronological pairing and modeling. The shared sample limits independence.
- [verify.py](verify.py), [verify_levels.py](verify_levels.py) and [verify_audiences.py](verify_audiences.py) cross-check joins, samples, subgroup counts and selected fitted metrics through separate calculations. They do not independently replicate the human experiments.
