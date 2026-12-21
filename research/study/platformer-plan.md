# A sensitivity check for paired challenge preferences

This is an exploratory follow-up. Before inspecting the collection as a whole, we read the [platformer protocol](https://ped.institutedigitalgames.com/dataset-description/), the [codebooks accompanying the release](https://ped.institutedigitalgames.com/download/) and one example preference file. The example included identical answer vectors with different pair numbers. The website and codebooks also describe opposite directions for the rating scale. Both observations motivate checks before drawing any substantive lesson. This plan is a work log, without an independent preregistration or timestamp.

## Data and question

Use only the small preference CSV tables, treating a participant directory as one possible respondent. Never use the videos or demographic files. Record discrepancies with the paper. A numbered pair contains a first and second level, three ratings per level and three direct comparisons. Use a zero for a direct first-level choice, one for the second, two for equality, three for neither, and minus one for missing. Retain ties and neither in descriptive counts and exclude them from analyses that require a direction. Check ranges and missing rows. Use no inferred recoding of direct comparisons.

**Question.** If a player's first decisive comparison identifies the more challenging level as the more engaging one, will the same relationship appear in later decisions? Consider the converse as well. This is a diagnostic of within-person association. Challenge is reported after both levels and could be affected by enjoyment. This is neither a forecast about an unplayed level nor a measure of general enjoyment.

## Calculations

- For each domain compare unequal, complete rating pairs to the direct forced choice. Show both sign conventions. Use no convention-dependent rating in the main analysis.
- Count nine-field duplicated response vectors within files, separately from identical direct choices. A repeated answer can be legitimate. A run of exact matches can also reflect an export error. Record any overlapping sets of files. Do not infer independent participants from numbering alone.
- Find each person's first pair with decisive choices for both engagement and challenge. Use the relationship on that pair as a one-bit profile. Test on later decisive pairs. Score its mean accuracy within respondent, then give each respondent equal weight. Compare with always favoring the more challenging level, favoring the less challenging level and a label-blind majority from the other respondents' first eligible pairs. Give half credit for a tied training vote.
- Repeat after removing duplicate complete answer vectors within person, keeping first occurrences. Repeat after excluding every respondent with a duplicated complete vector. Repeat for engagement and frustration, labeling that secondary. If the number of eligible files collapses, report the collapse. Preserve inconclusive and negative results.
- For paired changes over the leave-one-person-out comparison, use percentile intervals from 5,000 resamples of the respondent-level score differences with frozen predictions. Treat these as sensitivity summaries. People in training folds are shared. The archive cannot guarantee independent identities.
- Report these results as a guardrail for calibrating playtest personas. A stable association does not show that raising difficulty causes enjoyment. A person's desired challenge and their ability are distinct.
