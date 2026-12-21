# Can identical audience summaries imply opposite design changes?

The Sky Relay example at seed 127 exposed a problem. The default high-precision, high-planning newcomer near the middle of its ranges got more crystals on the faster course. Across all 100 eligible combinations, 28 got more on the original, eight on the faster flight and 64 tied. We inspected the example and its one-step changes while developing the interface. This plan sets a separate prospective simulation test before examining the courses below. It makes no claim about real player prevalence or enjoyment.

## Fixed design

Use 128 new course seeds, `1510000001 + 100003 × i` for i from 0 through 127. Check disjointness against the earlier training and evaluation schedules. Keep the same course and the same skill across comparisons. Test the local trajectory search policy, Audience behavior, six gates or 25 seconds, original A against faster B. Set the two unused inputs to 50. For every combination use the sign of crystals on B minus crystals on A. More crystals is a hypothetical design goal. A tie is zero. More time at speed can change exposure.

Focus on newcomers with high precision and high planning interests. Compare both high (75 or 100) and low (0 or 25) planning ranges with the same high precision interest (75 or 100). Discovery and retry each take 0, 25, 50, 75 or 100. Each range contains exactly 100 settings. Report all six combinations of planning group and control skill separately. Treat settings as possibilities with no assertion of equal prevalence in any real group.

## Same summaries, different joint membership

Enumerate boxes on the four preference axes inside one range. Choose two distinct values on each of k varying axes and one value on every other axis. Split the corners by parity of the number of upper values. Each half becomes an artificial audience, equally weighting its members. Every table involving up to k − 1 traits must match between the halves. Flipping any omitted varying axis pairs the members without changing the included traits.

| Varying axes k | Members per half | Identical summaries guaranteed | Boxes per range |
| --- | ---: | --- | ---: |
| 2 | 2 | All one-trait histograms | 825 |
| 3 | 4 | All one- and two-trait tables | 500 |
| 4 | 8 | Every table through three traits | 100 |

A half favors B if its total vote is positive, A if negative and neither if zero. A reversal requires **strictly opposite** signs. Separately count unanimous reversals, requiring every setting of each half to favor its own version with no ties. Count how many tested boxes reverse and how many seeds admit at least one. The primary endpoint is the latter count at k = 3 for high-planning newcomers. The existence of even one verified pair disproves sufficiency of the corresponding summaries in this model. Report failures and all denominators. The extensive search makes existence easier. Neither boxes nor corners are independent trials. Do not extrapolate the share of seeds to a population of games.

Also report how often a seed has opposing choices anywhere within a group, including across a single adjacent interest step. Tabulate total ties. Confirm no reversals with A vs A on the first seed and no parity difference in an additive artificial response before taking its sign. Verify every reported witness against exact integer outcomes and matching tables.

## Transfer check

Use 64 disjoint pairs of consecutive seeds (0 and 1, 2 and 3, and so on). On the first seed, choose the first reversing box at each k in increasing numeric lexicographic order of its lower corner and then its upper corner. Score that exact pair of halves on the second course without searching again. Count the same strict reversal, flipped reversal, two nonzero signs agreeing and any zero half. Keep the number without an eligible first course. A useful lead for these simulations would reproduce the same strict reversal in at least half the eligible pairs, with at least 20 eligible pairs. This is a design threshold. Report clearly if missed. A hand-picked example is evidence about one seed unless it travels.

We will save an inspectable witness and aggregate counts, provide code to regenerate the cases, and keep the study independent of any participant response files.
