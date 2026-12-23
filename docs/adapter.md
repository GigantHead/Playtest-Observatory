# Connect a standalone browser game

[Home](../README.md) · [Example game](../examples/garden.html) · [Example policies](../examples/garden.mjs) · [Browser driver](../lib/bridge.mjs)

The adapter uses independent browser contexts, normal keyboard and pointer input, and an explicit game clock. Each step produces an image, a reported state and the events since the previous observation. The game determines the outcomes. The pilot module decides which inputs to try and which metrics matter.

**Use only trusted local code.** The game must be a self-contained HTML file. The pilot module runs as ordinary JavaScript in Node with your user permissions. A browser context, offline mode and request filters are useful for repeatability. They do not make untrusted code safe. Do not use production accounts, live service games or confidential test data in an environment you do not control.

## Choose a controller

Use [live personas](personas.md#give-the-agents-a-game) for an adjustable audience, learning within a session, matched adaptive and fixed runs and optional feedback. Use the fixed-lane interface below for hand-authored pilots, including synchronized comparisons of two builds. The two experiments answer different questions.

## Try the complete example

From the project root, with Node.js and an installed Chrome or Edge browser, run the following. [Playwright browser setup](https://playwright.dev/docs/browsers) describes installing Chromium with `npx playwright install chromium` if needed.

```sh
npm ci
node server.mjs --game examples/garden.html --pilot examples/garden.mjs --runs artifacts/garden --seed 1 --open
```

Click **Start live test**. Three navigation policies inspect the same three maps. Each agent uses breadth-first search for a path to its chosen target. One takes the nearest flower, one checks the mailbox first and one visits a distant flower. Click any screen to see its goal, inputs, measurements and state. Pause, advance one step, resume or finish early. Actions already in flight can complete before a pause. The local server keeps running when the dashboard tab is hidden. Stop with the controls or Ctrl+C in the server terminal.

Open **Game log** for the decisions, status and events. **Results** reports totals and per-group means of numeric metrics. A terminal state may be a win or loss. Read the terminal reason. A pilot that finished early holds its last screenshot and contributes no further active samples. The CSV and run JSON omit image payloads. The full recording stays under the chosen local directory. **Recordings** lists previous sessions with the exact same game file hash, including replays. Opening an older recording leaves any ongoing run alone.

**Review** prepares a manually shareable excerpt of a chosen interval. Pick the fields and read the preview first. Opening an evidence link selects the actual active capture even for pilots that finished early. [Review details and privacy](reviewers.md#review-a-connected-browser-game).

## Compare two browser builds

First define the audience and task. For example, do people who check the exit first encounter more backtracking than people who collect nearby items? To test the mechanical part of the question, try two route policies on the same maps. Measure steps, completion and collisions. A shorter trip could remove a frustrating obstacle or an enjoyable puzzle. A preference claim requires evidence from players.

After `npm ci`, run `npm run garden:compare`. Choose **Start paired test**. The [demo builder](../tools/garden-pair.mjs) removes three bushes in the middle row. Scoring, flower positions, inputs and seeds stay fixed. A is the original garden. B has the new crossing. The separate browser sessions run up to 12 pairs at a time. Each pilot chooses actions independently in response to the game it sees. At each step the comparison waits for both sides.

![Nine pairs of Garden Courier screens after 19 moves. Basil on the right of the center row has zero flowers on A and three on B.](media/pair-overview.png)

### Follow one change through a run

1. Track **flowers** and select **Basil**, the third mailbox-first pilot. Choosing a tile freezes the view at the step you clicked. A live test continues in the background. Choose **Back to live** to follow it again. Pause the test itself for single steps.
2. The first **State** difference at step 0 comes from the map. The first **Controls** difference is at step 1. The first **Metrics** and **Events** differences at step 3 show one flower picked on B. **Inspect data** shows the observations and the pilot's stated reason. Screen images are available for visual inspection. No pixel comparison is performed.
3. Open **Decision log** and choose **With events**. Search for `picked` or an arrow key. The chart uses the selected measure and all active steps in this snapshot. The filter changes the list. A gap or an early finish ends a line. Select a row to go to its captures. Reopen the log to refresh it during play.
4. At step 19 the two pilots stand on the same cell with zero and three flowers, respectively. B wins at step 20. Its held image stays visible as A continues to step 48. This pair has 21 shared observations including step zero. The comparison reports differences only when both sides took an active sample. Each log entry after the first finish includes only the side still active.

![Decision log with the two flower counts, a chart, controls and event links](media/pair-log.png)

At the end, set **Measure** to **steps**. The results use each pilot’s last active sample, independent of the step you are viewing. Only pairs with a numeric value on both sides enter the mean for a measure. A positive change means B had more. Check status and terminal counts before treating shorter time or fewer steps as a benefit. A loss can take less time than a win.

| Route policy | A mean steps | B mean steps | Mean change B − A | Fewer / same / more steps |
| --- | ---: | ---: | ---: | ---: |
| Closest first | 22.67 | 21.33 | −1.33 | 2 / 1 / 0 |
| Mailbox first | 46.67 | 30.00 | −16.67 | 3 / 0 / 0 |
| Longest route | 44.67 | 37.33 | −7.33 | 3 / 0 / 0 |

Means above are rounded separately. All 18 sessions won without collisions. The [browser test](../tests/pairs.mjs) checks the nine paired outcomes on seeds 1–3, including 351 active samples on A and 275 on B. Each policy saw just three maps. Repeat on previously unseen seeds before drawing conclusions about a wider set of levels.

### Use your own builds

```sh
node server.mjs --game builds/a.html --against builds/b.html --pilot pilots.mjs --seed 17 --runs artifacts/pairs --open
```

Use identical files on both sides for a repeatability check before changing the game. Start small with `--count 1`. Two builds require up to twice the browser contexts, capture work and disk space. Keep per-pilot state inside `memory`. The module entry is loaded separately for each side, but imported helpers can share state in the same Node process. Use seeded choices. Control for unintended changes to map generation, hook names, units, timing, task definitions and end conditions.

**Recorded steps and game time are different.** The comparison aligns step numbers. A timing difference flags unequal requested durations or accumulated time. Check both clocks. Once controls or their timing change, a later difference can reflect both the game change and the pilot's response. To isolate how one fixed input sequence behaves, write a pilot whose decisions depend only on step and seed.

Expand **Recording IDs and file hashes** at the bottom. Each side has a separate folder. In the JSON export the IDs are `sources[0].id` and `sources[1].id`. Replace the example folder names with those IDs to open both recordings together.

```sh
node server.mjs --archive artifacts/pairs/RUN_A --against artifacts/pairs/RUN_B --open
```

Both folders must be complete, either at budget or with all pilots finished. Pairing checks the pilot entry hash, browser version, mode, viewport, seed, count, step duration and budget, then checks the assignments and per-pilot seeds. It reads the frames and checks the matching log entries before serving. A stopped test is still reviewable one side at a time. Separate recordings can also be compared if they meet these conditions. Matching settings cannot prove the same semantic meaning or verify the authenticity of a recording.

**Export** provides a summary JSON and a CSV with a row per pilot and reported final metric. Review IDs, labels, status, question and numbers before sharing. Exports omit image payloads, raw state and individual control histories. Keep both recording folders to recover the full comparison. The [unit tests](../tests/pairs.test.mjs) cover holds, missing values, bad data and mismatched settings.

## What the game supplies

Build a separate local HTML file with scripts, fonts and artwork embedded. Relative network resources and external services are unsupported. The driver appends `?test=1&seed=N`. In test mode disable wall-clock updates, initialize from the seed and expose these functions.

```js
// Adapt the names on the right to the game's own API.
window.__PLAYTEST_EVENTS__ = []
window.render_game_to_text = () => JSON.stringify({
  phase: game.phase,
  x: game.player.x,
  checkpoint: game.checkpoint,
  score: game.score
})
window.advanceTime = ms => {
  game.advanceFixedTime(ms)
  game.render()
}
```

The observation may also return an object. Use JSON-compatible, finite, bounded values. Append events such as `{type: "checkpoint", tick: 720, number: 3}` to the optional array. Keep one ordered, append-only list per session. Include the game's own tick if an exact time matters. Events observed in one capture interval can have different original times. Avoid logging credentials, chat, names or unnecessary personal data.

Separate data available to the pilot from privileged observer information. The current driver hands the entire reported state to the local module. The module must enforce any limits on the pilot's knowledge. When a bot can read positions or a map directly, label the result accordingly. This adapter cannot establish visual legibility or the ability of a new player to discover a control.

## What the pilot supplies

Create a trusted `.mjs` file. This small example is a no-input control and a forward probe. Use the complete [Garden Courier module](../examples/garden.mjs) for a working policy.

```js
export const spec = {
  title: 'Checkpoint test',
  revision: 'test-build-1',
  question: 'Does standing still earn progress? Can forward input reach a checkpoint?',
  width: 960,
  height: 540,
  viewport: { width: 1280, height: 800 },
  stepMs: 125,
  steps: 120,
  lanes: [
    { name: 'Still', audience: 'Control', lens: 'No input' },
    { name: 'Scout', audience: 'Explorer', lens: 'Forward' }
  ]
}

export function decide({ id, state }) {
  if (!id) return { goal: 'Observe idle behavior', reason: 'No input control' }
  return {
    hold: ['ArrowRight'],
    goal: 'Advance to a checkpoint',
    reason: 'Current checkpoint ' + state.checkpoint
  }
}

export function measure({ id, state }) {
  return {
    metrics: { score: state.score, checkpoint: state.checkpoint },
    status: state.phase,
    terminal: ['won', 'lost'].includes(state.phase),
    alerts: !id && state.checkpoint > 0 ? ['Progress with no input'] : []
  }
}
```

Run `node server.mjs --game path/to/build.html --pilot path/to/pilots.mjs --open`. Quoted paths work for filenames with spaces. The dashboard cannot choose a local script for you. The process pins the HTML and the pilot entry file by SHA-256. Restart it when either changes. Imported dependencies and browser versions are not pinned by those two hashes. Keep them with your revision.

| Interface | Meaning |
| --- | --- |
| `spec.lanes` | One through twelve pilots. `--count N` uses the first N. Each optional `seedOffset` adds an integer to the base seed. Give matched groups the same seeds. |
| `spec.state`, `spec.advance`, `spec.events`, `spec.canvas` | Optional replacement names for the hooks and a CSS selector for the target canvas. Defaults appear in [bridge.mjs](../lib/bridge.mjs). |
| `decide(context)` | Called on each prior observation until terminal. Receives `id`, `profile`, `seed`, per-lane `memory`, `state`, fresh `events`, completed `step` and `elapsed` simulated milliseconds. It may return a promise. |
| `hold`, `tap` | Keys to keep down and individual key presses. Omitted held keys are released. Supported inputs include arrows, letters, digits, Enter, Space, Escape, Shift, Tab and Backspace. Do not hold and tap the same key. |
| `clicks` | Array of up to 20 `{x, y, button}` entries, in game pixels from the canvas top left. Default button is left. The driver scales to the actual element. Account for letterboxing inside a canvas yourself. |
| `point` | Optional `{x, y}` move in canvas coordinates. Only enable `spec.fixedCanvas` if its on-page rectangle cannot move or resize during play. |
| `button` | Key in the trusted pilot's `spec.buttons` selector map. The browser clicks that visible button. Only configured keys are accepted. |
| `ms`, `goal`, `reason` | Override step duration from 1 to 2,000 ms. Supply a short goal and observable rationale. The step order is release, tap, named button, pointer move, canvas clicks, hold, advance, observe. |
| `measure(context)` | Called at step zero and after inputs. Also receives cumulative event `counts`. Return up to 14 finite numeric `metrics`, `status`, `terminal` and an array of up to ten short `alerts`. Keep measurement independent of private decision memory for replay. |

The step limit is 2,400. Each active round drives all lanes and waits for the slowest. The supplied browser controls depend on an installed browser, a working canvas and responsive hooks. A slow or stalled game can delay other lanes. Use a separate production build and an independent real-time measurement for input lag, frame pacing, CPU and GPU load. The timing percentiles here include input, browser scheduling, screenshots and observation work. They are capture costs.

## Replay and verify

Each UUID folder contains `manifest.json`, one `frame-NNNNN.json` per captured round, opening and closing JPEGs and a final `report.json`. The report contains inputs, events, timing and metrics. Frame files also include states and images. Full sessions may occupy hundreds of megabytes. Check free space, preserve evidence you need, then remove unneeded session folders from local storage with the server stopped. The default root is `~/.playtest-observatory/game-runs`. The example above uses `artifacts/garden` instead.

Replace `RUN_ID` with the directory name from a completed session.

```sh
node server.mjs --archive artifacts/garden/RUN_ID --open
node tools/reproduce.mjs --game examples/garden.html --pilot examples/garden.mjs --archive artifacts/garden/RUN_ID --runs artifacts/garden
```

The first command only views recorded states and images. The second checks the hashes, launches fresh contexts, feeds the recorded controls instead of calling the original decision function, and compares persisted state, events, control plan, simulated timing, metrics, status, alerts, event totals and any persona state step by step. For a persona run this also requires a matching learning-model hash. Reproduction reuses actions and recomputes signals. It does not ask the policy to choose the actions again. It saves a separate run and `reproduction.json` with counts and the first difference. A mismatch returns a nonzero status. Terminal holds are excluded. This does not compare pixels, audio, physical feel or wall-clock timings. An archive without the original files is viewable but cannot be re-executed.

The [end-to-end test](../tests/bridge.mjs) exercises all nine sessions, pause, step, results, the recording browser, input reproduction, build mismatch and a malformed frame. In the seed-1 example the nine pilots finished by step 50 and the cold reproduction matched all 351 active observations, excluding 108 held frames.
