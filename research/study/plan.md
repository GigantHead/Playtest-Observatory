# Analysis plan • 21 December 2026

These are secondary, exploratory analyses. The papers, their headline findings, file schemas and label totals were inspected before analysis. This plan precedes the fitted comparisons below. It is not a preregistration. Keep all findings, positive or negative. No human data from this application is available yet.

## A • Can we rank enjoyment across unfamiliar rules?

Use the Collins and colleagues open study. Target each game's unweighted mean after playing. Hold out all variants in one rule family at a time and repeat. The expected-fun human group is a comparator, never an input to the bot-only forecast. Compare the training mean, a board-size baseline, simple simulation features (match length, benefit of thinking, balance), available language-model predictions from the released data, and combinations. Test simulation length alone, random versus expert versus bounded play, and a control for whether a rank improves by combining simulations with model predictions. Treat individual models and ablations as exploratory. No tuning on reported scores. Skip any undocumented or absent features with an explanation.

Primary metric is mean absolute error, weighting games equally. Report rank and pairwise ordering as diagnostics. Compare within the same held-out family where possible. Break out how many predictions remain when we ask for larger predicted margins. Evaluate on actual mean ratings after play, with pre-play as an explicit secondary target. Include uncertainty and warn about small numbers of clusters, selected games, repeated participants and possible training-set contamination. No universal score.

## B • Can gameplay behavior locate moments worth checking?

Use Volden's COLTAG v1. Join survey opens to corresponding submissions by session and time, test row counts, use only actions strictly before the prompt, exclude survey UI activity, never use answers to predict themselves. Count a label if selected in either field. Name sessions accurately because IDs represent devices. Predict confusion (primary), engagement and frustration (secondary), plus boredom/neutral as sparse diagnostics. Track co-occurrence.

Compare training prevalence, time/progress only, gameplay telemetry only, combined features, and an optional prior-response history comparator. Hold out complete sessions. Compare mean squared probability error (Brier, lower is better), macro-averaged over sessions, and examine within-session prioritization of the highest-risk moments versus the session average. Report sensitivity with the two device IDs separated. Do not pool as independent players. Treat any link with the end survey as a secondary description, disclose missingness and avoid demographic inference. No causal or player-specific generalizations.

## Reproducibility

Use fixed preprocessing, small regularized models, group-level resampling and controls. Pin source revisions. No publication of raw participants, game assets, messages, secrets or game-specific studio content. Report exclusions, deviations and weak results.
