# H · Does an activity preference transfer?

Exploratory follow-up. We know [Study G](progress.md) and the distribution of job names and prompt order. This plan precedes measurement of the vehicle versus location association. G and H use the same [published human data](https://doi.org/10.17605/OSF.IO/WPEH6) and overlap in people. This is a different question in the same game, without independent external confirmation.

## Paired observations

Classify a limited set of career jobs **before** looking at their ratings. Use the last underscore-delimited component of the recorded job identity.

- Vehicles include VAN, DIRTBIKE, GOLFCART, VINTAGECAR, MOTORBIKESIDECAR, SUV, FIRETRUCK, RACINGCAR, PENNYFARTHING, CAMPERVAN, FIREHELICOPTER, PRIVATEJET, FROLICBOAT, MONSTERTRUCK, STUNTPLANE and FISHINGBOAT.
- Locations include BACKYARD, PLAYGROUND, BUNGALOW, DETACHEDHOUSE, SHOEHOUSE, SKATEPARK, STORYBOOKHOUSE, FIRESTATION, FRONT, TREEHOUSE, TEMPLE, SUBWAYWASHROOM, SUBWAYPLATFORM and SEATEMPLE.
- Omit ambiguous vehicles or structures, sculptures, tools and amusement rides. Appearance, job length and campaign order are entangled. This classification is a proposed comparison, not a validated preference dimension.

Use the first valid career enjoyment report per person per included job identity. Sort by time. For each person hold the most recent report from one category until a report from the other category arrives. A repeated category replaces the saved report. Pair the two, clear both slots and repeat. Keep the first three pairs. Each job can occur only once, and all four earlier reports precede either member of the third pair. These are convenient chronological comparisons between ratings, not simultaneous choices.

Let D = vehicle rating minus location rating in source units. Earlier profile is the mean D over pairs one and two. At least +50 is vehicle-leaning, at most −50 is location-leaning. Keep the middle as unresolved. The first two pairs can include a tie or differ in direction. The primary outcome is D > 0 on pair three among strictly unequal third pairs in the two named groups. Each person contributes one observation. Record ties, the middle group, the signed gap between groups and coverage after each selection.

## Forecasts

Use the five participant folds and measures of [Study G](progress-plan.md). Predictions do not use either response from the third pair. Context features include one indicator per vehicle job, one per location job, and a ±1 indication of which came later in the third pair. Report these forecasts.

1. Chance and the training mean with one prior count per side.
2. Group mean with the same prior and the signed-history rule that always chooses the earlier group’s preferred category.
3. **Context baseline.** Fit a ridge linear probability model with unpenalized intercept and penalty 10 on summed squared error. Use the above job and order features. Clip probabilities to [0,1].
4. **Localized.** Add a signed −1/+1 group indicator, with the same penalty. Report a negative control reversing that feature at prediction. Also compare the continuous history (mean D divided by 100, clipped to ±3) and a model with the average, range and last-minus-first of the four earlier ratings, divided by 100 and centered in the training fold, but no group.
5. **New content.** Separately exclude all training outcomes sharing either target job. Evaluate the context and group-augmented models on the same people, using a 50% fallback for empty training data. These exclusions do not extend to someone's earlier history. Report support.
6. **Within the same history.** Check if group assignment adds anything over a version using only which jobs were encountered and when, with earlier vehicle and location identities for each of the two pairs and their orders. Add the signed group and compare.

Primary difference is context Brier minus localized Brier. Keep participant weighting primary and equal weighting of groups secondary. Report participant bootstrap percentile intervals for the already-held-out forecast errors (5,000 draws) and refitted predictions (at least 1,000 participant resamples, all copies in one fold). To check whether profile labels carry more than target job mix, shuffle them within exact target job pairs and order and refit at least 2,000 times. Report how many labels can vary and the plus-one corrected upper-tail fraction. A weak shuffle test on few mixed cells is inconclusive.

Use the same six eligibility requirements as G, with an additional condition that the gain on unseen target content is positive. Report the simpler predictors even if they win. The fallback is “insufficient evidence for this grouping.” No claim of stable personality, new-title transfer, general fun measurement, superiority of one kind of task or a causal treatment effect.

## Sensitivity

Individually vary the absolute profile cutoff to 1 and 100, require consistent differences of 50 in each prior pair, require a third difference of at least 50, and repeat using the last report per job instead of the first (a deliberately retrospective selection). Compare directions by the order of the two target jobs and by which category was last in the second earlier pair. Keep the third rating's level progress unavailable to the primary forecasts. Check whether uneven progression could change the story with a diagnostic controlling for the two progress values and their squares. This uses extra information unavailable in prospective design. All exploratory comparisons must remain labeled.
