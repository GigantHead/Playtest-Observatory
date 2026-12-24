# From a game build to a reproducible playtest

[Home](../README.md) · [Game adapter](adapter.md) · [Model setup](agents.md) · [Validate against players](validation.md) · [Privacy](../SECURITY.md)

Use this workflow to catch a regression, compare two play styles or decide which sessions merit a closer look. A scan can fail a build on an objective gameplay rule. A difference between two agents is a question for investigation.

## First run

Use a local folder outside shared storage. Install a current Node.js LTS, version 20 or later. Use Chrome, Edge or a Playwright Chromium installation. If needed, run `npx playwright install chromium` after installing the package. You need a desktop browser with sandbox support. The command line drives it headlessly.

From the source ZIP or a checkout of [The Gauntlet](https://github.com/GigantHead/The-Gauntlet), run the following.

```sh
npm ci --ignore-scripts
npm run gauntlet -- init courier
npm run gauntlet -- doctor courier
npm run gauntlet -- scan courier
npm run gauntlet -- open courier
```

In the studio, start a live test to watch the first group. Click a portrait to inspect the agent’s current goal. Select **Agents → Scout** for the built-in CPU learner. Choose **Validate agents → Try a worked example** to see the analysis with invented data. Press Ctrl+C in the terminal to stop the studio.

For use in an existing project, download [the installable package](https://github.com/GigantHead/The-Gauntlet/releases/download/v0.8.0/the-gauntlet-0.8.0.tgz) into that project. Install the local file after checking it against the release checksums.

```sh
npm install --save-dev --ignore-scripts ./the-gauntlet-0.8.0.tgz
npx gauntlet init courier
npx gauntlet doctor courier
npx gauntlet scan courier
```

The package is distributed as a GitHub release asset. Use the local install above before invoking `npx`. No global install, hosted model, account, weights or GPU is required. The initial dependency or browser installation can need internet access. The rest of this guide uses `npx gauntlet`. When working in the source tree, substitute `npm run gauntlet --`.

## Know what is running

| Command | Work performed | Output |
| --- | --- | --- |
| `init courier` | Creates a new directory with one demo, one pilot, a build rule and an editable audience. Refuses an existing directory. | `gauntlet.json`, `garden.html`, `routes.mjs`, `audience.json`, README and ignore file |
| `doctor courier` | Loads the trusted pilot and probes the game for up to five ticks with one player. Checks actual hooks, numeric metrics and pilot coverage. | Terminal diagnostics, no images or memory |
| `scan courier` | Pairs Native and Scout on identical fresh players and boards. | Offline brief, AI prompt, private JSON, CSV, JUnit XML and a shortlist under `.gauntlet/scans` |
| `open courier` | Runs the local studio. Saves live recordings and memory in the project. | Loopback URL, `.gauntlet/runs` and `.gauntlet/library` |
| `study courier` | Practices once, then compares a fresh start and a returning start on a second board per controller. | Brief and prompt alongside the validated groups in `.gauntlet/runs/agent-studies`. Separate forecast kit under `.gauntlet/forecasts` |
| `freeze courier --study ID` | Rechecks the group records and recomputes the forecast for a compatible completed study. | A new kit. Choose `--out new-folder` if the default already exists. |
| `play courier --study ID` | Opens the optional Garden Courier sample for keyboard play. Checks the demo build and serves only bundled assets on loopback. | Voluntary local response download |
| `score --forecast FILE --responses FOLDER` | Checks local player files against the frozen forecast without executing the pilot or launching a model. | Private aggregates in JSON and CSV |

Use `--json` for machine output. Run `npx gauntlet --help` for command options. The directory defaults to the current directory except for `init`, which requires a new folder. Project paths in `gauntlet.json` are relative to its containing folder. Command-line paths such as `--agents`, `--out` and `--responses` are relative to the current terminal directory. Use a fresh output directory for every run.

**What to expect in the starter.** Four activities get four simulated players each, split into groups of eight. The default scan runs 32 sessions. The study runs 96. The rule requires a delivery from at least 75% of each controller’s players. A controller can pursue a different goal without pressing a different key. Check the input comparison as well as the decision log. The simple puzzle can produce identical retry rates across activities. That is a useful warning about the limits of that experiment.

## Start with the brief

Read `brief.html` and select a persona. In **Results** you can jump directly to an example. **Inspect evidence** opens the underlying tables and exports. **Study** also prints the private brief path separately from the forecast kit. See [briefs, game vocabulary and selective review](brief.md) for the local-only `--review-planner` option. Add `--verbose` on a scan or study for progress after every group.

## Review the first different input

```sh
npx gauntlet scan courier --group 1 --record --out first-review
npx gauntlet open courier --review first-review
```

The second command opens a paired replay near the first alert or different input. Choose `--case 2` to inspect another item in the report’s `priority` list. Without any flagged cases the first player is shown. Keep `.gauntlet/runs` alongside the report. A recorded scan saves full screenshots and state, which can be large and sensitive. Without `--record`, a scan keeps measurements only. Start a targeted recording before changing the game files or browser.

The scan orders cases by pilot alerts, measurements outside a target, opposite first choices, open choices and changes in inputs. It retains the first 20 cases and the full per-player table. For example, a single player below a 75% pass threshold can appear in the shortlist even when the rule passes for the group. The global result covers every selected player. `--group N` limits both the run and the pass criteria to that group alone.

## Connect your game

Start with a copy of `courier`. A project runs arbitrary JavaScript from its pilot with normal Node permissions. Review the code and paths before running anything. Point the file paths at a trusted standalone test build and a pilot written for it. Retire the demo delivery rule when changing games.

```json
{
  "schema": "the-gauntlet/project/1",
  "game": "garden.html",
  "pilot": "routes.mjs",
  "audience": "audience.json",
  "board": 641,
  "checks": 3,
  "assertions": [{ "metric": "deliveries", "min": 1, "share": 0.75 }]
}
```

1. **Expose a test-only clock and observation.** The browser loads a single HTML file with `?test=1&seed=N`, blocks additional network resources and uses isolated profiles. Read a stable seed, isolate saves and disable real-time updates, payments and analytics in test mode. Implement `window.render_game_to_text()` and `window.advanceTime(ms)`. Return just enough structured state to decide and measure. Keep private data out. The adapter can select alternate hook names.
2. **Write the pilot.** Start from [routes.mjs](../examples/routes.mjs). `decide` receives the visible game state, player profile, current goal and a per-lane scratch object. It returns real keyboard or pointer input. `signals` translates actual game events into learning cues. `measure` returns numeric metrics, optional alerts and status. Keep custom logic in the pinned pilot file. Changes to transitive imports, external weights or a local service may require an additional revision record of your own.
3. **Describe limits.** Fill in six tactic descriptions and list unsupported card IDs. Only emit `finish` when a real ending offers a voluntary choice, then `start` when another attempt actually begins. Auto-advance, forced respawn and a timed-out screen cannot demonstrate willingness to retry. If there is never a free choice, use gameplay metrics and leave retry coverage empty.
4. **Pick an audience.** Open **Audience**, adjust weights, variations, skill and group size. Export the audience and replace `audience.json`. Use adaptive mode with offset zero. Keep the roster seed fixed when comparing controllers. Use a different board seed in `gauntlet.json`. A shared board isolates behavior. Varied boards widen coverage. The pilot’s ability to see a map and plan a route is part of the experiment.
5. **Verify.** Run `doctor`, then a short `scan` and compare the replay with a manual attempt. Increase the time budget or number of players only after the decisions and measurements make sense.

Read the [adapter contract](adapter.md) for input fields, screenshots, deterministic replay and testing two game builds. This release requires instrumented standalone HTML games. A native engine needs its own integration.

## Reproduce a real gameplay failure

The [Signal Pier exercise](../examples/signal-pier/README.md) puts a one-character defect in a local copy of an instrumented game. From a checkout containing that example, run `node examples/signal-pier/exercise.mjs` after installing dependencies. Or [download the separate exercise](https://github.com/GigantHead/The-Gauntlet/releases/tag/signal-pier-v1) to use it with the v0.8.0 package.

The first scan should fail. The second checks the fix on the same boards. The exercise verifies matching inputs through each first signal, checks which players got stuck and produces a portable replay. The replay includes images of the game. Treat it as private evidence for your own builds.

## A meaningful build check

Each rule has a metric, at least one inclusive bound (`min` or `max`) and a required share greater than zero and at most one. Every controller must satisfy every rule. The metric must exist and be finite for every player, even if the required share is smaller. The measurement is taken at the first ending or the final observed active tick when no ending occurred. Pilot alerts across the entire scan fail the check. Use `"assertions": []` if only those alerts should gate a build.

```sh
npx gauntlet scan courier --out test-results/gauntlet
```

On a fresh runner, publish `test-results/gauntlet/junit.xml` only to a private test viewer. Keep an access-controlled copy of `summary.json` and `players.csv` if needed. An existing output folder is never overwritten.

| Exit | Interpretation |
| --- | --- |
| 0 | The command completed and any selected scan checks passed. A score can legitimately have zero eligible responses. |
| 1 | Invalid inputs, missing hooks, model failure, missing evidence, incomplete run or another execution error. A complete report may be unavailable. |
| 2 | Scan finished and at least one gameplay rule or pilot alert failed. Review the saved evidence. |

Use a local browser in a sandbox-capable environment with a non-root user. Keep the project, browser version and lockfile consistent across runs. The scan fails on missing planner decisions instead of silently counting fallback play as successful inference. Different controls alone never fail a build.

## Spend model time where it helps

Native is the existing adaptive controller. Scout is an in-process learner that updates goal preferences from prior successes and setbacks. Both run for free on the CPU. Each additional planner sees a compact structured packet at bounded checkpoints and chooses a goal. The pilot still supplies movement and button inputs. None of these models sees your volunteers’ files.

```sh
npx gauntlet scan courier --group 1 --planner ollama=your-installed-model:tag
npx gauntlet study courier --agents profiles.local.json --planner local-id
```

Replace the example model names. The first example requires an installed, locally served Ollama model. The second uses a profile you supply, such as a JSON matrix, a policy service or a compatible local model server. Both commands retain Native and Scout. Repeat `--planner` to add up to five other local controllers. Avoid adding a service unless you know how it handles data. See [model protocols, custom training and optional provider sign-in](agents.md). Only `open --online` exposes remote planner options in this workflow. A remote run also requires explicit review. Provider charges and policies can apply.

For a small model budget the scan suggests a fifth of the groups, rounded up. It puts groups with more opposing CPU retry decisions first, followed by unresolved pairs, players with any changed controls, mean fraction of changed inputs and finally the earlier group number. This ordering only uses the two CPU runs. Keep some randomly selected groups in your review. If you run a full study with a third controller, **Agent studies** shows how many changes and opposite choices the shortcut would have missed. That check is retrospective. Biased samples are unsuitable for estimating overall rates.

For a study that saved measurements only, open **Agent studies → Compare the same players → Watch group**. Choose side A or B to record a new local visit, focused on that player. The rerun checks the study’s game, pilot, engine, browser, roster, controller, board and initial memory. Practice and fresh runs ignore the memory bank. Returning runs read it without writing. A matching start cannot guarantee identical outputs from a model. Use the original recording when you need to see the original inputs.

## Test forecasting separately

```sh
npx gauntlet study courier
npx gauntlet open courier --study STUDY_ID
```

Use the printed ID in place of `STUDY_ID`. Practice updates a dedicated local memory bank. Fresh visits ignore prior experience. Returning visits read the same saved practice without overwriting it. Only fresh visits contribute to the frozen first-choice forecast. Study outputs do not assert that anyone would return voluntarily. See [the player validation guide](validation.md) for collecting consent, deriving events, tracking uncertainty and comparing held-out answers.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| No compatible browser | Install a browser, check that Chromium sandboxing is supported and run `doctor` again. |
| Missing hooks or a blocked resource | Open the test build with `?test=1&seed=641`. Verify that it embeds assets, supplies the two hook functions and returns valid structured state. |
| No changed controls | Compare the decision log and the actions separately. A pilot can keep its current target through a new goal. Give meaningful choices at forks. |
| No eligible retries | Allow time to finish and confirm a new start. Check the pilot’s supported activities and first-visit coverage. |
| No eligible player answers | Choose the appropriate source. The default is game events. Check study fingerprint, first visit, supported activities and the exclusions. |
| Old study missing | Open the matching HTML, pilot, agent revision and browser records. To score without the original setup, load the saved forecast or use `score`. |
| Local model unavailable | Check that weights are installed locally, the server and model ID match, and cloud redirection is disabled. The built-in pair works without it. |
