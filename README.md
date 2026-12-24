# The Gauntlet

Run playtests on your own PC. Choose an audience, watch different agents play the same game, and rewind the first input where they diverge. Test objective gameplay rules in a build and check your predictions later against voluntary player choices.

**[Developer quickstart](docs/developers.md)** · **[Read a playtest brief](docs/brief.md)** · **[Validate against players](docs/validation.md)** · [Download v0.8.0](https://github.com/GigantHead/The-Gauntlet/releases/tag/v0.8.0)

[Agents and memory](docs/agents.md) · [Run live personas](docs/personas.md) · [Download player cards](https://github.com/GigantHead/The-Gauntlet/releases/tag/player-cards-v1) · [Meet all 24 players](research/personas/README.md) · [Start a test](docs/guide.md) · [Connect a browser game](docs/adapter.md) · [Use Grok Bot or a reviewer](docs/reviewers.md) · [Read the research](research/README.md) · [Contribute](CONTRIBUTING.md)

![Nine live flights with a shared timeline, activity log and measurements](docs/media/monitor.png)

## Read a report first

[Download a Garden Courier playtest brief](https://github.com/GigantHead/The-Gauntlet/releases/download/v0.8.0/Gauntlet-Brief.html). Open it offline, switch between four starting interests and copy one improvement prompt covering the whole group. The examples come from a simulated scan. The opening decision counts describe bot behavior. Check enjoyment and later return with actual players.

## See a failed build before installing

[Download the Signal Pier replay](https://github.com/GigantHead/The-Gauntlet/releases/download/signal-pier-v1/Signal-Pier.html) and open it in your browser. A beacon needs six cells. A single missing equals sign blocks 18 of 32 simulated runs. Compare both builds at the same input, then switch controllers on P03 to see why only one caught the bug. The replay works offline.

[Run the exercise](examples/signal-pier/README.md) · [Download the small example project](https://github.com/GigantHead/The-Gauntlet/releases/download/signal-pier-v1/Signal-Pier.zip)

## Run a first comparison

Use a current Node.js LTS (20 or later) and Chrome, Edge or Playwright Chromium. From the extracted source, run the following in a local folder.

```sh
npm ci --ignore-scripts
npm run gauntlet -- init courier
npm run gauntlet -- doctor courier
npm run gauntlet -- scan courier
npm run gauntlet -- open courier
```

The starter creates a Garden Courier project with 16 simulated players. Native and Scout each play every board. Both run on the CPU without a subscription, model download or API key. Open the scan’s **brief.html** to see what to test first, read a short paragraph per persona and copy a complete AI prompt. The same folder holds local JSON, CSV and JUnit XML. Open the studio and choose **Start live test** to watch a group. See the [installable package and game integration guide](docs/developers.md) to use the CLI or player SDK in your own project.

The runner supports instrumented standalone HTML games with a trusted JavaScript pilot. A pilot decides how goals translate into game inputs. It also defines what the agents can observe. Review that code before running it.

## Check the predictions

Use `npm run gauntlet -- study courier` for a matched comparison of fresh and returning players. Open **Agents → Validate agents** and select the study. Save the forecast before anyone plays. Use the [offline check-in or game event SDK](docs/validation.md) to evaluate first decisions, enjoyment and voluntary return separately. The worked example below uses fictional answers.

[![Worked example showing different retry estimates by starting activity](docs/media/validation.png)](docs/validation.md)

## Meet the players

[![The Gauntlet field guide cover showing all 24 illustrated player cards](docs/media/players.png)](research/personas/README.md)

Kip and Ruckus both jump at a wall. Kip sees a possible shortcut. Ruckus wants to know how high a teapot can fly.

Explore [24 illustrated player cards, community evidence and audience studies](research/personas/README.md). For an offline copy, [download the single-file guide](https://github.com/GigantHead/The-Gauntlet/releases/download/player-cards-v1/The-Gauntlet.html) and open it locally. From a checkout, open [research/personas/index.html](research/personas/index.html) in your browser. The offline companion prepares paired test plans. **Audience → Import** accepts their deck, single-card or custom grid counts. The live runner creates its own seeds, policies and comparison conditions.

This project was previously called Playtest Observatory. Its public home is now [GigantHead/The-Gauntlet](https://github.com/GigantHead/The-Gauntlet). Existing recording formats and local data folders still work. Earlier screenshots and releases show the previous name.

## Run it

Install a current [Node.js LTS](https://nodejs.org/) release, version 20 or later. Download and extract the [source ZIP](https://github.com/GigantHead/The-Gauntlet/archive/refs/heads/main.zip) or clone the repository. On Windows, double-click **Launch.cmd**. On any supported system, run this in the project directory.

```sh
node server.mjs --open
```

The server prints a loopback address, normally [127.0.0.1:4173](http://127.0.0.1:4173). Press Ctrl+C in the terminal to stop it. Sky Relay, the included flight game, works with no package installation, login, network service or API key. Reduced-motion settings start the monitor paused.

## Watch the cards play

Use a local Chrome, Edge or Playwright Chromium browser. On Windows, double-click **Launch personas.cmd**. It offers to install the pinned packages if needed. Or run the following from the project directory.

```sh
npm ci
npm run personas
```

Choose **Arcade regulars** and press **Start live test**. Select a screen to see the player's current goal, changing priorities and decision log in Garden Courier. Open **Results** to run a matched control. **Cohorts** can test larger groups without recording every screen. Choose **Explore players** to find a changed decision and watch that group run again. **Feedback** links voluntary offline responses to a completed test.

[![Live Garden Courier games with goals, measurements and a selected profile](docs/media/personas.png)](docs/personas.md)

The [live persona guide](docs/personas.md) explains how to change the mix, inspect a retry decision and compare the simulation with player feedback. These bots use local rules and online learning from game events. All model parameters are hypotheses. This workflow needs no account, external model or API key.

Try [the 24-player experiment](docs/personas.md#find-a-player-in-a-large-study). You can change one term in the retry calculation, inspect which choices would flip and later check the assumptions against players' interests, enjoyment, immediate decisions and reported visits a week later.

## Try a returning player

In Garden Courier choose **Agents → Scout → Remember visits**. Name a memory bank, start a test and let it finish. Reopen **Agents → Inspect players**. Keep the audience seed, set a new board seed, choose **Read only** and play again. The game starts over. The players remember part of their practice, discoveries and changing priorities.

[![The Agents page with a local CPU learner, memory controls and options for other models](docs/media/agents.png)](docs/agents.md)

**New comparison** tests Native and Scout on the same players and boards. Add an installed local model to compare all three. Watch a full recording to see when a goal changed, then compare the actual inputs side by side. A forced visit tests how memory affects behavior. Voluntary return and enjoyment need [separate feedback](docs/personas.md).

Native and Scout run on the CPU without a model download. The [agent guide](docs/agents.md) covers Ollama, LM Studio, custom weight files, training a small policy, local services, opt-in API connections and OpenRouter sign-in. Remote planning is disabled by default.

## Six things to try with Sky Relay

1. **Could that collision have been avoided?** Let the default run reach 20 seconds. Open **Full log**, search for `E1007` and choose **Try alternatives**. Replay the recorded flight and a legal correction side by side. The search reports the latest decision that could still change the outcome within a bounded window.
2. **Who benefits from a faster game?** In **Compare**, choose the original course and Faster flight. Look at crystals, offers and skill levels. Search for disagreements for a practiced explorer. Send a selected course or an unranked comparison to **Player study**. A volunteer can play both versions with their names hidden. The answers stay local.
3. **Can a specialist catch something a strong player misses?** In **New test**, choose the stuck retry fault and the Recovery assignment. Inspect the evidence for each violation. Use individual roles for a mixed team or ask an existing bot for a roster. Only the supported local control policies run in the game.
4. **Do two challenge-seeking groups really play differently?** Choose **New test → Load challenge example → Start test**. After the run, open **Results → Check profiles**. Compare the same decisions with different planning preferences. Follow an event back to the game or change one preference at a time. [See the data and experiment](research/profiles.md).
5. **Will different people want to play again?** In **Player study**, select **Compare two target audiences**. Declare ranges for interest in precise execution, planning, discovery and retries. The volunteer answers before play, with no preset answers. [Check whether the profile improves forecasts](docs/guide.md#compare-two-target-audiences) over a simpler baseline.
6. **Could people in the same audience want different changes?** Choose **Player study → Load six-flight example**. It starts at the first different input, 0.4 seconds into the task. Press **Play**, then **Check all profiles → Watch this pair**. Inspect two settings that disagree within one group. [Keep the groups fixed and try 24 more courses](docs/guide.md#look-for-disagreement-inside-one-audience). No volunteer or account is needed.

![A missed gate beside a successful alternative with the same timing and seed](docs/media/controls.png)

![Primary, contrast and midpoint pilots fly both versions at the same familiarity and time](docs/media/forecasts.png)

## Bring a second game

The optional adapter drives independent browser contexts using the keyboard, pointer, an observation hook and a deterministic game clock. The repository includes a second original game with three route policies. Install the pinned packages and use an installed Chrome or Edge browser. If needed, `npx playwright install chromium` installs a separate browser.

```sh
npm ci
npm run garden
```

Select **Start live test**. Check the [integration guide](docs/adapter.md) before connecting your own trusted standalone HTML game. Browser captures, controls and observations can be replayed from disk. Sky Relay has its own flight experiments, alternative control search and volunteer study. The live persona workflow has a separate offline questionnaire. Native executables, arbitrary commercial games, networked games and general-purpose vision control are outside this prototype.

![Nine independent browser sessions playing Garden Courier](docs/media/garden.png)

## Compare two builds live

Run `npm run garden:compare` after `npm ci`. Choose **Start paired test**. Nine pilots each play two versions of Garden Courier. Build B opens three passages. Watch each pair, select **Basil** and jump to the first change in **Metrics**. At step 19 the two versions of Basil stand in the same spot. One has all three flowers. The other has none.

![Basil in both garden builds at step 19 with the decisions and first differences](docs/media/pair-proof.png)

Open **Decision log** to search events or inspect the control history. The final tables show **who was affected**. On these three maps, the mailbox-first policy saved 16.7 steps on average. The closest-first policy saved 1.3. These numbers describe the routes of specific bots. [Try your own builds, reopen both recordings or check an unchanged game](docs/adapter.md#compare-two-browser-builds).

## What the evidence means

- [Eight analyses of published human data](research/study/README.md) explore preference differences, rating bias, difficulty, engagement, repeated answers and limitations of simulation.
- [Our controller experiments](research/prototype.md) found that a network matching about 85% of intended controls could still predict the opposite effect of speeding up a game. Changing the stopping rule changed the conclusion again.
- [Separating goals from steering](research/profiles.md) helped a local network preserve different choices between two simulated audiences. It still missed almost half the distinctions on the high-challenge comparison.
- [The same summaries, opposite changes](research/joint.md) tested 153,600 flights. On 92 of 128 courses two groups with identical two-interest counts could favor opposite versions by a crystal rule. Keeping the exact groups fixed reproduced that reversal on only two of 47 eligible follow-ups.
- [Audience design](research/audience.md) separates what people want, what they can do, their experience with the task and what the test asks them to do. The software keeps performance, model opinions and volunteered answers separate. No bot produces a validated human fun score.
- [The frontier review](research/frontier.md) compares available methods and research gaps. [Provider options](research/connections.md) cover subscription limits, developer APIs and local models.

## Verify and extend

Run `npm run verify` for the complete suite below except the separate replication study. The [forecast checks](docs/validation.md#reproduce-two-misleading-rankings) show how selective responses and a different audience mix can reverse a result.

```sh
npm test
npm run test:ui
npm run test:bridge
npm run test:pairs
npm run test:live
npm run test:agents
npm run test:validation
npm run verify:forecast
npm run verify:package
npm run test:project
npm run test:cards
npm run test:cards:browser
npm run replicate
```

The UI and browser tests require `npm ci` and a compatible browser. Core tests and simulation replication use only Node. For headless runs, exports and regression checks see [the command-line guide](docs/guide.md#headless-runs).

Original software, demo games, synthetic weights and documentation are open under [Apache 2.0](LICENSE). See [provenance](PROVENANCE.md) for third-party sources. Recordings can contain unreleased work. Keep them outside version control and read the [privacy and security notes](SECURITY.md) before sharing any evidence.
