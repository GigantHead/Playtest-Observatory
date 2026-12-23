# Agents and memory

[Home](../README.md) · [Audience design](personas.md) · [Connect your game](adapter.md) · [Data handling](../SECURITY.md) · [Sky Relay reviewers](reviewers.md)

For a repeatable project, start with [the developer commands](developers.md). The [validation guide](validation.md) explains how to freeze the comparison before asking for voluntary player feedback.

## First test on a PC

Install a current Node.js LTS and have Chrome, Edge or Playwright Chromium available. From the extracted project directory run the following commands. The live browser runner uses the pinned Playwright package. The two built-in agents need no other service, account, GPU or model download.

```sh
npm ci
npm run personas
```

This opens Garden Courier with a persona-aware pilot. To use your own instrumented browser game, replace the two example paths in `node server.mjs --open --game examples/garden.html --pilot examples/garden-personas.mjs`. [A pilot](adapter.md) maps observations to simulated experience and turns goals into legal controls. Sky Relay and ordinary pilots without live personas use their existing controls.

1. Choose **Audience → Arcade regulars** and leave Adaptive on. Start small. Two screens and a short test make it easy to inspect every decision.
2. Open **Agents** and choose **Scout**. Select **Remember visits** and enter `Practice` as the bank name. Leave the board seed blank. Press **Start live test** and let it finish.
3. Open **Results**. Inspect a choice and compare the planner's goal with the one the pilot would have picked at that moment. Use **Run native baseline** for an unassisted comparison.
4. Return to **Agents** with the same settings. Select **Read only → Inspect players**. Set a different board seed. Play and inspect the new starting skill, remembered discoveries and changed inputs.
5. For a controlled test, choose **New comparison**. Select a different board seed and **Start local study**. The study uses a separate bank. Open **Agent studies** to return to it.

![The strategy selector and player memory settings](media/agents.png)

## Who controls the game?

| Choice | What runs | What to expect |
| --- | --- | --- |
| Native | Original adaptive player and pilot | Baseline. No other model. Memory is optional. |
| Scout | A lightweight online learner on the CPU | Balances priorities, current signals, earlier outcomes and a bonus for less tried goals. |
| JSON weights | A local six-output linear policy | Use the example or fit a small policy from your own examples. |
| Ollama or LM Studio | A local server that you start | Select weights suited to your machine. |
| Custom policy | Your own separate service | Support non-language models or special inference code. |
| Remote provider | A compatible model API or gateway | Requires explicit enablement, per-run confirmation and any provider charges. |

The pilot controls motion, timing, attempts and retry decisions. The optional planner picks a temporary goal. This separation keeps the same mechanical skill model on both sides of a comparison. A planner that agrees with Native can still affect later behavior by holding a goal longer. Some games may ignore particular goals. Verify actual inputs before drawing conclusions.

One to eight checkpoints per player are available, with four by default. Each time window favors an event such as discovery, a setback or a breakthrough, then falls back to a scheduled decision. The game clock waits while the server processes requests in sequence. A goal expires after about ten seconds of game time or at an attempt boundary. Short sessions can use fewer calls. Plan for extra wall time, especially when loading weights for the first time.

Scout uses a smoothed fraction of favorable observations for each goal, `(positive + 1) / (positive + negative + 2)`. Its score combines 72% of current priority, a goal-specific term, 32 times the difference between that fraction and 0.5, and `16 / sqrt(1 + observations)`. Experience is credited to the previous goal. This is a transparent model assumption. A favorable observation can reflect skill, level design or chance.

## What carries over

**Fresh every time** ignores the bank. **Read only** uses prior visits when a matching player exists. **Remember visits** loads matching players and commits a visit only after successful completion. A deliberate stop, failed planner call, replay or conflicting update leaves that run's memory uncommitted. Use **Inspect players** before clearing a lineup.

Use the same audience, roster seed, skill mix, player numbers, planner, check count and bank name. Memory is scoped to the game, pilot, persona engine, strategy configuration and generated player. For Ollama the installed digest matters. For a custom or hosted model behind a mutable ID, change the ID or bank when replacing the weights. A changed setup can give you a mix of new and returning players. The **Board seed override** changes the test environment independently of player identity.

- Visits retain 55% of preference changes and 70% of skill changes relative to the player's starting profile. Technique attempts fade to 70%, capped at 24 per technique. Evidence by goal also fades. These are editable research assumptions in [strategy.mjs](../web/engine/strategy.mjs).
- Players remember their most-used goal, the previous first retry outcome and up to 128 discovery hashes. A remembered discovery loses its novelty. No previous score, held key, timer, outstanding input or live game save resumes.
- The server stores summaries under `agent-memory` in the browser recordings directory. The default root is `~/.playtest-observatory/game-runs`. Use `--runs` to choose a private local directory. Clearing a lineup leaves past recordings and exports in place. See [data handling](../SECURITY.md).
- Memory belongs to the player simulation. It does not fine-tune an external model or write to a chat account. Voluntary player feedback stays separate.

## Compare visits

Every controller gets one practice visit. It then faces a second board twice, once **fresh** and once **returning** from its own practice visit. The fresh run cannot update the returning player's memory. Keep roster, build, browser, game duration, pilot and board fixed across each comparison. The UI includes Native and Scout, plus the selected local model if different. Nine players and three controllers mean 81 simulated sessions. Remote providers are excluded from batch studies.

Filter by starting skill and persona before generalizing. The measurement is taken at the first ending or last observed point of an unfinished attempt. **Open** covers unresolved choices. The retry table includes a player only if both first choices resolved. Input changes count shared active first-attempt steps. Planner counts and time span the whole visit. A faster finish can lower a cumulative measure. Choose a metric appropriate to the game.

The dashboard stores compact study files without screen recordings. For a fully replayable study, export a mix from Audience and run this from the project directory. Pick a board seed different from the roster seed.

```sh
npm run study:agents -- --game examples/garden.html --pilot examples/garden-personas.mjs --mix audience.json --board 641 --planner scout --agents examples/agents.json --planner priorities --checks 4 --record
```

Omit `--record` to save disk space. Use `--planner ollama=your-model:tag` with an installed local model. Repeat `--planner` up to six times. Native is always included. Reopen with the same game, pilot and recordings root. **Agent studies** lists completed compatible studies. For recorded pairs choose a step in the table to see synchronized inputs. Standalone recordings also support **Results → Compare strategies**. A replay consumes saved decisions and starting memory without querying the provider. Fresh inference can vary even at the same seed.

A forced visit measures carryover. A retry is a decision by the controller. For enjoyment, stated motivation or voluntary return, collect [separate participant evidence](personas.md) and check predictions against held-out players within each audience.

## Use local or open weights

**Ollama** uses `http://127.0.0.1:11434/api/chat`. Start a local service with cloud routing disabled. For example, in a separate PowerShell terminal, after closing any other instance on that port, run the following.

```powershell
$env:OLLAMA_NO_CLOUD = '1'
ollama serve
```

Use **Find local models** and choose an installed tag. The server checks local tag metadata and rejects indicated remote models. It never downloads weights. Use a model that can return a [structured decision](https://docs.ollama.com/capabilities/structured-outputs). See [offline mode](https://docs.ollama.com/faq) and [importing supported GGUF or Safetensors files](https://docs.ollama.com/import). A locally trained fine-tune can use the same path. Check the model license and hardware requirements separately.

**LM Studio / compatible** targets `http://127.0.0.1:1234/v1/chat/completions`. Start the [local compatibility server](https://lmstudio.ai/docs/developer/openai-compat), load your weights and use **Find local models** or enter the exact ID. If the service uses a different port, add a startup profile.

The app cannot tell whether a loopback service forwards data to the cloud. Inspect its configuration and any proxies. Use only trusted runtimes and models. Keep a small test handy for checking schema compliance after changing weights.

## Supply your own model

Run `npm run personas -- --agents examples/agents.json`. This adds three profiles alongside the built-in choices. Copy [agents.json](../examples/agents.json) and [priority-policy.json](../examples/priority-policy.json) to your own private directory to customize them. Paths inside profiles resolve relative to the configuration file. Restart the server after an edit.

### Portable weights

**Adjustable priorities** runs a data-only JSON matrix. Rows follow `goals` and columns follow `inputs`. The six dot products choose the highest-scoring goal, with ties resolved in listed order. Features include a constant, normalized player traits and signals, previous visit presence and a smoothed success fraction per goal. Each weight must be finite with absolute value at most 100. Use the supplied [schema example](../examples/priority-policy.json). No model code, Python interpreter or GPU is required.

To train a small policy, use one or more full **Scout** recordings with at least five distinct players and varied decisions. Supply the paths to recording directories containing `report.json`. Keep outputs in your private directory.

```sh
npm run fit:policy -- --archive /path/to/first-run --archive /path/to/second-run --export choices.local.json --out learned.local.json
```

To teach different choices, edit the `goal` for selected examples or supply a labeled dataset in the same format. Give each simulated player a stable, non-identifying `player` code and one 20-value `x` vector per decision. Review the [feature order](../web/engine/strategy.mjs). The bias is 1 and all inputs are in [0,1]. Use a new output filename.

```sh
npm run fit:policy -- --samples choices.local.json --out adjusted.local.json
```

Use a `weights` profile with `"file": "adjusted.local.json"`. The [trainer](../tools/fit-policy.mjs) fits regularized multinomial logistic regression. It gives each training player equal total weight. It reserves one fifth of players rounded up before fitting. Every visit by the same player stays in the same partition. The saved weights exclude the held-out players. Output shows counts of matching decisions, the most frequent training goal and highest current priority as baselines, missing labels and a confusion matrix. Check agreement on new players and also play the policy in the game. A high match count does not establish good play or accurate human preferences. Keep a final independent test if you iterate on the held-out results.

### Custom model service

In one terminal run `npm run example:policy`. In a second run `npm run personas -- --agents examples/agents.json` and choose **Custom policy server**. The [example](../examples/policy-server.mjs) listens on `127.0.0.1:8199/choose`. Replace `choose(player)` with your own inference function, or write a service in any language. For the `policy` protocol the app sends a JSON POST body of the form `{ "schema": "the-gauntlet/decision/1", "model": "my-agent", "player": { ... } }`. Return HTTP 200 with exactly two fields.

```json
{"goal": "discovery", "cue": "novelty"}
```

Accepted goals are `precision`, `discovery`, `progress`, `pace`, `safety` and `planning`. Cues are `identity`, `novelty`, `strain`, `practice`, `momentum`, `memory` and `routine`. The memory cue requires previous visits. A cue is a declared category. It is neither an explanation of internal reasoning nor proof of causation.

### What a model sees

[plannerPacket](../web/engine/strategy.mjs) is the contract. It includes a public persona variant and skill tier, current and previous goals, attempt, practice successes and tries by motive, skill, priorities, modeled interest, strain, momentum, repetition, recent signal types, and favorable and unfavorable counts by goal. When memory exists, `previous` supplies visit count, first retry status, most-used goal, earlier skill and number of known discoveries. Otherwise it is null.

Language model adapters add short instructions and the requested model ID. They receive no screenshots, game code, raw game event text, volunteer responses, secret files or arbitrary tool access. Only the selected goal and cue are applied. A failed or malformed reply stops further requests for that run. Native control continues and the run is marked incomplete for strategy comparisons and memory updates. The recording can still be inspected.

## Optional online models

The default server excludes remote profiles. Enable them only in a process with trusted pilots and approved data. Set keys in the **server environment** with your preferred secret manager. Never paste an API key into the dashboard or put one in a profile. Then run `npm run personas -- --online`.

| Choice | Server credential | Protocol |
| --- | --- | --- |
| [OpenAI](https://developers.openai.com/api/docs/quickstart) | `OPENAI_API_KEY` | Responses |
| [Grok](https://docs.grok.com/developers/quickstart) | `XAI_API_KEY` | Responses |
| [Claude](https://platform.claude.com/docs/en/api/messages/create) | `ANTHROPIC_API_KEY` | Messages |
| [Gemini](https://ai.google.dev/gemini-api/docs/openai) | `GEMINI_API_KEY` | Chat completions |
| [OpenRouter](https://openrouter.ai/docs/guides/overview/auth/oauth) | `OPENROUTER_API_KEY` or **Sign in with OpenRouter** | Chat completions |

Choose a supported model ID and review the destination, player summary and maximum number of calls before starting. Nine players at four checks each authorize up to 36 strategy requests. **This limits requests only.** Provider prices, access, retention, routing, context windows, token limits and billing differ. Set a budget with the provider. A timeout can still be billable. Test one player and one check before scaling up. No automatic retries or fallback to another provider occur.

**Sign-in** uses [OpenRouter's headless PKCE flow](https://openrouter.ai/docs/guides/overview/auth/oauth). Open the provider page, set a limit, check the expiration and authorize. Paste only the one-time code into the local app within ten minutes. The server keeps the resulting key in memory for this server session. Disconnect to drop it from the app and use the provider's dashboard to revoke it. A separately configured environment key remains available. The app does not read browser sessions, reuse personal chat logins or assume that a consumer subscription pays for API calls.

### Other providers and gateways

Pass a reviewed JSON file at startup with `--agents path/to/agents.local.json`. For remote profiles add `--online`. An example profile for a compatible third-party API follows. Replace the reserved example host.

```json
{
  "schema": "the-gauntlet/agents/1",
  "profiles": [{
    "id": "team",
    "label": "Team gateway",
    "protocol": "chat",
    "endpoint": "https://inference.example/v1/chat/completions",
    "credential": "TEAM_API_KEY",
    "outputField": "max_completion_tokens",
    "timeout": 60000
  }]
}
```

- Use a unique lower-case `id` beginning with a letter. Profiles accept `chat`, `responses`, `messages`, `policy`, loopback `ollama` or local `weights`. Provide a full endpoint path with no user information, query or fragment. Redirects are rejected. Remote endpoints require HTTPS.
- Set `model` to pin an ID or omit it to choose in the UI. Use `credential` for the name of an environment variable ending in `_API_KEY`. Messages uses `x-api-key`. The other HTTP adapters use a bearer token. Validate every configured destination before supplying a key.
- The default timeout is 90,000 ms and allowed values are 500 through 180,000 ms. Chat completions use `max_tokens` unless `outputField` is set. Ollama supports `"think": false` for compatible weights. Requests are non-streaming. Adapters require complete replies with parseable JSON. Check [the request and response code](../lib/agent-transport.mjs) when adding a provider. Use a trusted adapter for other authentication or response formats.
- `npm run test:agents` exercises the UI with simulated model and account replies. It does not spend credit or prove that a paid account, model or particular provider is compatible.
