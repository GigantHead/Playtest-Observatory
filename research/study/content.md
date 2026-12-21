# Would the same person enjoy another job of this kind?

[Research brief](../README.md) · [Study index](README.md) · [Plan before estimates](https://github.com/GigantHead/Playtest-Observatory/blob/dc0d4066549d1e099ac4fafbf3fd2fca731f3e5d/research/study/content-plan.md) · [Code](content.py) · [Second calculation](verify_content.py) · [Full results](content_results.json)

**Study H · Does content help?** Someone enjoyed cleaning two vehicles more, on average, than cleaning two locations in the same game. Will a different vehicle receive a higher enjoyment rating than a different location? We tested the same question for people who had rated locations more highly.

Across 596 players who met the earlier threshold and gave unequal later ratings, carrying forward the earlier category picked the higher later rating **48.3%** of the time. Adding the preference to a predictor that knew which jobs were compared and their order also failed the test. Changing the profile threshold, requiring both earlier pairs to agree and looking at larger target differences did not rescue the model.

These are new calculations on the [PowerWash Simulator research edition](https://pmc.ncbi.nlm.nih.gov/articles/PMC10499864/), using the **same data release** as [Study G](progress.md). These studies overlap. [Vuorre, Magnusson, Johannes and Przybylski's data](https://doi.org/10.17605/OSF.IO/WPEH6) include enjoyment reports during play. A difference in ratings is an imperfect proxy for a choice. Nobody was asked to decide between the paired activities in this analysis.

## Give each player one test

Use the first recorded, valid career enjoyment rating per included job. Group 16 jobs as vehicles and 14 as locations using the [fixed list](content-plan.md). Pair adjacent jobs from different categories, keeping the most recent if a category repeats. Clear the pair and start again. Take three disjoint pairs with different job identities. Use the mean of the first two vehicle-minus-location differences to define the profile. A gap of at least 50 native rating units in either direction qualifies. The roughly 1,000-unit scale is the one in the source. Average gaps below the cutoff in absolute size remain unresolved. Opposite signs can still qualify if one difference is large enough.

Of 8,322 players with an eligible job, 4,321 had a pair, 2,569 had two and 1,729 had at least three. The third pair is the test. For those who reach it, the first two pairs account for four reports from four other jobs, all observed before either test report.

| History | With two pairs | With three | Third tied | Vehicle rated higher on unequal third pairs | Mean vehicle minus location, including ties |
| --- | ---: | ---: | ---: | ---: | ---: |
| Location-leaning | 528 | 338 | 12 | 165 / 326 (50.6%) | +3.72 |
| Vehicle-leaning | 414 | 279 | 9 | 127 / 270 (47.0%) | −2.24 |
| Unresolved | 1,627 | 1,112 | 193 | 441 / 919 (48.0%) | −1.48 |

The difference in rates favoring a vehicle was −3.58 percentage points for the vehicle-leaning group compared with the location-leaning group. A participant bootstrap yielded a 95% range of **−11.8 to +4.4**. The direction alone cannot establish that people's preferences reversed. The primary analysis covers only 596 of the 8,322 potentially eligible players. The group with all six observations is selected for its play and reporting history.

## Score before choosing a story

Use five folds of whole people. Fit a ridge linear probability model with indicators for the two target jobs and a sign for order. Add the history group to test personalization. Predictions use neither later rating. The [plan](content-plan.md) specifies shrinkage, the reversal check and thresholds. Lower Brier score indicates lower squared error against which rating was higher.

| Forecast | Brier score ↓ | Accuracy ↑ |
| --- | ---: | ---: |
| Fixed 50% | .25000 | 50.0% |
| Training mean | .25002 | 51.0% |
| Training mean within profile | .24995 | 51.3% |
| Predict the earlier favorite category with certainty | .51678 | 48.3% |
| Jobs and order | .25198 | 50.0% |
| Jobs, order and earlier group | .25221 | 51.5% |
| Earlier group reversed | .25233 | 51.7% |
| Continuous historical difference in place of group | .25232 | 50.8% |
| Jobs, order and earlier rating habits | .25421 | 49.8% |

The primary gain was **−.00024**. The 95% range with 2,000 participant bootstrap refits was −.00330 to +.00222. Holding out-of-fold errors fixed over 5,000 resamples gave −.00143 to +.00100. The group model came nowhere near the prespecified +.01 improvement. Its point estimate improved slightly among location-leaning players and worsened among vehicle-leaning players. With equal group weight the Brier score went from .25164 to .25192.

The label shuffle kept the exact pair of target jobs and its order fixed. Of 69 distinct cells, 37 contained both groups, so 554 participants could exchange labels. In 663 of 2,000 shuffles the gain was at least as high as the observed gain. The corrected upper tail is .332. This is an exchangeability diagnostic. Job assignment and earlier reports were not randomized.

### Would the result survive new content?

Withhold all training outcomes involving either target job as well as the participant's entire fold. Each prediction retained at least 258 training people, median 365. The job-only model with order went from .25347 Brier to .25487 with the group included. Unseen identities have no fitted effect. The jobs might still appear in histories or in the player's previous experience. The test does not cover another title.

Including the identity and order of both earlier pairs as predictors gave .25832, then .25846 after adding group. In an extra diagnostic, access to the two target progress values and their squares gave .25272, then .25304. This last comparison uses information that might be unavailable at design time.

### Does order explain it?

| Later observation | People | Vehicle higher among location group | Vehicle higher among vehicle group | Brier gain |
| --- | ---: | ---: | ---: | ---: |
| Location on target pair | 257 | 69 / 130 | 57 / 127 | +.00072 |
| Vehicle on target pair | 339 | 96 / 196 | 70 / 143 | −.00096 |
| Location on second earlier pair | 160 | 45 / 86 | 40 / 74 | −.00130 |
| Vehicle on second earlier pair | 436 | 120 / 240 | 87 / 196 | +.00015 |

The first two rows split the sample one way. The last two split it another way. These are descriptive comparisons. The categories differ in content, exposure, equipment and how long someone is likely to be playing when asked.

| One change at a time | Decisive people | Gain over the context baseline |
| --- | ---: | ---: |
| Earlier cutoff 1 | 1,448 | −.00010 |
| Earlier cutoff 100 | 260 | −.00156 |
| Both previous differences in the same direction by at least 50 | 185 | −.00205 |
| Third difference at least 50 | 364 | −.00246 |
| Last rating per job, retrospective | 603 | −.00110 |

**Design implication.** Avoid inferring a person's permanent preferences from two contrasts. Ask which activity matters to them before play. Test two variations of the same activity with matched progress and equipment. Record a direct replay choice and the design reason separately. Preserve people who decline both. Reassess the group on a new level. These data offer no basis for dropping individual differences from playtesting.

## Reproduce

With the [analysis environment](README.md#reproduce-the-calculations) active, use these commands in this directory.

```sh
python content.py
python verify_content.py
```

Use `--archive path/to/data.zip` with both scripts if HTTP ranges are unavailable. The [data reader](progress.py) verifies the public table's checksum in memory. A separate implementation using pandas, independent pairing logic, and centered augmented least squares checked all six sets of sample counts, model scores and accuracies. This tests the calculations. Both implementations use the same published data and category list. Floating-point roundoff may differ across numerical libraries.

The [publishers designate the cleaned study data CC0](https://github.com/digital-wellbeing/pws-data/blob/f8ac4fbdb13c0efd8d14bb788ff3649cbcbb54f8/README.md). Only derived aggregate results are included.
