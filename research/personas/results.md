# The players inside a player profile

**The Gauntlet** · Gigant Head · Player studies · 23 December 2026

[Deck](README.md) · [Community findings](six.md) · [Using the numbers](sampling.md) · [Reproduce these results](reproduce.md)

A runner practicing a shortcut and a runner protecting the last timed attempt can be the same person. Model two different kinds of variation. **People bring different preferences to the same decision. A person can change approach as the situation changes.** A third distinction matters for testing. Skilled play, expressed engagement and a preference for one build over another are different observations.

We tested pieces of this idea with five published data inputs. The calculations here are new secondary analyses. No one in the studies evaluated these portraits, played our bots or chose between your builds. Each study uses its own sample and outcome. No data sets are linked at the person level.

| Design question | Useful result in the data | Consequence for a test |
| --- | --- | --- |
| Should a group be assigned one set of stats? | Action interest overlapped with both planning and challenge in different combinations. | Retain observed combinations. Test unusual ones separately. |
| Does the game matter? | Knowing the title reduced error on reported motives. One practice question helped further on average. | Define the audience before play. Ask something specific about that session. |
| Does a good difficulty match tell us enough? | Reports of mastery separated two groups that both gave lower fit ratings. | Ask about capability and legibility as well as difficulty. |
| Can we tell engagement from inputs alone? | Simple game events revealed considerably less than the same events plus previous answers. | Test whether a cheap history of feedback earns its place on a new title. |
| Would three questions work? | Where we placed them mattered differently for later engagement and the end rating. | Pick the outcome first. Check the cost of interruptions. |

## 1. Broad interests overlap

[Tondello and colleagues](https://osf.io/au863/) published two surveys with 188 and 332 responses. We analyzed them separately. See the [question map and pre-analysis decisions](method-plan.md). The scale cutoffs below are deliberately simple design choices. They do not define who is a fan.

### Action can involve planning

Of the 332 in 2018, 180 rated action elements at least 75 on the 0–100 scale. Within those 180 we crossed their challenge and strategic management scores. A below-cutoff response can still be favorable.

| Challenge ↓ / Strategy → | Below 50 | 50 to <75 | 75 or more | Total |
| --- | ---: | ---: | ---: | ---: |
| Below 50 | 7 | 8 | 10 | 25 |
| 50 to <75 | 8 | 23 | 46 | 77 |
| 75 or more | 9 | 28 | 41 | 78 |
| Total | 24 | 59 | 97 | 180 |

There were 97 people high on strategy, 78 high on challenge and 41 high on both. Another 46 combined high strategy with middle challenge. An arena test limited to people who also prefer high challenge would leave out those 46. The table does not measure how often a Call of Duty player rushes or holds an angle.

### What independence would miss in an RPG

In 2017, 149 of 188 gave RPG elements a score of at least 75. Of these, 87 were high on progression, 78 on virtual goods and **56 on both**. Multiplying the two marginal proportions predicts 87 × 78 / 149 = 45.54. Sampling from the individual dimensions independently would lose part of the overlap. The complete nine-cell difference is 14.29 percentage points of probability mass. With the anchor at 65, the high–high pair is 58 of 175. With it at 85, it is 43 of 96.

The [original taxonomy](https://www.gamefulbits.com/wp-content/uploads/2017/09/2017-A-Framework-and-Taxonomy-of-Videogame-Playing-Preferences.pdf) gives the progression component relatively modest internal consistency (α = .555). Progression bundles several features. The public file gives only the component score. It cannot estimate preference for growing automatically versus choosing a branch. Use [Hem’s three-way question](profiles/04-outfitter.md) instead of assigning those 56 people to a skill tree.

### Which combinations transfer?

For three sets of concepts found in both files, we tried to predict the later 3 × 3 table from the earlier joint distribution and from the product of the earlier margins. The distance is half the absolute difference summed over all cells. Lower is better.

| Case for comparison | Earlier n | Later n | Keep pairs | Multiply margins |
| --- | ---: | ---: | ---: | ---: |
| Alchemist | 84 | 134 | 27.56 pp | 27.90 pp |
| Optimizer | 62 | 162 | 23.42 pp | 23.12 pp |
| Instigator | 36 | 180 | 17.78 pp | 16.11 pp |

The joint version did better once and worse twice. All three differences between methods were below two points, while the distances to the later sample were substantial. This is a warning against borrowing last year’s weights. Different questionnaires, samples and time periods can all matter. The labels are memory aids. The 24 broad comparisons are overlapping questions, not 24 disjoint player groups. The [aggregate file](survey.js) contains 81 tables across the three cutoffs, all checked against a second implementation.

## 2. The title and one question

[Possler, Daneels and Bowman](https://journals.sagepub.com/doi/full/10.1177/15554120231182498) surveyed fans before five releases. We used [894 responses collected in September 2021](https://osf.io/ezt8r/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), recoding scores and computing new predictions. The title names below follow the historical survey. **These are prospective motives.** No one was giving a score for enjoyment after release. See the [study plan](title-study-plan.md).

Of 135 people anticipating Far Cry 6, 74 rated both practicing their skills and enjoying the story at least 5 out of 7. Another 39 rated story that highly but gave practice a lower score. Treating the two interests as opposites would miss the majority who rated both highly.

Our harder question was whether we could predict a *different* pair of outcomes. We held out each response in turn and predicted its joint three-by-three combination of absorption and social interaction. Social interaction includes comparison and competition. We used neither of those outcomes to build the practice item. The story item is part of absorption and was never a predictor.

| Game or weighting | n | Pooled | Title | Practice | Both |
| --- | ---: | ---: | ---: | ---: | ---: |
| Far Cry 6 | 135 | 0.8992 | 0.7635 | 0.8088 | 0.7026 |
| Final Fantasy XVI | 159 | 0.5587 | 0.5599 | 0.5206 | 0.5289 |
| Forza Horizon 5 | 46 | 1.1174 | 0.6778 | 0.9016 | 0.5901 |
| Mass Effect 5 | 114 | 0.5783 | 0.5683 | 0.5327 | 0.5307 |
| Zelda BOTW II | 440 | 0.4798 | 0.4542 | 0.4707 | 0.4406 |
| All responses | 894 | 0.6025 | 0.5458 | 0.5607 | 0.5150 |
| Equal weight per title | 5 titles | 0.7267 | 0.6047 | 0.6469 | 0.5586 |

Each number is an average multiclass Brier loss. Sum the squared probability mistakes over nine possible answers, then average over responses. The score ranges from 0 to 2, lower is better. Exclude each held-out row from every estimate, including the base rate. Smaller groups borrow a weight of 20 observations from their parent estimates. This weight does not create people.

**Title alone reduced response-weighted error by 9.4%. Title plus the practice question reduced it by 14.5% against pooling.** For Final Fantasy XVI, title alone was slightly worse than pooling, and practice alone did best. The answers and title all came from the same sitting. This evaluates held-out answers in the same communities, with the scale definitions already known. It does not predict new games.

| Reduction in loss | Difference | Jackknife SE | Approx. 95% limits |
| --- | ---: | ---: | ---: |
| Pooled minus title | 0.0568 | 0.0085 | 0.0401 to 0.0734 |
| Pooled minus practice | 0.0418 | 0.0062 | 0.0296 to 0.0540 |
| Pooled minus both | 0.0875 | 0.0101 | 0.0678 to 0.1072 |
| Title minus both | 0.0307 | 0.0053 | 0.0203 to 0.0411 |

The delete-one jackknife repeats the forecast calculation. These approximate intervals assume independent responses from the same recruitment process. They do not account for how the five titles and forums were chosen. We cannot verify unique people across survey links.

| Score cutoffs | Smoothing | Rows | Pooled | Both | Relative reduction |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3 and 5 | 20 | 894 | 0.6025 | 0.5150 | 14.5% |
| 3 and 5 | 5 | 894 | 0.6025 | 0.5132 | 14.8% |
| 3 and 5 | 80 | 894 | 0.6025 | 0.5267 | 12.6% |
| 4 and 6 | 20 | 894 | 0.6546 | 0.5898 | 9.9% |
| 4 and 6 | 5 | 894 | 0.6546 | 0.5890 | 10.0% |
| 4 and 6 | 80 | 894 | 0.6546 | 0.5991 | 8.5% |
| 3 and 5 | 20 | 875 | 0.5942 | 0.5081 | 14.5% |

The final row uses complete outcomes. Nineteen answers were missing across the two outcome scales. All 894 had usable averages and the practice and story answers. Twenty-eight of 30 summary statistics matched Table 2 at one decimal directly. Two social summaries give a different result under single versus two-stage rounding, the Zelda mean of about 2.1484 and the Final Fantasy XVI standard deviation of about 1.6450. Rounding first to hundredths and then to tenths is consistent with the table. That cannot establish what caused the difference. We kept unrounded scores. [Aggregates and all checks](titles.js).

## 3. Feeling capable and enjoying the game

[Perrig, Scharowski, Brühlmann, von Felten and Aeschbach (2024)](https://doi.org/10.1145/3613904.3642270) studied the [Player Experience Inventory](https://playerexperienceinventory.org/instrument). We computed new measures from the [Item Response Warehouse table v85_0](https://itemresponsewarehouse.org/tables/fivpei_perrig_2023_pxi/), standardized from [their public study](https://osf.io/8xuhr/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The warehouse table has 1,551 complete sets of 33 answers. The paper reports 1,518 screened responses after excluding 33. The warehouse columns lack the exclusion flags. **Our results describe the unscreened table.** The paper's rounded means all fall within the feasible ranges of remaining means after deleting 33, considered one scale at a time. This cannot establish that one table is a subset of the other. [Analysis plan and deletion check](experience-plan.md).

We subtracted four from the 1–7 codes. Every scale averages three items. “High” here means at least +2 on the resulting −3 to +3 scale. A lower score can still be positive. Fit refers to whether difficulty felt appropriate. Mastery refers to capability. The outcome is the average of the three companion enjoyment questions.

| Group with first / second score | High enjoyment | Share | Any 33 deletions |
| --- | ---: | ---: | ---: |
| Fit < +2 / Mastery < +2 | 330 of 497 | 66.4% | 64.0% to 71.1% |
| Fit < +2 / Mastery ≥ +2 | 265 of 284 | 93.3% | 92.4% to 100.0% |
| Fit ≥ +2 / Mastery < +2 | 237 of 265 | 89.4% | 87.9% to 100.0% |
| Fit ≥ +2 / Mastery ≥ +2 | 490 of 505 | 97.0% | 96.8% to 100.0% |
| Autonomy < +2 / Curiosity < +2 | 278 of 455 | 61.1% | 58.1% to 65.9% |
| Autonomy < +2 / Curiosity ≥ +2 | 246 of 262 | 93.9% | 93.0% to 100.0% |
| Autonomy ≥ +2 / Curiosity < +2 | 185 of 215 | 86.0% | 83.5% to 100.0% |
| Autonomy ≥ +2 / Curiosity ≥ +2 | 613 of 619 | 99.0% | 99.0% to 100.0% |

Both pairs describe the same respondents. The last column asks how far each rate could move under any allocation of 33 removals, **if** the samples are nested. These are separate worst-case ranges, not confidence intervals. In particular the first two remain apart. The study cannot tell us whether winning, understanding the control, being familiar with the game or something else contributed to feeling capable.

| Held-out outcome | Overall rate | First score | Both scores |
| --- | ---: | ---: | ---: |
| Fit and Mastery | 0.1260 | 0.1164 | 0.1043 |
| Autonomy and Curiosity | 0.1260 | 0.1055 | 0.0955 |

Binary Brier loss, with each response held out once. The two prediction inputs use three bands with cutoffs +1 and +2 and a smoothing weight of 20. The 0.1043 value for fit and mastery reflects contemporaneous questionnaire links. People recalled a recent or memorable game and gave unusually high scores. In particular 608 of 1,551 gave the maximum enjoyment score. Ratings came from one sitting, which can inflate agreement. This is no substitute for predicting from logs. [All ten dimensions, cutoffs, distributions and sensitivity checks](experience.js).

## 4. What if we have live game events?

In [Volden, Jarma Montoya, Burelli and Scirea's COLTAG study](https://arxiv.org/abs/2507.03391), people tried an unfamiliar puzzle game in a supervised setting. They could choose one or two descriptions of their experience. We linked their reports to actions *before the prompt* in memory and held out one session at a time. These are new analyses of [Thomas Volden's v1 archive](https://zenodo.org/records/17723526), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [full session plan](session-plan.md).

**A label can change within the same session.** Among 747 reports, 307 contained two feelings. Confusion and engagement appeared together 97 times across 25 sessions. Engagement and frustration appeared together 28 times across 13. Even an apparently negative label can coexist with continued interest. These are two selections covering the same interval, which need not mean both occurred at the exact same instant.

| Word | Reports | Sessions selecting it | Sessions changing | Off → on | On → off |
| --- | ---: | ---: | ---: | ---: | ---: |
| Boredom | 30 | 13 | 13 | 23 | 21 |
| Confusion | 400 | 39 | 39 | 92 | 113 |
| Engagement | 301 | 36 | 35 | 91 | 81 |
| Frustration | 144 | 28 | 28 | 69 | 64 |
| Neutral | 179 | 34 | 33 | 70 | 78 |

The last two columns count adjacent pairs of reports within sessions. “Off” means the word was unselected. Each transition row has 707 possible pairs. The 40 sessions range from 9 to 37 reports. They are the units used to split the data. The user field has just two distinct values. It cannot distinguish 40 participants.

**Two data checks mattered.** Removing “neutral” only when another word was also selected reproduces all eleven published Table I rows, including session counts. We retain the full answer pairs for analysis. The paper describes a minute between prompts. For all 747 reports we found a submission marker at the matching timestamp. From the previous submission to the next opening, 631 of 707 intervals were 30 seconds. The rest bring the range to 29–36 seconds. We use report steps. We do not infer the cause of that discrepancy.

### Estimate the answer just before seeing it

The model can see the stretch of play that just finished. The log baseline uses the report index and counts of presses, successful and failed interactions, and successful and failed plans. We omit events on the timestamp boundaries. This protects against mistakenly counting the clicks used to answer the question. Three binary labels are modeled separately. A single report can contribute to two labels.

| Input | Engagement | Confusion | Frustration |
| --- | ---: | ---: | ---: |
| Mean only | 0.2503 | 0.2535 | 0.1650 |
| Report index | 0.2475 | 0.2468 | 0.1663 |
| Game log incl. index | 0.2443 | 0.2436 | 0.1669 |
| Log + first three answers | 0.2183 | 0.2292 | 0.1683 |
| Log + previous answer | 0.1831 | 0.2045 | 0.1386 |
| Log + previous and running mean | 0.1611 | 0.1928 | 0.1349 |
| History + index, without events | 0.1627 | 0.1964 | 0.1346 |

Binary Brier loss, lower is better. These 627 targets start at report four. Each session has equal influence. Prior answers from the held-out session are predictors only where stated. The training observations, weights and feature scales exclude the entire held-out session. All comparisons at this step use the same targets. We used penalized linear models and clipped probabilities. The primary penalty was 0.05. [Full results](session.js).

| Adding recent and cumulative answers to game events | Less error on average | Helped / hurt | Middle half of session gains |
| --- | ---: | ---: | ---: |
| Engagement | 34.1% | 32 / 8 | 0.0140 to 0.1332 |
| Confusion | 20.9% | 26 / 14 | -0.0130 to 0.0973 |
| Frustration | 19.2% | 29 / 11 | -0.0039 to 0.0425 |

**Recognizing engagement improved by 34.1% against this simple log model.** Relative improvement ranged from 33.5% to 34.1% over the penalty checks. The model with history and time alone came close. For frustration it slightly beat history with events. A fixed profile from the first three answers helped engagement, but made frustration predictions a little worse. A bot cannot replace a player's reports with its own invented labels and inherit that accuracy.

There is little evidence here for a specific type of intelligence in an agent. Some of the gain could reflect repeated answers, stable response habits or a lingering game state. A richer log could help. This is an unusually small, interruptive study, and its fitted models share training sessions. We do not treat the reports as independent tests.

### How about the rating at the end?

Only 32 sessions have the MiniPXI enjoyment item. The authors describe a logging problem. We used the observed −3 to +3 rating without filling in the eight missing outcomes. Activity uses the whole available play history after the first prompt. Report features use the proportion of reports with each of the three words. No other MiniPXI item enters.

| Inputs across the session | Mean absolute miss | Mean squared miss |
| --- | ---: | ---: |
| Mean only | 1.3548 | 2.3809 |
| Game activity | 1.4241 | 2.9872 |
| Report fractions | 1.1374 | 1.7940 |
| Activity plus reports | 1.1250 | 1.8025 |

Game activity alone did worse than guessing the other sessions’ mean. The combination gave a slightly smaller absolute miss than reports alone but a slightly larger squared miss. Each method still missed by more than a rating point on average. These 32 people provide a reality check on treating clicks, successes or difficulty as direct readings of enjoyment.

## 5. A three-question budget

After seeing those results, we specified a [follow-up on the same sessions](sparse-plan.md). Suppose an analyst gets only three replies. Should they be collected together or spread apart? We masked all other answers, kept the same activity features, retrained and scored only from report eight on. No one in the original study was spared any interruptions.

| Available answers + game log | Engagement | Confusion | Frustration |
| --- | ---: | ---: | ---: |
| No answers | 0.2564 | 0.2408 | 0.1638 |
| Opening · 1, 2, 3 | 0.2307 | 0.2329 | 0.1657 |
| Spaced · 1, 4, 7 | 0.2122 | 0.2348 | 0.1598 |
| Recent · 5, 6, 7 | 0.2220 | 0.2176 | 0.1571 |
| First alone | 0.2373 | 0.2432 | 0.1639 |
| Seventh alone | 0.2470 | 0.2302 | 0.1676 |
| Updated throughout | 0.1595 | 0.1959 | 0.1226 |

These models use 467 targets from 40 sessions. The spaced set beat the opening set for engagement in 26 sessions and lost in 14. It beat the recent set in 20 and lost in 20. Recent answers did better on average for confusion and frustration. Scoring again at step 11 and later left 348 reports in 36 sessions. The ordering of the three engagement estimates persisted, with errors of 0.2448, 0.2301 and 0.2412 in table order. This last comparison drops short sessions.

| Inputs through step 7, predicting final enjoyment | Mean absolute miss | Mean squared miss |
| --- | ---: | ---: |
| Mean only | 1.3548 | 2.3809 |
| Activity through step 7 | 1.3802 | 2.6327 |
| Opening reports | 1.0958 | 1.7980 |
| Spaced reports | 1.2195 | 2.0901 |
| Recent reports | 1.3438 | 2.4502 |

The ranking changed for the final enjoyment item. The opening answers did best here. For these forecasts we used only the three report proportions or the five activity averages, never the end survey itself as an input. The sample is small and no optimal prompting schedule follows. [Rescoring and full sensitivity checks](sparse.js).

## A decision for the next game

For a puzzle audience, first ask what the player hopes to discover for themselves. Log progress, abandoned ideas and opportunities to ask for help. Compare an optional directional clue with a worked step. Ask whether someone wants more time on the problem and, separately, whether they enjoyed it. Give a new puzzle requiring the same principle to see what carries over. Count discoveries, preferences and exits separately.

Before building a predictor for a new title, decide which error would change the design. Keep whole players and whole levels out of training. Include fixed, per-audience and history-aware baselines. Retain the “unsure” option. Report errors within each intended audience and the plausible cost of missing a smaller group. If the local model fails against the simpler one, keep its claims narrow. It can still help find states worth watching.
