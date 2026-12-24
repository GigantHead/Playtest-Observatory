# Signal Pier

**[Open the exercise release](https://github.com/GigantHead/The-Gauntlet/releases/tag/signal-pier-v1)** · [Developer guide](https://github.com/GigantHead/The-Gauntlet/blob/v0.7.0/docs/developers.md) · [Adapter contract](https://github.com/GigantHead/The-Gauntlet/blob/v0.7.0/docs/adapter.md)

A ferry needs light to reach the pier. The game promises that six cells will power the beacon. A single missing equals sign lets a player with seven cells finish while a player with exactly six stays stuck. This exercise takes a small browser game through a real failing build check, the fix and a matched replay.

## See it without installing anything

Download **Signal-Pier.html** from the exercise release and open the saved file in a browser. Both sides are recorded screens. Click **Replay**, move the slider or step by hand. Try P03 or P10 and switch between Native and Scout. Use **Jump to first difference** to find where the controllers chose different moves. The buttons labelled **Six cells** and **Seven cells** pick an example from each outcome.

The **Signal-Pier.zip** download also contains the playable game. Open `pier.html` in your browser. Press Left for one reliable cell, or Right for two when the current is strong. Press Enter to signal and R after a win to start again. You can also click or tap the controls. Press Left six times and then Enter. The included game has the fix.

## Rebuild the comparison on your PC

Use Node.js 20 or later and a sandbox-capable installation of Chrome, Edge or Playwright Chromium. Keep the project in a local folder. Only run trusted pilots. The pilot is executable JavaScript with the permissions of your Node process.

**From the exercise ZIP**, verify the downloads using the release checksums. Place [the-gauntlet-0.7.0.tgz](https://github.com/GigantHead/The-Gauntlet/releases/download/v0.7.0/the-gauntlet-0.7.0.tgz) next to `exercise.mjs`. Run these commands from that folder.

```sh
npm install --save-dev --ignore-scripts ./the-gauntlet-0.7.0.tgz
node exercise.mjs
```

**From the repository**, use the `signal-pier-v1` tag or a checkout containing this example. From its root, run the following.

```sh
npm ci --ignore-scripts
node examples/signal-pier/exercise.mjs
```

The first install may need the internet. If no compatible browser is available, install Chromium with `npx playwright install chromium` after installing the package. The scans use the two built-in CPU controllers. They require no model download, login, cloud service or API key.

## Read the evidence

The exercise creates a new, private `.gauntlet/pier-…` directory each time. It keeps the original files intact. It runs two `scan --record` commands with the same 16 simulated players, boards and pilot. Each controller gets a fresh start. The first scan deliberately returns **2**. The second should return **0**. The exercise itself returns **0** when both results match expectations and the replay checks pass. It prints a path to a new offline HTML report.

| Build       | Win condition | Native passed | Scout passed |
| ----------- | ------------- | ------------: | -----------: |
| Broken copy | `charge > 6`  |        8 / 16 |       6 / 16 |
| Fixed copy  | `charge >= 6` |       16 / 16 |      16 / 16 |

These are measured results from v0.7.0 on this fixture. The exercise checks the observed outcomes and each pair's inputs through the first Enter. It checks the game state before that input and shows the response on both sides. A replay stops at the first Enter. The original scans can continue for up to 16 steps.

Look in `broken/checks` and `fixed/checks` under the printed directory. Compare `players.csv` by controller, player and board. In the broken copy every failure has `metric.cells` equal to six and a positive `metric.rejected`. The pilot keeps asking to light the beacon once it has enough charge. A human could try collecting another cell. This is evidence of a rule defect, with no estimate of how many people would encounter it.

For a real build, run `gauntlet scan` directly so a failing rule reaches your build system. Use `summary.json` for evidence and `junit.xml` for a test viewer. A command error returns **1**. Keep local output, game files and responses private. The offline report embeds screenshots, including any private content visible on that screen.

## Adapt the example

- `pier.html` exposes a structured observation, event queue and manual step hook only in test mode. Inputs advance this turn-based game.
- `pilot.mjs` chooses key presses, interprets game events and measures the outcome. The controllers read structured state. This exercise does not test whether people notice the instructions.
- `audience.json` sets a fixed roster, four starting interests and their skill mix. The audience is for coverage. It carries no population weights from player studies.
- `gauntlet.json` requires success and zero rejected signals for every simulated player. Replace those rules with the expectations of your own game.
- `exercise.mjs`, `report.mjs` and `viewer.txt` reproduce this specific experiment. They assume the Signal Pier rules, controls and game states. Use the general CLI and the adapter guide for a different game.

Signal Pier and its original illustration code are part of The Gauntlet. Licensed under Apache 2.0. The exercise includes no third-party game assets or player responses.
