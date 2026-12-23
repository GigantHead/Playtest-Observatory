# Can a bot tell which game your players will prefer?

**The Gauntlet · Research brief · 21 December 2026**

[New field guide · 23 December](personas/README.md) — meet 24 fictional players, inspect the community evidence and see how well game logs predict player reports.

Start a playtest with a decision. *For people who actively practice precise movement, does a shorter restart make a demanding encounter more rewarding without making the encounter easier?* That question specifies an audience, a change and a reason for testing. “Is this game fun?” leaves all three open.

**Recommendation.** Automate reproducible checks, thousands of controlled attempts, and searches for interesting failures. Use the resulting evidence to identify **which people to ask, which two versions to compare and which ten seconds to watch**. Until a model beats much simpler alternatives on unseen players and unseen content from the intended audience, keep its claims about enjoyment provisional.

[What agents can do today](frontier.md) · [Audience design and validation](audience.md) · [Grok, OpenAI and local options](connections.md) · [Reproduce the studies](study/README.md) · [Prototype experiments](prototype.md)

## What we found by reanalyzing human data

These are new exploratory analyses of published datasets. The numbers here are our calculations. We did not recruit participants, run a paid model or collect new human responses. The studies test different questions. They cannot be combined into one accuracy score.

### 1 · Even the people who want a challenge have different priorities

In the [Tondello et al. preference survey](https://www.gamefulbits.com/wp-content/uploads/2019/08/2019-Player-Characteristics-and-Video-Game-Preferences.pdf), 16 of 332 respondents in the 2018 sample listed a title containing “Dark Souls” among three favorites. Their mean challenge orientation was **82.7**, versus **63.9** for the other 316 on a 0–100 scale. The difference was 18.8 points with a descriptive bootstrap interval of 13.4 to 24.4. Nine of those sixteen reached the survey's top challenge quartile. A title is a useful recruiting clue and a poor rule for assigning a person to a group.

![Both groups average about 86 in challenge. They average 24 and 85 in multiplayer preference.](study/audiences.svg)

Among all 84 respondents with challenge scores of at least 80, the lower and upper social quartiles differed by **60.9 points** in stated multiplayer preference. Both groups rated solo play highly. The social scale and multiplayer questions cover related ideas, so part of that gap is expected. These are self-reports from one survey. They cannot tell us which boss, checkpoint or difficulty setting these people would enjoy. [Study E, data and controls](study/README.md#e--can-a-title-or-one-trait-stand-in-for-an-audience)

**Product decision.** Select a primary audience before running an experiment. Keep the player's goals, observed abilities, tolerance of repetition, preferred activity and social setting separate. Let the same person fit more than one profile. Let the designer name an alternative audience and see where their results diverge.

### 2 · A better rating prediction can still give worse design advice

Using [human matches from Collins and colleagues](https://github.com/collinskatie/intuitive-game-reasoning/tree/9e52b3acf1a95f81e20d2e4644b01c219557e81e), opponents ordered the same two games differently in **426 of 965** strict comparisons. Even comparing games where each person had the same outcome twice, they disagreed in **165 of 347**. The comparisons repeat people, and two opponents experience different roles. This demonstrates disagreement, without identifying its cause.

We hid two ratings at a time and gave the predictor up to four of the other ratings from that person. Everyone from the same match was excluded from the shared estimates. We asked two questions. How close was the predicted score? Would the model pick the right variant for that person?

| Model on previously rated games | Average absolute error ↓ | Correct order ↑ |
| --- | ---: | ---: |
| Average from other matches | 23.03 | 66.31% |
| Adjust for the person's rating scale | 18.32 | 66.31% |
| Also estimate personal sensitivity to length, balance and reward for deliberation | 18.00 | 64.46% |
| Substitute the opponent's sensitivities | 18.80 | 64.37% |

The full model's ranking barely differed from one using the **wrong person's** sensitivities. A second test on entirely different game sets also favored the simpler baseline. The 2,097 strict preference comparisons were averaged within 149 people first. Three more people only contributed to the rating task. [Study D, including untrimmed responses](study/README.md#d--does-personalization-actually-improve-a-choice)

**Product decision.** Compare against an audience-blind forecast, a simple preference rule and deliberately mismatched profiles. A personalized explanation earns credibility when it changes the right choices. A convincing story can accompany the wrong choice.

### 3 · Difficulty can have an optimum and still explain very little

![Reduction in squared prediction error of about 20 percent, 1.5 percent and 0.06 percent across three games.](study/levels.svg)

We held out creators across **261,688 levels** from [Brändle, Wu and Schulz](https://www.nature.com/articles/s41598-025-14628-2). All 15 estimated quadratic curves bent downward. Difficulty helped forecast puzzle likes substantially more than racing awards or platformer star rates. Vote systems, exposure, player populations and difficulty measures differed across games. A downward curve can coexist with enormous variation at any given difficulty. It doesn't establish a best difficulty for any one player. [Study C and weighting sensitivity](study/README.md#c--how-useful-is-an-optimal-difficulty)

**Product decision.** Vary execution demands, informational clarity, cost of failure and required reasoning separately. Record whether a player could learn from a loss, and how long it took to try something different. Reducing a penalty can preserve the challenge a player came for.

### 4 · Simulations help prioritize unfamiliar rules

![Across 41 rule variants, combining simulations and archived model ratings reduced error from 11.0 to 7.15 points.](study/ratings.svg)

We used the [published experiment](https://www.nature.com/articles/s41586-026-10722-1) and [simulation archive](https://zenodo.org/records/21348139) to train on nine rule families and predict the tenth in turn. A model of bounded play plus an average of five archived language-model conditions reduced error against the training mean in seven families. It did **not** establish a reliable improvement over simulation alone. Those are aggregate ratings for small, related games. They have no transfer guarantee to a new genre or audience.

In a follow-up, when both signals favored the same variant by at least five predicted points, they picked the higher-rated variant in 40 of 45 comparisons. That leaves 38 of 83 unresolved. Two families supplied 34 of those 45. Giving each represented family equal weight reduced accuracy from 88.9% to **68.0%**. An equally selective single combined predictor got 39 of 45. [Study A and selection controls](study/README.md#a--ranking-unseen-rules)

**Product decision.** Display coverage alongside accuracy. Use disagreements and low-confidence cases to choose what deserves attention. Don't sell an impressive percentage that only covers easy cases.

### 5 · Confusion can coexist with engagement

In [Volden's COLTAG data](https://zenodo.org/records/17723526), participants selected confusion and engagement together **97 times in 747 in-game reports**. In a test that held out whole sessions, reviewing the quarter of moments ranked most confusing by timing plus gameplay actions found confusion in 68.2% on a session-weighted basis. Using timing alone got 67.5%. The average session rate was 52.8%. The stronger comparison makes the extra value of actions uncertain. Prior responses helped on several targets. These were human traces in one game, with frequent interventions. [Study B and failure cases](study/README.md#b--which-moments-deserve-review)

**Product decision.** Show a player repeating a failed action and what followed. Ask whether the cause was understandable and the next attempt promising. A repeat can indicate deliberate practice, experimentation or a dead end.

### 6 · A stable-looking player profile can depend on repeated answers

In the [Platformer Experience Dataset](https://ped.institutedigitalgames.com/dataset-description/), 22 of 58 preference files repeated all nine answers across every pair. We asked whether someone who found the harder of two levels more engaging would show the same relationship later. Keeping all answers, a personal rule scored **76.7%**, compared with **72.9%** for a shared rule. Counting each complete response pattern once per person changed those figures to **64.5% and 67.4%**. Uncertainty was wide in both cases. The repeats may be genuine. These figures describe the association between two reports after playing. [Study F, source checks and sensitivity](study/README.md#f--do-repeated-answers-inflate-a-player-profile)

**Product decision.** Keep every answer, flag exact repeats, show counts for distinct participant codes and examine sensitivity to how repeats are treated. Separate the question of how challenging the game felt from the question of wanting another round.

### 7 · A profile needs a test on the next experience

In the [PowerWash Simulator research data](https://pmc.ncbi.nlm.nih.gov/articles/PMC10499864/), we compared ratings early and late in a job. Among 2,476 people with measurements across three distinct jobs, only 300 met our rule for consistently favoring one phase by a meaningful margin on both earlier jobs. On the third job, the share giving the later phase a higher score was **48.7% vs 48.9%** among unequal answers. The range on the difference still included sizable effects both ways. [Study G and five sensitivity checks](study/progress.md)

**Product decision.** Keep mixed evidence as its own outcome. Two earlier experiences can suggest a question for the next playtest. Require evidence of repeatability before assigning a persistent label.

### 8 · A content label also needs a transfer test

In the same data we compared jobs involving vehicles with jobs involving locations. A player had to contribute six different jobs, with four forming the earlier history. Among **596 people** meeting the profile threshold and giving unequal later answers, carrying forward the earlier favorite category picked the higher rating just 48.3% of the time. Adding the group to a model of job identity and order raised its classification accuracy slightly while making the probabilities slightly worse. [Study H, new content and order checks](study/content.md)

**Product decision.** Declare an audience before testing. Compare its forecasts with simpler alternatives, keep the share of people who fit no group visible, and evaluate on a fresh design. Let the audience definition fail when it adds no predictive information.

## Direct tests in the prototype

[Imitation and transfer](prototype.md) tests whether predicting one input correctly means the controller can forecast the effect of a game change. [When two players both want a challenge](profiles.md) studies which profile differences are lost or invented by a learned controller. The newer explicit-goal pilot matched both reference commands on 52.3% of the cases that distinguished the two planning profiles. That is a concrete improvement against an artificial reference. Human preferences remain a separate question.

[When audience summaries hide opposite choices](joint.md) tests a stricter question. Can two synthetic groups agree on every pair of interest scores and still favor opposite changes? The answer was yes on 92 of 128 courses for high-planning newcomers under a crystal rule. Carrying the exact groups to the next course repeated the reversal only twice in 47 eligible cases. The [dashboard](../docs/guide.md#look-for-disagreement-inside-one-audience) lets you repeat these checks.

## What the first tool should do

1. **Declare the audience and a decision.** Set a primary group, contrast group, exposure and skill assumptions, proposed change, safety constraints and evidence that could reverse the team's preference.
2. **Watch the tests.** Run inexpensive, varied agents on matched scenarios. Show current objective, observed facts, chosen control, concise justification and result. A policy's own explanation is a claim that can be checked against its inputs.
3. **Investigate a moment.** Link observations to the exact build, scenario, seed, policy version, step and controls. Distinguish a rendered game, a reconstruction and a state estimate. Retain the distribution, worst cases, failures and unfinished attempts.
4. **Compare alternatives.** Compare the same profiles and starting conditions. Keep evidence about correctness, balance, opportunity and stated enjoyment in separate columns. Mark untested aspects explicitly.
5. **Spend scarce human time on disputed choices.** Ask for blind paired play when possible. Retain ties, skipped judgments, order, exposure, profile and uncertainty. Promote reproducible failures to regression tests. Publish a product recommendation only inside its measured scope.

## What would count as progress

A useful early milestone is finding more independently reproducible failures per hour than scripted smoke tests on the same builds, without flooding the team with false alarms. A harder milestone is predicting **which intervention two different audiences will prefer**, including cases where their choices reverse. The strongest test freezes the prediction before anyone plays, uses new levels and people, and gives a simpler baseline the same information and budget. The [experiment design](audience.md) specifies how a model could fail that test.

This review covers publicly retrievable work through 21 December 2026. It is a targeted technical review and secondary analysis, without a systematic-review protocol or an independent human replication. Product documentation describes capabilities vendors publish. Preprints and vendor claims need independent checks. The original code and aggregate outputs here are open. Source data retain their respective terms.
