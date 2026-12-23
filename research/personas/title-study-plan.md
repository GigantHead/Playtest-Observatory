# What does a game's name tell us about the person picking it up?

Gigant Head · The Gauntlet · 23 December 2026

This is an exploratory design note. We read the [paper](https://journals.sagepub.com/doi/full/10.1177/15554120231182498), including the means in Table 2, the [authors’ methods and column labels](https://osf.io/ezt8r/), and the cleaned file metadata before choosing this test. We wrote this note before calculating sample-level joint distributions or prediction results. This is not an independent registration. Published differences in group means already suggest that title will help.

The [source project](https://osf.io/ezt8r/) by Daniel Possler, Rowan Daneels and Nicholas David Bowman provides the data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Gigant Head computed new groups, summaries and predictions. No individual responses are included here.

## A specific prediction

A person has a particular game in mind. Can the title and one answer about interest in practicing skills help us forecast how much social interaction and absorption matter **together** for this person? The target is a survey answer in the same recruitment setting. It is not a rating of the game, later behavior or experienced fun. Participants answered before release in September 2021. Each row represents an accepted response. We cannot verify the identity or uniqueness of a respondent across links. The game names match the historical survey labels.

* Verify the published cleaned file digest and its 894 rows. Use only game codes and numeric motive answers. No row data, identifiers or open responses go into the repository.
* Recreate three scales from the authors’ [analysis script](https://osf.io/download/ax2tm/). Use available items within a scale. Check title frequencies and the means and sample standard deviations against Table 2. Count missing items, missing outcomes and missing practice answers, retaining all usable prediction rows.
* On the 1–7 response scale, form three bands, below 3, 3 to below 5, and 5 or higher. Cross absorption (rows) with social interaction (columns). These include several motives each. The social scale includes comparison and competition. The practice item Q19_4 occurs in neither scale. Group it using the same cutoffs. This question is a possible design input. The study did not validate it as a separate scale.
* Also tabulate the two individual items on skill practice and story interest, in that order. These examples illustrate overlap and should not be used together with the scales for training or evaluation. Story interest is already in the absorption score. We will not use it as a predictor.

## Scoring and checks

Hold out each response once. Remove it from **all** counts used in its prediction. Compare all four forecasts for that same row.

1. Overall response frequencies.
2. Frequencies in the specified game's sample with 20 extra observations distributed like the overall sample.
3. Frequencies for the same practice band with 20 extra observations distributed like the overall sample.
4. Frequencies for that game and practice band with 20 extra observations distributed like the smoothed game estimate in step 2.

These extra observations are a smoothing weight, never counted as people. They let a smaller group borrow information from a larger group. Compute mean multiclass Brier loss as the sum of nine squared errors per response against the observed one-hot answer vector (range 0 to 2, smaller is better). Report each game, the response-weighted average, and the average with each title weighted equally. Compare both the change from the pooled baseline and the incremental value of the practice question after the title. Use delete-one jackknife standard errors for response-weighted differences, redoing the forecasts after each deletion. Any normal-approximation interval is conditional on independent rows from the same recruitment process. It cannot address the selection of titles or forums.

Check smoothing weights of 5 and 80, and bands separated at 4 and 6. Also report complete-item sensitivity if any scale items are missing. Avoid choosing the best-looking result after seeing these comparisons. Check every retained row against a separate, direct loop. An improvement here would support sampling local response mixtures. It does not establish that the next audience will match, that any card has been validated, or that a game feature caused enjoyment.
