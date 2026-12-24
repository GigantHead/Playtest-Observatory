# Read the playtest brief

Start a live test and select **Results**, or open `brief.html` from a local scan or agent study. The brief is generated offline. It costs no tokens and needs no account.

1. Read the opening sentence. It counts actual restarts, stops, missing endings and unconfirmed requests separately.
2. Pick one common theme to investigate. Each theme counts distinct bots on attempt one. A bot can appear in several themes. Never add those counts.
3. Choose a persona or **Show all**. A paragraph describes what happened and suggests a reason to return. In a live result, **Watch this moment** opens one matching player at the recorded step. A single case illustrates the pattern. It cannot establish its frequency.
4. **Copy AI prompt** includes all supported personas, even if you are looking at one. Read the text before sharing. **Save as text** works without clipboard access. The CLI also writes `improvement-prompt.txt`. Copying does not contact a model.
5. **Inspect evidence** or **Inspect comparisons** opens the detailed tables, filters and exports. **Log** remains available for individual decisions.

In **Audience**, **Supported only** removes weights for goals the pilot cannot fully test. It preserves the other relative weights or gives every supported goal equal weight if none remain. You can still run partial matches. The full logs retain those cases, but the brief omits them and suppresses comparisons that include them.

## Which run am I reading?

**Results** describes the current recording or snapshot. **Scan** and **Agent studies** start with the fresh Scout run so the same person appears only once. If a study has no Scout, the brief uses fresh Native. The comparisons section reports practice and controller differences separately. Only compare retry choices when both sides reached a decision. In a study the return visit is assigned by the experiment.

The retry rule uses initial persistence, progress, setbacks and other modeled factors. A fixed comparison keeps its initial preferences. A restart requires another game start after an ending. A request just before cutoff can remain unconfirmed. A long first attempt can leave no choice to observe. The report cannot establish that a person enjoyed the game or came back later. [Collect voluntary feedback](validation.md) to test those questions.

The brief uses fixed language and counted events. Its suggestions come from the [persona deck](../research/personas/README.md) and the signal vocabulary. Change one thing at a time. Look for a specific behavior, a possible harm and a way to undo the change. Review the prompt before pasting into any service. Keep private recordings, game files, credentials and participant material out of public issues.

## How themes are chosen

First check whether any bot had a resolved choice. If none did, the brief recommends extending observation before changing the game. Next it selects the most widespread specific interruption, either a setback before any success or two setbacks without a success between them. Additional opportunities are ordered by affected bots, then by persona coverage. This is a way to choose what to inspect first. It does not predict the effort or effect of a change.

A success means a `practice`, `reward` or `breakthrough` cue supplied by the pilot. Recovery means one of these after a setback during the same attempt. A discovery, time delay or `stalled` signal by itself cannot count as success. An observed shift refers to the bot changing its modeled goal. A personalized paragraph prefers a relevant observation when available. A persona’s proposed motivation is a design assumption. Older studies without event markers show the choice counts and flag the missing detail.

### Use game language

A trusted pilot may set `spec.personas.highlights`. Each value must describe **every** matching signal from that pilot. Use `win` for `breakthrough`. Omit any mapping that would make a broader signal too specific. These hints only affect report wording. Editing a pilot changes its file identity, so record a new baseline.

```js
highlights: {
  win: 'delivery',
  practice: 'route',
  reward: 'pickup',
  novelty: 'explore',
  setback: 'obstacle'
}
```

| Key | Supported values |
| --- | --- |
| `win` | `delivery`, `boss`, `timing`, `clear`, `solution`, `combo` |
| `reward` | `pickup`, `score`, `upgrade`, `checkpoint` |
| `novelty` | `explore`, `fork`, `option`, `recipe` |
| `practice` | `route`, `hit`, `dodge` |
| `setback` | `obstacle`, `damage`, `miss`, `timeout` |

The [vocabulary](../web/engine/highlights.mjs) defines each sentence. Extend it with a checked-in description and a test if a mechanic is missing. The prompt does not copy arbitrary game labels, chat, paths, model explanations, names from account settings or participant responses.

## Budget a second local review

Run a full scan with an existing local model or [your own local profile](agents.md). For example, from a source checkout with an installed Ollama model, replace the placeholder below.

```sh
npm run gauntlet -- scan courier --review-planner ollama=your-model:tag --review-seed 441
```

For a CPU-only example, save the following as `profiles.local.json` at the root of a source checkout.

```json
{
  "schema": "the-gauntlet/agents/1",
  "profiles": [
    { "id": "mine", "label": "Local priorities", "protocol": "weights", "file": "examples/priority-policy.json" }
  ]
}
```

```sh
npm run gauntlet -- scan courier --agents profiles.local.json --review-planner mine
```

The two CPU controllers run on every group. The reviewer sees the same players and boards without any practice memory. Only local planners are eligible. Use `--planner` instead to run a controller on every group. You may include other full controllers, but the reviewer must be distinct.

- The first sample contains the top fifth of groups rounded up. Opposite resolved choices come first, then open pairs, changed controls, mean fraction of changed inputs and original group order.
- A separate, equally sized random sample comes from the remaining groups without replacement. The optional seed controls that draw. Selection happens before the review sessions start. A partial last group can change the player count.
- With 45 groups this checks nine flagged and nine random groups. With two groups both are checked. A single group cannot supply a holdout. Use at least two groups and omit `--group`.
- The random check can reveal places where both CPU controllers agreed yet the reviewer differed. It is a sample of the **remaining groups only**. Do not average the two samples or assume a larger model is right.
- `summary.json` → `sample` records the seed, group IDs, results, both comparisons and separate priority lists. `players.csv` includes both sampled arms with distinct labels and control changes relative to Native. The defined build checks also apply separately to the two review samples. Any failure makes the scan exit 2.

A review retains compressed first-attempt controls in memory during the scan. Very large audiences may need more RAM. A normal scan skips that cost. Add `--verbose` for per-group progress and the detailed terminal summary. `--json` is still available for automation.
