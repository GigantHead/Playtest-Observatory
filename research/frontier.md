# Where automated playtesting works

[Research brief](README.md) · [Audience design](audience.md) · [Reproducible studies](study/README.md) · [Integration options](connections.md)

**Technical landscape through 21 December 2026.** The field has several frontiers. Finding a rare state, operating a controller, recognizing a broken rule, reproducing a failure and predicting what a particular player values are separate problems. Each needs a different test.

We reviewed articles, proceedings, preprints, source repositories, released data, documentation and vendor pages. We followed claims back to an experiment or a public interface where possible. The searches covered procedural personas, search and reinforcement learning, experience-driven content generation, visual agents, QA, glitch detection, automated difficulty and balance, psychometrics, preference modeling and agent-as-judge reliability. We prioritized studies with stated denominators, human comparisons, playable environments, released inputs or identifiable controls. This is a selective review. Numbers below are authors' reports unless linked to our [secondary analyses](study/README.md). arXiv links identify research versions that can change.

## 1 · Getting agents to the right places

| Approach | Useful evidence | Where it can mislead |
| --- | --- | --- |
| Scripts and state assertions | Exact regressions, save roundtrips, resource accounting, illegal transitions and reproduction of a known path | A perfect script never tries to interpret an unfamiliar hint |
| Search and procedural personas | A planner can optimize different objectives with the same controls. [Procedural personas with tree search](https://arxiv.org/abs/1802.06881) and [adaptation during play](https://arxiv.org/abs/2107.11965) give concrete starting points | More search increases capability. It doesn't make the resulting trajectory representative |
| Exploration and imitation | [Curiosity-driven coverage](https://arxiv.org/abs/2103.13798) seeks unusual states. [Synthetic and human-like agents](https://arxiv.org/abs/1906.00317) compare against 427 tester trajectories on three games with 45 planted bugs. [Aggregate imitation](https://arxiv.org/abs/2311.08568) addresses incomplete examples | Curiosity rewards novelty, including meaningless jitter. Imitation can reproduce a population's blind spots |
| Learned control | [Production RL experience](https://arxiv.org/abs/2307.11105) illustrates the engineering burden around training, game interfaces and deployment. [ML-Agents](https://github.com/Unity-Technologies/ml-agents) supports integrated training and inference | An agent can maximize a misspecified reward and break on the next build. Always compare against cheaper controls |
| Language-driven goals | [MIMIC](https://arxiv.org/html/2510.01635v1) and [MIMIC-Py](https://arxiv.org/abs/2604.07752) operationalize varied testers. [KLPEG](https://arxiv.org/abs/2511.02534) uses dependencies to target tests after changes | A different biography does little unless it leads to different decisions given the same opportunities. API-level actions can miss UI and control failures |

**Implementation implication.** Keep a scripted reference, a reachability planner, a deliberately limited controller and an exploration policy. Give a planner access to a simulator only when the run is marked accordingly. Require a second pass using player-visible observations for questions about discovery, readability or onboarding.

### Measured task completion and bug discovery

[TITAN](https://arxiv.org/html/2509.22170v1) studied 20 testing tasks on two commercial online games. Its authors report 95% task completion and 15 detected defects. A task can be completed with a missed defect. That percentage cannot be converted into the percentage of bugs caught.

[Buddy and BugGym, section 5.2](https://arxiv.org/html/2611.31570v1) report 96 trials per model. Two models each found 31 of 48 deliberately planted defects. The highest reported augmented precision, 98.5%, also credited accepted unplanned discoveries. **Seventeen planted bugs were missed even by each of the two best recall results.** The denominator for precision is reported issues. Computing a false positive rate additionally requires a defined population of clean opportunities. Unseen defects remain uncounted.

A useful benchmark therefore has clean twins, known mutations, an unmodified task set and independent adjudication. Deduplicate reports by root cause and condition. Count distinct seeded defects recovered, false alerts per clean hour, time to first replayable failure, and human minutes per confirmed defect. Give the baseline the same seeds, build access, compute budget and retry allowance.

## 2 · Real-time games need two speeds

In [VideoGameBench](https://arxiv.org/abs/2505.18134), the strongest systems in the reported evaluation completed 0.48% of the benchmark, rising to 1.6% on the version allowing pauses. This is historical evidence for the latency problem. Newer systems test different suites. [ViCoR](https://arxiv.org/html/2611.18723v1) separates higher-level intentions from rapid responses to visual cues and reports 64.7% task success on its own suite. Comparing those percentages as a time trend would be invalid.

[Game2Player](https://arxiv.org/abs/2611.24154) reports scaling across hundreds of game environments and gives partial progress explicitly. [Coding4Games](https://arxiv.org/abs/2611.31974) reports that the strongest program-producing approach beats the leading GUI baseline on 13 of 15 games. A human still led on ten. [SIMA 2](https://deepmind.google/blog/sima-2-an-agent-that-plays-reasons-and-learns-with-you-in-virtual-worlds/) illustrates generalization and instruction-following in virtual environments. These are important control and transfer capabilities. None supplies a population model of enjoyment.

**Architecture.** A fast local policy owns inputs and emergency reactions. An optional slower reviewer chooses a test hypothesis, suggests an objective or summarizes evidence at a checkpoint. Log observation age and action latency. Use a fixed game clock for repeatable regressions and a separate real-time lane for latency, stutter, animation, input feel and concurrency. Record frames delivered, frames simulated and frames skipped separately. A dashboard rendering nine windows can itself distort the measurement.

### Pixels, state and actual experience

An engine assertion can prove an objective awarded the wrong resource. A screenshot can reveal that the objective panel is off screen. An input recording can establish that the control was pressed before the deadline. No one channel establishes all three. [TempGlitch](https://arxiv.org/abs/2605.21443) documents poor discrimination of timing failures and unstable sensitivity. [A study of QA video](https://arxiv.org/abs/2603.22706) reports limited gains from more elaborate prompting and processing. [VideoGameQA-Bench](https://arxiv.org/abs/2505.15952) covers additional QA tasks.

For each incident keep an input sequence and synchronized pre/post observations. Preserve a short video or lossless frames where possible. Attach the game clock to the defect, the wall clock to the machine and a separate display clock to replay. Watch actual clips at normal speed. A clean rule check does not establish a clean presentation. Motion comfort, physical controller feel, sound, localized text and assistive technology need their own checks. Use [WCAG's flash guidance](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) as a specific screen for hazardous content. A bot completing a level does not establish accessibility.

## 3 · Difficulty, balance and predicted preference

[Simulation plus cohort statistics in mobile puzzles](https://arxiv.org/abs/2401.17436) outperformed either signal alone in the study's comparisons. A [population simulation of pass and churn](https://arxiv.org/abs/2008.12937) explicitly lets the composition of remaining players change over levels. A later level can look easier because earlier levels drove away some people. Report who reached it and who never had a chance. [Level difficulty modeling](https://arxiv.org/abs/2107.12061) illustrates using simulated attempts alongside real outcomes.

[Search over tuning parameters](https://arxiv.org/abs/1908.01417) and [RuleSmith](https://arxiv.org/abs/2602.06232) suggest an efficient experiment loop. Separate parameter search from evaluation. A search optimized for one bot can find a mechanic that exploits that bot. Use a frozen panel, unseen seeds, independent opponents and a human preference test before recommending a design change.

A competent solver can be a poor judge of where a novice struggles. [Xiao and Yang](https://arxiv.org/html/2410.02829v1) report that a prompted difficulty estimate on a word puzzle was more aligned with human difficulty than the strongest solver's own difficulty signal. [Collins and colleagues](https://www.nature.com/articles/s41586-026-10722-1) provide an opportunity to ask whether limited simulation of unfamiliar games anticipates human judgments. [Our reanalysis](study/README.md) finds useful signal at the game-mean level, with considerable error for individuals.

Three developments warrant replication.

- **Role-conditioned critique.** [MeepleLM](https://arxiv.org/abs/2601.07251) works with board-game rules and reviews. [PREFER](https://arxiv.org/abs/2610.19213) reports 9.2% improvement over its strongest comparison on a predicted preference measure with five personas. A prospective, unseen human panel is the appropriate next comparison.
- **Evidence from choices.** [Beyond Asking](https://arxiv.org/html/2608.16196v1) distinguishes what players choose from what the game offered. [When Agents Play Differently](https://arxiv.org/abs/2611.26012) motivates locating where behavior diverges conditional on context. A high detour count may reflect a map full of optional paths. Divide by genuine opportunities and compare choices at equivalent states.
- **Learning and critique.** [PlayCraft](https://arxiv.org/abs/2611.26624) examines learning from repeated attempts. [AAAWorld](https://arxiv.org/abs/2611.38800) distinguishes judging shared evidence from autonomous interaction. Measure change between attempts and evaluate critics twice, first with identical evidence and then with the trajectories they obtained themselves. A weak driver may never reach the evidence a good critic needs.

### Claims to quarantine

1. A widely repeated conversion between synthetic and human testers is easy to misunderstand. During this review, [one abstract](https://arxiv.org/abs/2505.22981) mentioned 90% coverage and specific conversion ratios. We could not reconcile them with the NPC dialogue experiments in the [versioned full text available to us](https://arxiv.org/pdf/2505.22981v3). Possible version or indexing discrepancies remain. Even a confirmed conversion for one set of findings would depend on domain, model, recruiting method and scoring. We assign **no fixed number of humans per bot**.
2. Rich writing about a persona can hide predictions dominated by the average item response. [Ahn et al.](https://arxiv.org/abs/2608.29455) show this issue across survey tasks outside games. Remove item means and response-scale effects, test the remaining person-by-item interaction and compare with a shuffled profile. [Study D](study/README.md#d--does-personalization-actually-improve-a-choice) illustrates why.
3. Winning and staying are behavior. They may reflect obligations, extrinsic rewards or lack of alternatives. Even changing the perceived identity of an opponent can change enjoyment, as a [review of human and computer opponents](https://arxiv.org/abs/2607.24749) suggests. Bots playing each other cannot establish the quality of trust, social pressure, cooperation or community.
4. A second language-model vote can share the first model's biases. [Position bias in automated judging](https://arxiv.org/abs/2406.07791) is one tractable failure. Hide the variant name and designer's preferred outcome, swap the order, measure flips, demand evidence references and permit uncertainty. Log every abstention. Count model families, repeated prompts and independent participants separately.

## 4 · Tools worth borrowing ideas from

These are comparisons of documented functions. No commercial performance or compatibility claim was independently tested here.

| Tools | Relevant capabilities | Question for an evaluation |
| --- | --- | --- |
| [modl.ai](https://modl.ai/), [nunu.ai](https://nunu.ai/), [ManaMind](https://manamind.ai/) | External task execution, device interactions, recordings and defect workflows | What is uploaded? Can we reproduce findings offline on fixed builds? How many clean runs were flagged? |
| [GameDriver](https://gamedriver.io/), [Regression Games](https://www.regression.gg/) | Engine-based automation, bots, test recording or UI flows | Which controls are simulated? Can a test pass when a player cannot see the control? |
| [PlaytestCloud First Findings](https://www.playtestcloud.com/ai-powered-analysis) | AI-assisted synthesis of actual player sessions | Can each conclusion be traced to a sample, game moment and dissenting examples? |
| [Preponderous Software playtester](https://github.com/Preponderous-Software/playtester/blob/main/README.md) | Parallel headless real-game sessions and optional state probes | What is isolated per session? Can a profile change behavior while holding controls fixed? |
| [Glitchless](https://github.com/glitchless-gg/glitchless), [Playbench](https://github.com/MihirSahu14/playbench) | Examples of authoring, instrumentation and agent testing workflows | Which evidence is engine-specific? What can move across games? |
| [Unity ML-Agents](https://github.com/Unity-Technologies/ml-agents), [Unreal Gauntlet](https://dev.epicgames.com/documentation/en-us/unreal-engine/gauntlet-automation-framework-overview-in-unreal-engine), [OpenGameEval](https://github.com/Roblox/open-game-eval/blob/main/README.md) | Training environments, multi-process test orchestration and engine-specific benchmarks | Can an adapter give observers the same provenance across engines? |
| [Playwright contexts](https://playwright.dev/docs/browser-contexts) and [clock](https://playwright.dev/docs/clock) | Isolated storage, browser inputs, screenshots and time control | Is the game clock deterministic? Is background throttling changing the result? |

A multi-window display is useful and already feasible. The research opportunity is a **shared evidence trail from design intent to a falsifiable audience prediction**. Keep the observer independent of the game and the judge independent of the actor. Allow an engine to expose additional state for checking invariants without leaking that state to a simulated novice.

## 5 · Practical evidence requirements

| Proposed claim | Minimum record | A reason to withhold the claim |
| --- | --- | --- |
| The build crashed | Exception or exit, revision, last inputs and environment | Viewer or adapter disconnected |
| A normal player can reach this state | Replay through permitted controls and observed path | Teleport, direct memory edit or debug-only shortcut |
| This issue is reproducible | Independent clean starts with the same failure condition and supporting evidence | Replaying a video only |
| Version B is more forgiving | Matched outcomes and uncertainty across seeds and skill levels | Only successful attempts counted |
| Players couldn't see a cue | Player-visible evidence and an appropriate observation or accessibility test | Internal cue flag alone |
| Audience A prefers B | Frozen prediction, independent comparative human responses, coverage, baselines and uncertainty | Only a persona prompt, model review or game-wide average |

The best investment for a small studio is to reduce the cost of **learning where it might be wrong**. Collecting more of the same simulated trajectory has little value once it stops producing new decisions, states or verified defects.
