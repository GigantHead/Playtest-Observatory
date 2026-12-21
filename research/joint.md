# When two matching audience summaries favor opposite changes

[Research brief](README.md) · [Plan fixed before evaluation](study/joint-plan.md) · [Full results](study/joint.json) · [Try it in the dashboard](../docs/guide.md#look-for-disagreement-inside-one-audience)

**The design question.** Suppose two groups of newcomers both want precision and planning. Your survey says how often each pair of interests occurs together. Is that enough to decide whether a faster level will work better for them?

In this game model, **no**. Even with all the same two-interest counts, different combinations within individuals can change which version gets more votes. On 92 of 128 courses we could construct at least one such example. Yet when we kept the first pair found on one course and moved it to the next, the **same reversal returned only twice in 47 eligible cases**. A surprising difference can be easy to find and hard to reuse.

Every vote here is a rule applied to synthetic behavior. We ran no human study. The rule favors whichever version lets a pilot collect more crystals within the task. Nothing in this test establishes that collecting more crystals is more enjoyable.

## One example you can replay

A is the original course and B scrolls 35% faster. Each flight ends after six gates or 25 seconds. A tie gives neither version a vote. At seed 1,510,000,001, two groups of four newcomer pilots have identical frequencies for each interest and for every pair of interests. Precision is fixed at 75. The other three interests vary together.

| Group | Planning | Discovery | Retry | Crystals on A | Crystals on B | Vote |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 75 | 0 | 0 | 0 | 0 | Tie |
| 1 | 100 | 50 | 0 | 0 | 0 | Tie |
| 1 | 100 | 0 | 50 | 0 | 0 | Tie |
| 1 | 75 | 50 | 50 | 2 | 0 | A |
| 2 | 100 | 0 | 0 | 0 | 0 | Tie |
| 2 | 75 | 50 | 0 | 0 | 1 | B |
| 2 | 75 | 0 | 50 | 0 | 0 | Tie |
| 2 | 100 | 50 | 50 | 0 | 1 | B |

For example, look at discovery and retry together. Each group has one member at each of (0, 0), (0, 50), (50, 0) and (50, 50). Now check the planning score of the people interested in both. It is 75 in the first group and 100 in the second. The individual combinations matter. Only three of the eight comparisons are decisive.

**Try this exact case.** Choose **Player study → Load six-flight example**. Change the base seed to `1510000001` and use **Preview audiences → Check all profiles**. Under **Contrast**, select the newcomer row and open **Can identical audience summaries favor opposite versions?** Match every pair. The first example is the table above. The live 24-course check reuses those eight settings and finds zero repeats, 17 agreements and seven ties. That optional demonstration overlaps the research seeds. It is separate from the planned one-course transfer test.

## What we tested

The [prospective plan](https://github.com/GigantHead/Playtest-Observatory/blob/820d95a1eea1fed3bd0deedb5026a49a2949b75d/research/study/joint-plan.md) specifies the course schedule, outcomes, ordering and success condition. We had already seen the demo seed 127. We excluded it from this experiment.

The 128 study seeds crossed two versions, three simulated control skills, two high-precision groups and 100 interest combinations per group. This gives **153,600 scored flights**. The high-planning group uses planning scores 75 and 100. Low planning uses 0 and 25. Both use precision 75 and 100, with the full five-point scale for discovery and retry. Every control decision uses the original trajectory search pilot. Progress, skill and exposure differ between variants. A fixed clock can give faster pilots more opportunities. See the [stopping rule analysis](prototype.md).

| Skill and planning | A | Tie | B | Courses with both A and B | Also within one step |
| --- | ---: | ---: | ---: | ---: | ---: |
| Newcomer · low | 3,694 | 6,025 | 3,081 | 89 | 89 |
| Newcomer · high | 4,865 | 6,195 | 1,740 | 95 | 93 |
| Practiced · low | 3,640 | 8,072 | 1,088 | 55 | 53 |
| Practiced · high | 5,574 | 6,561 | 665 | 58 | 58 |
| Expert · low | 3,972 | 8,595 | 233 | 33 | 33 |
| Expert · high | 5,955 | 6,565 | 280 | 38 | 38 |

Each row has 12,800 individual comparisons on 128 courses. One step changes one interest by 25 and keeps membership fixed. Treat counts as properties of this test grid. A simulated preference scale is an engineering input. There is no estimate of the number of people at each point.

### How the matched groups work

Choose two settings on each of k axes and fix all other interests. Of the resulting combinations, put those using an even number of upper settings in one group and the odd ones in the other. Any selection of fewer than k interests omits a varying axis. Switching that axis pairs each member with exactly one member of the other group who matches on every selected interest. This proves the counts match, including repetitions. With k = 3 even the two-interest tables match. With k = 4 all triples match.

Give each setting a vote of −1 for A, 0 for a tie and +1 for B. A strict reversal requires the two sums to have opposite signs. We also counted unanimous reversals, requiring every member to choose their own group's version. Each group has two, four or eight members for k = 2, 3 or 4. These are constructed examples. They are not fitted archetypes.

| Skill and planning | Same single-interest counts | Same pairs | Same triples |
| --- | ---: | ---: | ---: |
| Newcomer · low | 87 | 88 | 72 |
| Newcomer · high | 94 | **92** | 70 |
| Practiced · low | 53 | 53 | 45 |
| Practiced · high | 58 | 57 | 44 |
| Expert · low | 33 | 31 | 29 |
| Expert · high | 38 | 37 | 29 |

Cells count courses out of 128 admitting at least one reversal. We searched 825, 500 or 100 comparisons per course, respectively. The columns test different group sizes and constructions. They need not be monotone.

In the primary case of high-planning newcomers with matching pairs, **1,949 of 64,000** constructed comparisons reversed (3.05%). **None was unanimous.** This explains why the 92-course result should be read as a warning about information loss. Many comparisons share the very same pilots. The percentage of courses with any example is sensitive to the number of opportunities to find one. Neither rate describes a random sample of humans.

### Carry exactly the same groups to the next course

We split the seeds into 64 disjoint consecutive pairs. The first seed supplied a single eligible case, chosen by the fixed ordering. We carried the exact settings and grouping to the second without looking for a replacement. The table shows the planned test of matching every pair of interests. The four result columns sum to eligible. The [full output](study/joint.json) includes the other matching levels, the number of individual reversals, unanimous counts and the first example in each condition.

| Skill and planning | No first case | Eligible | Same reversal | Sides flipped | Groups agree | At least one tied |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Newcomer · low | 20 | 44 | 3 | 3 | 27 | 11 |
| Newcomer · high | 17 | 47 | **2** | 1 | 32 | 12 |
| Practiced · low | 36 | 28 | 0 | 0 | 18 | 10 |
| Practiced · high | 34 | 30 | 0 | 0 | 23 | 7 |
| Expert · low | 49 | 15 | 0 | 0 | 8 | 7 |
| Expert · high | 44 | 20 | 0 | 0 | 14 | 6 |

The target required at least 20 eligible cases and at least half repeating the same reversal. **No condition passed**, including the single-interest and triple comparisons. Stronger thresholds for agreement within each group could make cases scarcer still. This experiment tests a first-found construction, one task, one hand-authored controller and one proxy. A different selection rule could perform differently.

## What to do with the result

1. Keep each person's combination of answers available locally with their consent. Two chart summaries can miss an interaction.
2. Look for a counterexample within the design's target audience. Use it to ask which skill, goal or opportunity the game actually changes.
3. Freeze the group definition, rule and changes. Test different content without retuning. Record ties. If the sign vanishes, narrow the claim to that level.
4. For a claim about enjoyment, compare against voluntary reports and actual replay choices on new content from the intended group. Evaluate the comparison against the simpler controls on the same cases.

## Reproduce and check

Run the following from the project root with Node 20 or later. All inputs are synthetic.

```sh
node tools/check-joint.mjs
node tools/verify-joint.mjs artifacts/joint.json
```

The [main program](../tools/check-joint.mjs) runs the dashboard calculation, verifies all projected tables in the 2,850 templates and checks that a linear additive function has equal totals on the halves. Giving both sides the original version produced zero reversals in the 600 paired sham flights. These controls and midpoint references are outside the scored total. The [second implementation](../tools/verify-joint.mjs) uses the same physics and policy with a separate control loop, grouping, enumeration and score calculation. It reproduces the aggregates, selected examples and next-course results. That checks the calculation while retaining the simulator's assumptions. Run `npm run replicate` to compare the output against the checked-in results along with the other synthetic experiments.
