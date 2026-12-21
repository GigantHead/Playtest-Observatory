# Connect a standalone browser game

[Home](../README.md) · [Example game](../examples/garden.html) · [Example policies](../examples/garden.mjs) · [Browser driver](../lib/bridge.mjs)

The adapter uses independent browser contexts, normal keyboard and pointer input, and an explicit game clock. Each step produces an image, a reported state and the events since the previous observation. The game determines the outcomes. The pilot module decides which inputs to try and which metrics matter.

**Use only trusted local code.** The game must be a self-contained HTML file. The pilot module runs as ordinary JavaScript in Node with your user permissions. A browser context, offline mode and request filters are useful for repeatability. They do not make untrusted code safe. Do not use production accounts, live service games or confidential test data in an environment you do not control.

## Try the complete example

From the project root, with Node.js and an installed Chrome or Edge browser, run the following. [Playwright browser setup](https://playwright.dev/docs/browsers) describes installing Chromium with `npx playwright install chromium` if needed.

```sh
npm ci
node server.mjs --game examples/garden.html --pilot examples/garden.mjs --runs artifacts/garden --seed 1 --open
```

Click **Start live test**. Three navigation policies inspect the same three maps. Each agent uses breadth-first search for a path to its chosen target. One takes the nearest flower, one checks the mailbox first and one visits a distant flower. Click any screen to see its goal, inputs, measurements and state. Pause, advance one step, resume or finish early. Actions already in flight can complete before a pause. The local server keeps running when the dashboard tab is hidden. Stop with the controls or Ctrl+C in the server terminal.

Open **Game log** for the decisions, status and events. **Results** reports totals and per-group means of numeric metrics. A terminal state may be a win or loss. Read the terminal reason. A pilot that finished early holds its last screenshot and contributes no further active samples. The CSV and run JSON omit image payloads. The full recording stays under the chosen local directory. **Recordings** lists previous sessions with the exact same game file hash, including replays. Opening an older recording leaves any ongoing run alone.

**Review** prepares a manually shareable excerpt of a chosen interval. Pick the fields and read the preview first. Opening an evidence link selects the actual active capture even for pilots that finished early. [Review details and privacy](reviewers.md#review-a-connected-browser-game).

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
| `ms`, `goal`, `reason` | Override step duration from 1 to 2,000 ms. Supply a short goal and observable rationale. The step order is release, tap, click, press, advance, observe. |
| `measure(context)` | Called at step zero and after inputs. Also receives cumulative event `counts`. Return up to 14 finite numeric `metrics`, `status`, `terminal` and an array of up to ten short `alerts`. Keep measurement independent of private decision memory for replay. |

The step limit is 2,400. Each active round drives all lanes and waits for the slowest. The supplied browser controls depend on an installed browser, a working canvas and responsive hooks. A slow or stalled game can delay other lanes. Use a separate production build and an independent real-time measurement for input lag, frame pacing, CPU and GPU load. The timing percentiles here include input, browser scheduling, screenshots and observation work. They are capture costs.

## Replay and verify

Each UUID folder contains `manifest.json`, one `frame-NNNNN.json` per captured round, opening and closing JPEGs and a final `report.json`. The report contains inputs, events, timing and metrics. Frame files also include states and images. Full sessions may occupy hundreds of megabytes. Check free space, preserve evidence you need, then remove unneeded session folders from local storage with the server stopped. The default root is `~/.playtest-observatory/game-runs`. The example above uses `artifacts/garden` instead.

Replace `RUN_ID` with the directory name from a completed session.

```sh
node server.mjs --archive artifacts/garden/RUN_ID --open
node tools/reproduce.mjs --game examples/garden.html --pilot examples/garden.mjs --archive artifacts/garden/RUN_ID --runs artifacts/garden
```

The first command only views recorded states and images. The second checks the hashes, launches fresh contexts, feeds the recorded controls instead of calling the original decision function, and compares state, events, control plan, simulated timing, metrics, status and alerts step by step. It saves a separate run and `reproduction.json` with counts and the first difference. A mismatch returns a nonzero status. Terminal holds are excluded. This does not compare pixels, audio, physical feel or wall-clock timings. An archive without the original files is viewable but cannot be re-executed.

The [end-to-end test](../tests/bridge.mjs) exercises all nine sessions, pause, step, results, the recording browser, input reproduction, build mismatch and a malformed frame. In the seed-1 example the nine pilots finished by step 50 and the cold reproduction matched all 351 active observations, excluding 108 held frames.
