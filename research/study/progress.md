# A consistent pattern can disappear on the next job

[Research brief](../README.md) · [Study index](README.md) · [Published plan](https://github.com/GigantHead/Playtest-Observatory/blob/aa5680b9b09e54f09d5870924fd80eb8d7ae61ab/research/study/progress-plan.md) · [Analysis](progress.py) · [Verification](verify_progress.py) · [Full results](progress_results.json)

**Study G · Human reports during real play.** A team has two earlier experiences per player. In both, some people reported more enjoyment early in the job and others reported more enjoyment late in the job. Does that distinguish their experience on a third, different job?

**Answer in this sample.** The share giving the later moment a higher rating on the third job was **48.7%** in the earlier group and **48.9%** in the later group. The estimated gap was 0.17 percentage points, with a participant bootstrap range of −11.3 to +11.9. The result leaves room for meaningful effects. The proposed grouping did not meet the test for predictive use.

This is our secondary analysis of [Vuorre et al.’s PowerWash Simulator research edition](https://pmc.ncbi.nlm.nih.gov/articles/PMC10499864/). The [original data](https://doi.org/10.17605/OSF.IO/WPEH6) include in-game reports of momentary enjoyment. No human played an Observatory demo for this study. The results concern the relationship between earlier and later ratings. They cannot say how someone would react to a proposed design change.

## Where the data went

Of 154,152 enjoyment prompts across 8,522 people, 139,730 were in career mode. Of these, 4,460 lacked a response. The remaining **135,270 ratings from 8,331 people** include 24,170 at the top of the 1,000-position scale. An endpoint can represent genuine enjoyment or a habit of using the scale. A top response leaves no room for an increase.

Within a job take the first rating below 40% level progress and the first subsequent rating at or above 60%. Use three distinct jobs in order with no overlap between their observation intervals. There were 5,550 people with one usable pair, 3,600 with two and **2,476 with three**. These are cumulative counts. In particular the design excludes people who stopped responding or moved on quickly.

Set the profile using the first two jobs only. In the early group both differences favor the early rating by at least 50 scale units. In the late group both favor the later rating by at least 50. The other 87.9% of people with three measured jobs had mixed signs, small differences or ties in their histories. The test of a lasting pattern can cover only a fraction of players.

| Earlier history | Two jobs | Three jobs | Tied on third | Later higher among unequal | Mean late minus early on third, including ties |
| --- | ---: | ---: | ---: | ---: | ---: |
| Both early | 249 | 161 | 5 | 76 / 156 | −1.74 |
| Both late | 207 | 139 | 4 | 66 / 135 | −5.77 |
| Mixed or small | 3,144 | 2,176 | 315 | 930 / 1,861 | −3.32 |

The first two groups had 138 out of 300 third-job differences within ±50 units. The mixed group had 424 early and 406 later maximum ratings on the third job, compared with nine and ten respectively across the first two groups. A rule requiring two large changes tends to select participants with room to move on the scale.

The 291 decisive participants in the two groups had 68 different ordered pairs of earlier jobs. Only 24 such pairs appeared in both groups. Of 24 distinct third jobs, 21 appeared in both groups. This motivates comparing against a predictor that knows what the person was playing.

## Testing the forecast

Each of five folds holds out whole people. One person contributes once. Use the other folds to estimate the share rating late play higher. The job-only estimate shrinks sparse counts toward the pooled training share. The localized model adds the history group for the same job, with ten prior observations at the job-only rate. The prediction sees neither third rating. Reversing the person's group gives a negative control. See the [design and thresholds](progress-plan.md).

| Predictor | Brier score ↓ | Accuracy ↑ |
| --- | ---: | ---: |
| 50% prediction | .25000 | 50.0% |
| Pooled training rate | .25164 | 47.4% |
| Earlier group | .25263 | 46.7% |
| Third job | .25134 | 55.3% |
| Third job and earlier group | .25028 | 56.4% |
| Third job with group reversed | .26040 | 50.5% |

Brier score measures squared error against a binary outcome. Rounding forecasts into a winner can increase accuracy while the probabilities remain worse than a fixed 50% forecast. The primary improvement over job alone was **.00105**, far short of the .01 target. The 95% range was **−.01483 to +.00936** after resampling people and refitting 2,000 times. It was −.00530 to +.00704 with held-out errors fixed. These describe sampling variation conditional on this study and split strategy. They do not account for a new game or a redesigned questionnaire.

- The localized Brier score improved from .24829 to .24542 in the early group but worsened from .25486 to .25590 in the late group. Weighting groups equally gave .25157 for job and .25066 for job plus group.
- The correct labels beat deliberately swapped labels on point estimate. In 358 of 5,000 shuffles of history labels within job, the gain over the job-only baseline was at least as large. The corrected tail fraction is .0718. Conditional exchangeability is an assumption.
- Withholding the entire third job as an outcome from the fitting data gave .25233 for the pooled estimate and .25464 for the group estimate. Jobs can still appear in player histories.
- The two groups had enough decisive participants and the swapped comparison favored the right labels. Four other requirements failed, including improvement in both groups. No deployment claim follows.

## How fragile is the comparison?

| One change to the primary test | Decisive people | Brier improvement over job alone |
| --- | ---: | ---: |
| None | 291 | +.00105 |
| First and last quarter | 163 | −.00709 |
| First and second half | 362 | −.00708 |
| Earlier minimum difference 1 | 972 | −.00428 |
| Earlier minimum difference 100 | 96 | +.00003 |
| Third difference at least 50 | 165 | −.00212 |

These are alternative analyses on overlapping samples. Requiring two earlier differences of at least 50 was a proposal, not an externally validated cutoff. Job order, breaks, fatigue, different equipment, progress, familiarity and prompt timing can all change ratings. The pattern could be transient, noisy or specific to certain tasks. This study does not distinguish those possibilities.

**For a playtest.** Keep preference for an activity separate from comfort at a particular moment. Record mixed evidence explicitly. When the research question concerns endings, compare alternative endings with equivalent lead-ins. Ask before the test about the kind of activity a person wants, and preserve their actual answer about which version they would play again. Test the grouping on a later experience before spending scarce testing time around it.

## Reproduce

From this directory with the [analysis environment](README.md#reproduce-the-calculations) installed, run the following.

```sh
python progress.py
python verify_progress.py
```

The scripts read only the compressed prompt-table entry by HTTP range, about 22 MB per invocation, verify the uncompressed SHA-256 and keep the table in memory. If range requests are unavailable, supply `--archive path/to/data.zip` to both commands with the [original OSF archive](https://osf.io/wpeh6/). An independent pandas implementation reconstructed the sample and verified every reported model's group and overall Brier scores, accuracy and mean forecast for all six definitions. It checked bootstrap weights against repeated rows. This verifies calculations on the same data.

**Source credit.** M. Vuorre, K. Magnusson, N. Johannes and A. K. Przybylski, [PowerWash Simulator dataset](https://doi.org/10.17605/OSF.IO/WPEH6). The [publishers describe the cleaned data as CC0](https://github.com/digital-wellbeing/pws-data/blob/f8ac4fbdb13c0efd8d14bb788ff3649cbcbb54f8/README.md). We derived new pairs, groups and out-of-sample tests. No game assets or participant records are distributed.
