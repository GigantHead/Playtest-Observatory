# How much variation can we actually support?

Gigant Head · The Gauntlet · 23 December 2026

This is a design note for an exploratory secondary analysis. We chose these comparisons after reading community discussions, inspecting the published file structures and earlier studies of some of the same people. This is neither a registration nor independent confirmation. The cards are creative design tools. Nothing in these files classifies a respondent as a card.

## What we will measure

Use only the numeric summary columns listed in [design.json](design.json) from two [public survey files](https://osf.io/au863/). Keep person-level data in memory only. Read the [2017 taxonomy](https://www.gamefulbits.com/wp-content/uploads/2017/09/2017-A-Framework-and-Taxonomy-of-Videogame-Playing-Preferences.pdf), [traits study](https://www.gamefulbits.com/wp-content/uploads/2019/08/2019-Player-Characteristics-and-Video-Game-Preferences.pdf) and codebooks before interpreting column names. A 2017 design-element mean x is mapped from 1–5 to 100 × (x − 1) / 4. Use 2018 scores as provided. Validate file digests, input sizes, bounds, denominators and totals. Use the printed numeric values, including exact ties. Do not combine the samples.

Each row below defines a broad comparison sample by the first dimension. With the anchor at least 75 on a 0–100 scale, ask how the other two reported interests occur **together in the same respondents**. Repeat with anchor thresholds 65 and 85. These cutoffs are design choices. They are neither sample percentiles nor probabilities. The other two scores keep the same bins throughout, [0,50), [50,75), [75,100]. Retain the nine observed counts in row-major order with A on rows and B on columns, including zeros, plus their margins and score quartiles (linear interpolation on rank (n−1)p). A lower score means only a lower response on that measure.

| Card | Survey | Anchor | A | B |
| --- | --- | --- | --- | --- |
| 1 · speedrunner | 2018 | Challenge | Goal pursuit | Puzzles |
| 2 · duelist | 2018 | Challenge | Action elements | Narrative |
| 3 · alchemist | 2018 | Virtual goods | Strategic management | Action elements |
| 4 · outfitter | 2017 | RPG elements | Progression | Virtual goods |
| 5 · strategist | 2018 | Strategic management | Abstract controls | Action elements |
| 6 · hotshot | 2018 | Action elements | Challenge | Strategic management |
| 7 · pathfinder | 2018 | Aesthetics | Goal pursuit | Puzzles |
| 8 · lorekeeper | 2018 | Narrative | Aesthetics | Goal pursuit |
| 9 · roleplayer | 2018 | RPG elements | Narrative | Social play |
| 10 · completionist | 2018 | Goal pursuit | Virtual goods | Challenge |
| 11 · builder | 2018 | Simulation | Aesthetics | Strategic management |
| 12 · optimizer | 2018 | Strategic management | Puzzles | Virtual goods |
| 13 · rival | 2018 | Multiplayer | Challenge | Competitive community |
| 14 · lifeline | 2018 | Social play | Multiplayer | Strategic management |
| 15 · host | 2018 | Social play | Casual sessions | Competitive community |
| 16 · caretaker | 2018 | Casual sessions | Simulation | Goal pursuit |
| 17 · solver | 2018 | Puzzles | Goal pursuit | Challenge |
| 18 · thrill-seeker | 2018 | Aesthetics | Narrative | Challenge |
| 19 · virtuoso | 2018 | Artistic movement | Challenge | Goal pursuit |
| 20 · instigator | 2018 | Action elements | Puzzles | Simulation |
| 21 · ghost | 2018 | Challenge | Puzzles | Action elements |
| 22 · survivor | 2018 | Simulation | Virtual goods | Challenge |
| 23 · driver | 2018 | Action elements | Sports and cards | Challenge |
| 24 · coach | 2018 | Sports and cards | Strategic management | RPG elements |

We added the last four research questions after the first 20 sets were calculated. The sports component also includes card games. It does not identify drivers, sports fans or managers. The simulation score cannot stand in for enjoyment of survival mechanics. Stealth does not have a direct measure.

The old column called `Score_Action` represents challenge orientation. `Score_AG` covers action design elements. Abstract interaction covers a bundle of conventions including overhead views. Competitive community includes more than ranked competition. Progression combines authored growth, trees and power. The 2018 survey lacks that component. Artistic movement also covers activities beyond rhythm. The weakly matched cases such as horror, experimentation and speedrunning are especially important negative boundaries. None is a measured genre community.

## Checks against a convenient but fragile model

Within each anchor group, compare its joint table to multiplying the observed row and column proportions. Report half the sum of absolute cell probability differences (total variation), the smallest proportion one would have to move among cells to reconcile the two tables. Also show a nominal 95% Wilson interval for the high–high share, conditional on an independent sampling model. This illustrates small denominators. It cannot correct who opted in. Compare all 24 settings, including poor matches. Flag small cells and unstable cutoffs. Never interpret an empty cell as impossibility.

For cards 03, 12 and 20 the three dimensions exist in both years. Repeat the full exercise in 2017. At 75 compare the distance of the earlier joint table to the later one with the distance of an independence model fitted to the earlier margins to that same later target. Show worse fits too. Different measures, recruitment and calendar time limit transfer. No population prevalence, predictiveness for a specific title, causality or human enjoyment follows from this exercise.

## Which numbers can drive a panel?

Keep separate the designed branches on a card, a vote on a named question, a broad survey cross-tab and counts supplied for the target game. Never multiply them. Never convert answers to a different question into frequencies, assign forum upvotes as weights, or pool several forums. Require mutually exclusive vote counts that reconcile to the displayed total. One explicitly labeled exception, SpaceSector, gives all three counts in the author’s report. We use their sum of 97 and have no independent displayed total for that poll. Record scope and caveats. Copy no posts, usernames or respondent rows. A coverage panel deliberately gives all branches time. A weighted panel preserves one stated distribution. Identical-profile repeat seeds change testing conditions without manufacturing more respondents. Evaluate allocations with small, sparse and large examples and match profiles across builds.
