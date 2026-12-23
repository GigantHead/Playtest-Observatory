# From player cards to a test population

[Player cards](README.md) · [Six worked cases](six.md) · [Evidence and limits](results.md) · [Export examples](examples.mjs)

Start by writing a sentence you could get wrong.

> First-time solo players who want to experiment with equipment will choose the branch more often when they know they can reverse it.

That defines a group, a decision and a change. It still needs a game, platform, opportunity, time budget and comparison. It makes no claim about every RPG player.

## 1. Choose the unit

Use **one eligible person making one decision in one context** for a local share. Record secondary motives separately. The same person may contribute to separate studies, which does not make the studies independent. Sample households or groups together if that is how they play. Keep shared sessions, accounts, repeated visits and multiple characters from inflating the denominator.

| Dimension | What can vary | How to keep it honest |
| --- | --- | --- |
| Motive | Mastery, discovery, self-expression, connection, planning | Ask what they came for today. Permit multiple motives and an unlisted one. |
| Approach | Three candidate choices on a card | Use the player's own first action if possible. A winning strategy may differ from a preferred one. |
| Constraint | Practice budget, available time, attempts, tolerated cost | Ask or observe together with the approach. Do not assume their statistical independence. |
| Skill and access | Familiarity, input precision, language, assist settings, sensory needs | Set independently of the character’s identity. Match the real setup. Never equate assistance with low skill. |
| Within-session change | A missed opportunity, a new teammate, an approaching deadline | Record an earlier and later choice together. Keep stable people as well as switchers. |
| QA duty | Check an input, exploit a legal shortcut, revisit an unlock | Assign it explicitly. Do not use tester effort as evidence of preference. |

## 2. Match the evidence to the claim

The offline guide has eight starting points. All can generate a reproducible list of A/B pairs. Each line is one start shared by the two builds.

| Starting point | Source of the weights | Interpretation |
| --- | --- | --- |
| One card | 3 approaches × 3 settings, equal | Designed coverage for one motive |
| All cards | 24 × 9, equal | Broad coverage, including unlikely combinations |
| Count local responses | Two questions, one action and one setting | Intended choices in your recruited group |
| Change the situation | Ask once, change a detail, ask again | Intended first and second action from the same person |
| Your joint counts | One or more locally supplied grids | Label the sample or the assumptions. Keep one primary cell per person for this decision. |
| Community poll | One named question and snapshot | Replay the answers exactly as framed. Some concern spectators, controls or claimed ability. |
| Survey | Two co-occurring interest bands in a defined subgroup | Preserve their joint score distribution. The answer does not specify a controller. |
| Five games | A pre-release sample for one title and question pair | Motivation at that time, with those respondents |

An audience estimate requires a recruitment frame. One hundred people who voluntarily visited a boss forum can be informative for that community. They do not stand in for one hundred first-time players arriving from a storefront. If the actual mix is unknown, present several labeled scenarios side by side. Do not pool convenience samples into a more impressive number. Never weight a post by its replies or upvotes.

### The 1,000-profile example

A [Souls poll](https://www.resetera.com/threads/how-good-are-you-at-soulsbourne-games.953850/) offered six mutually exclusive descriptions. These are self-selected answers from an indexed snapshot.

| Answer, paraphrased | Votes | Expected slots | Allocated |
| --- | ---: | ---: | ---: |
| Could clear bosses at level 1 without hits | 9 | 17.11 | 17 |
| Could finish most at level 1 | 25 | 47.53 | 48 |
| Solo, recommended build | 33 | 62.74 | 63 |
| Solo, own build | 169 | 321.29 | 321 |
| Use help, recommended build | 59 | 112.17 | 112 |
| Use help, own build | 231 | 439.16 | 439 |

The first two answers cover 34 ability claims. Among the remaining 492, 231 described help with a build outside the named meta. Preserve that pairing. The share using help among these 492 is 290 / 492. It would be a mistake to count the first 34 voters as people who never use help. It would also be a mistake to map a poll answer to a fixed number of failures before summoning. That requires a separate observation with a visible opportunity.

### A local RPG grid

In the Outfitter exercise, the rows mean gaining a move automatically, picking a branch or using equipment. Columns mean accepting zero, three or ten optional fights. The **invented** counts below demonstrate the math. Nothing in the cited polls supplies these nine values.

| Fictional first choice | 0 fights | 3 fights | 10 fights | Total |
| --- | ---: | ---: | ---: | ---: |
| Level | 10 | 5 | 1 | 16 |
| Branch | 2 | 6 | 4 | 12 |
| Gear | 1 | 4 | 7 | 12 |
| Total | 13 | 15 | 12 | 40 |

At 1,000 profiles the exact quotas are 250, 125, 25, 50, 150, 100, 25, 100 and 175. Seven of 40 wanted both equipment and ten fights. Multiplying the margins would give 12/40 × 12/40 × 1,000 = 90 instead of 175. The same total audience and the same one-dimensional preferences conceal a different test.

### One person, two decisions

In **Change the situation**, first show the unlabeled situation and actions. The follow-up only appears after Continue. The option order changes according to a balanced schedule over respondents. A player can keep the same action, choose a different one, mark a mix or mark uncertainty. The shape of the table matters. A row concerns the first answer. A column concerns the next one.

In the eighth example, the following speedrunning counts are **invented**. The new information is that there is one timed start left.

| First → next | Try a skip | Clean line | Finish safely |
| --- | ---: | ---: | ---: |
| Try a skip | 6 | 3 | 7 |
| Clean line | 1 | 10 | 3 |
| Finish safely | 0 | 1 | 9 |

Twenty-five keep their aim. Fifteen change. Of 16 initial skip hunters, seven protect a finish. Among the ten who started with a safe finish, nine stay. A quota of 1,000 preserves 625 stable and 375 switching profiles. Both actions are part of a single profile, never two independent people. The two decisions are separate from the two builds being compared. Apply the same scenario to both builds.

Do not extrapolate transitions to a third or fourth encounter or assume repeated choices follow a memoryless process. This is one possible change. To learn whether that change mattered, randomize people to the changed or unchanged repeat and compare groups. A repeated prompt alone can move an answer. With a real game, separately check whether the person actually chose that action when it was available.

## 3. Keep uncertainty visible

**Fixed quotas.** Multiply each joint cell by the target size, divide by the input total, take the integer part, then award leftover slots to the largest remainders. The seed breaks exact ties. Every cell receives its floor or ceiling. A small group may disappear. The guide reports omitted cells, absolute share gaps and the original denominator.

**Random draws.** Sample entire cells with replacement using a reproducible seed. This models variation around the chosen proportions. With 1% weight and 100 independent draws the chance of seeing none is 0.99¹⁰⁰, about 37%. Run a balanced study alongside a weighted one so rare failures remain testable.

**Resample answers.** Draw the original number of responses from the empirical cells with replacement, then allocate fixed quotas from that new sample. This is one bootstrap scenario at a time. Changing the seed changes the mix. Use it only for independent observations. It will never generate support for a cell absent from the original sample or fix selection bias. The guide preserves the original and resampled weights. It limits this method to 10,000 source observations.

**Ranges.** Nominal 95% Wilson intervals are for individual source cells under an independent sampling model. They use the original source size, even for an export of 10,000 profiles. The intervals do not apply to invented counts and are not simultaneous bounds for every choice. Do not add interval endpoints. If participants cluster by team or household, resample those clusters outside the tool using a suitably consented data set.

**Missing answers.** The local forms keep a full 5 × 5 table. The top-left 3 × 3 supplies the plan. Unsure on either response is counted as unsure, otherwise other on either response counts as other. Do not silently spread the remaining answers over known choices. The enrolled denominator, exits before submission and people never shown the opportunity need separate totals. The form keeps submitted counts only. If many choices fall outside the grid, redesign it and start a new tally.

## 4. Run and check the comparison

A plan can contain 1–10,000 profiles, 1–20 starts each and at most 50,000 A/B pairs. A profile ID keeps its cell and profile seed. Each repeat changes the trial seed. The start is shared between builds and the order alternates across repeats. Initial order is approximately balanced within each cell. An exported ID is local to one file. Use the same file for both builds.

1. Record the game version, controls, platform, goal, available information, condition that enables the action, proposed mechanism, stop rule, and a result that would change your mind. Fix soft budgets and unknowns before inspecting outcomes.
2. Implement the action against an authorized game adapter. Verify the bot can see the prompt, has the required resources and obeys the same movement and reaction constraints in both builds. A missing choice should be marked unavailable. A blocked controller is a test failure.
3. Report attempted, eligible and completed trials. Retain both exits and unsuccessful attempts. Separate first-run outcomes from learned routes. Watch at least one apparent success and one failure in each material subgroup.
4. Compute A/B differences within matched starts. Aggregate repeats inside profiles, then aggregate within choice cells. For a target mix, take the weighted sum of the cell estimates. Keep the full table and missing cells. Do not publish a weighted total that masks a reversal in an intended subgroup.
5. Ask fresh players which build they would play again, why, and how much they enjoyed each. Include ties, neither and uncertain. Compare with a population mean, a local mean and a simple recency rule before crediting a more complicated model. Keep whole players, content and builds out of training for the claims you want to make.
6. If a player asked for a break or assistance, preserve it. If evidence is missing, say what would resolve it. A high completion rate or many retries can arise from enthusiasm, pressure, habit or fear of losing progress.

## 5. Data boundaries

The browser keeps count tables in memory per card and exercise. The first saved answer locks the group label. Reload or close to discard all in-memory counts. Save counts or a plan first if needed. Deleting a tally does not remove a previously downloaded file. The facilitator can see the change between tallies, so these forms cannot guarantee anonymity. Tell people who will see the totals and how they will be used. Never ask for names or paste private notes into the audience label. Separate public demonstration files from local response exports.

The JSON preserves the full plan, including source weights, briefs where appropriate and all paired assignments. In CSV each row repeats source metadata. Never sum the weight column down repeated rows. CSV escapes formula-leading text. Source URLs open third-party sites only if visited. See [reproduction and file formats](reproduce.md).
