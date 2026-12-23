# Contributing

A useful contribution answers a game-design question with evidence someone else can reproduce. A failed hypothesis, new game adapter or better control condition is welcome. Existing discussions and issues belong in the [project repository](https://github.com/GigantHead/The-Gauntlet).

## Local checks

Install a supported Node.js LTS and run these commands in the repository root. Use Chrome, Edge or a compatible Playwright Chromium.

```sh
npm ci
npm test
npm run format:check
npm run test:ui
npm run test:bridge
npm run test:live
npm run test:agents
npm run test:validation
npm run test:project
```

Run `npm run replicate` for changes to the physics, pilots, study procedures or published scores. It rebuilds the [simulation experiments](research/prototype.md). To repeat the secondary analyses, use the separate [data instructions](research/study/README.md). Training uses only synthetic inputs. Do not edit generated parameter modules by hand.

The [developer workflow](docs/developers.md) and [player validation protocol](docs/validation.md) have separate browser and command-line tests. For the public SDK, run `tsc --strict --noEmit --target ES2022 --module NodeNext tests/types.mts` with TypeScript 5.9 or later available. The compiler is optional. Use synthetic records only. Test duplicate, conflicting, incomplete and withdrawn answers, mismatched builds and frozen holdouts.

## Where to make a change

| Area | Entry points |
| --- | --- |
| Server, storage and review calls | `server.mjs`, `lib/library.mjs`, `lib/providers.mjs` |
| Physics, observations and control | `web/engine/course.mjs`, `pilots.mjs`, `features.mjs`, `network.mjs` |
| Recording and branch search | `web/engine/session.mjs`, `rescue.mjs` |
| Paired effects and case selection | `web/engine/analysis.mjs`, `probes.mjs`, `responses.mjs`, `worker.mjs` |
| Human-facing views | `web/app.mjs`, `room.mjs`, `dialogs.mjs`, `results.mjs`, `experiments.mjs`, `study.mjs` |
| External standalone games | `lib/bridge.mjs`, `web/external.mjs`, `examples/`, `tools/reproduce.mjs` |
| Live persona strategies and memory | `web/engine/strategy.mjs`, `lib/agent-*.mjs`, `web/live/agents.mjs`, `docs/agents.md` |
| Strategy experiments | `web/engine/strategy-match.mjs`, `web/engine/visit-comparison.mjs`, `tools/agent-study.mjs`, `tools/fit-policy.mjs` |
| Validation | `tests/`, `tools/replicate.mjs`, `research/study/` |

Paths without a directory in a row use the preceding directory. The dashboard uses browser modules and Canvas. The simulator, replay and statistics can run in Node without a DOM. A game tick is the unit of timing, an evidence ID belongs to one run, and the browser renderer must never advance simulation state.

### Evidence standards

- State your audience, the decision, the intervention and what would count against it. Distinguish player preference, ability, exposure, role and implementation.
- Keep test seeds independent of training. Compare to simple and mismatched baselines. Record how many cases were selected, omitted, timed out, never reached or declined.
- Use fixture transports for hosted providers. Test replay with the model server unavailable. Treat player memory, model fingerprints and held-out boards as part of the experimental design. Never add personal account credentials or model files.
- Include a small example or a failing test. Validate outcome invariants after replay. Update engine or schema identifiers for incompatible changes. Document any migration and preserve prior evidence rather than silently changing reference results.
- Distinguish the game-controlling agent from a critic. A claim about human enjoyment needs appropriately collected human data. A rule alert needs the triggering measurement. A negative result is valuable.
- For UI changes inspect a small screen, a large wall, focused view and a long log. Use the provided fixtures for screenshots.
- For another game, supply an original or redistributable fixture, documented observation limits and a repeatable input path. See [the adapter guide](docs/adapter.md).

### Before opening a pull request

Review the staged files. Leave out credentials, chat logs, private game builds, human responses, screenshots of third-party work, model caches, downloads and personal paths. Use aggregate examples with appropriate attribution. Explain any new dependency and its license. Describe the change, tests run, results and limits. Contributions are under the repository's [Apache 2.0 license](LICENSE). Keep third-party attribution intact and update [provenance](PROVENANCE.md) where needed.
