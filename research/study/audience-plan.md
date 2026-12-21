# Audience analysis plan

Written after checking the public data schema and missingness, before estimating these conditional results. The original secondary analysis uses the authors' filtered post-play game means. Their notebook excludes concentrated response patterns and removes the furthest floor(10% of remaining ratings) within each game. A person who disagrees with the center could still be a target customer. Repeat the key comparison without those exclusions.

## Individual differences

Use the 76 matched pairs who received the fun question. Keep all finite ratings. Verify totals against the published filtered aggregates. Describe disagreement between opponents on the ordering of games both played. Characterize scale use separately from ordering. Two people playing on opposite sides of a match can also disagree because of their outcome. Analyze orderings between variants with the same result within person and treat this as a sensitivity check.

## Can sparse examples improve an individual prediction?

Within each of eight assigned six-game sets, exclude the player's entire two-person arena from training, including the opponent. For each person, hide each possible pair of their rated games and use only their other ratings as examples. This is cross-sectional reconstruction. The release has no reliable play-order field for this test. There is no use of the target person's score for either held-out game. Compare with the mean of other arenas on each game (known-game, new audience member). Try a separate intercept adjustment and shrunk residual preferences for simulated length, balance, and reward for deliberation, alone and jointly. Keep all models. Use fixed penalties. If a model only improves the level of ratings and fails to improve pairwise rankings, call it a scale adjustment. Report results by game set and by pair of players, with uncertainty. Include a swapped-person negative control and test whether any advantage survives across completely different sets of games. Never call an inferred preference a self-reported motive.

## Prior to a targeted human study

The public data have no explicit desired-challenge label. Use agreement with a high versus low simulated reward for deliberation from an independent pair of anchors only as a provisional preference signal. Hold out the anchor ratings when evaluating the group's other decisions. Include an undecided band, denominators, and the full distribution. Do not convert a signal for strategic depth into a claim about precise execution, genre fans or a person's identity. Preserve disappointing findings.
