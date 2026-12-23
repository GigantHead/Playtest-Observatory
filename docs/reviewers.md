# Involve an existing bot or model

[Home](../README.md) · [Subscription and integration research](../research/connections.md) · [Data handling](../SECURITY.md)

Sky Relay runs locally. Its pilots use trajectory search, small learned policies, reactive steering and baseline controls. A language model can suggest a team or review measured events. The dashboard never needs private model reasoning. The visible explanations are controller observations, goals, choices, scores and outcomes.

For models that choose goals during a live persona test, use the separate [agent guide](agents.md). The options below concern team selection and review in Sky Relay.

## Use an existing Grok Bot

A [Super subscription](https://docs.grok.com/x-subscription/pricing) can provide access to Grok Bot subject to [usage limits](https://docs.grok.com/x-subscription/usage-limits). The app cannot read your plan, balance or existing Bot's memories. A [Grok Bot deep link](https://docs.grok.com/grok-bot/deep-links) opens a draft on a device with the app installed. It has no automatic return channel. The user reviews and sends the text, then pastes the reply. The draft limit is 1,000 characters.

### Ask for a team

1. Choose **New test** and set audiences and a count first. Expand **Individual pilot roles and Grok Bot setup**. Enable the override.
2. Expand **Ask a bot to suggest roles**. Inspect the draft. It describes the available roles and contains the sequence of preset audience labels and skill levels. It omits names, notes, sliders, files, recordings and credentials.
3. Enter only the ID at the end of the intended bot's own link. A blank ID targets the primary bot. Close any earlier draft in the bot's composer. Choose **Open Grok draft**, verify the destination and send the text yourself. If deep links are unavailable, copy the draft manually into the chosen conversation.
4. Paste a JSON array with one role per pilot. Choose **Load and inspect roles**. Check every row and edit freely before **Start test**. **Show current JSON** gives a working format. A three-pilot example follows.

```json
[
  {"name":"Kite","controller":"search","job":"retry"},
  {"name":"Moss","controller":"reflex","job":"route"},
  {"name":"Ash","controller":"adapted","job":"choice"}
]
```

Only local controller and job names are accepted. Imported labels must be short and unique. Nothing in the reply can specify a file, endpoint or program. The [roster validator](../web/engine/roster.mjs) is shared with recording import. A roster suggested by a language model still runs local game controllers.

### Ask for a review

1. Select **Review** during or after a Sky Relay run. The local check is available even without a provider.
2. Read the draft. It contains a recording reference, seed, tick rate, retry rule, group totals and up to four event facts. The name of the version is withheld. Pilot references use positions such as P2. The packet excludes game files, images, custom descriptions, names and human responses.
3. Use **Copy** or **Open draft** with the intended ID. Draft URLs can be visible to the operating system or application. Only use content you agree to share.
4. Paste the returned JSON under **Import a reply**. The reply must match the displayed run, allowed verdict and supplied event IDs. **Save opinion with recording** is a separate local action. Opinions are attached to the snapshot in History.

A valid response has exactly five fields. Copy the actual `run` and supplied event IDs from your draft. Use `investigate` only with a measured finding, `watch` for a pattern or `uncertain` for insufficient evidence. Only an uncertain response may omit citations. Scores, labels or causes stated in prose are not independently verified.

```json
{
  "run": "REPLACE-WITH-RUN-REFERENCE",
  "verdict": "watch",
  "evidence": ["E349"],
  "observation": "The displayed contact had a negative margin.",
  "next": "Repeat the same seed with wider gates and check the margin at this contact."
}
```

The server rejects mismatched references, unknown IDs, duplicate citations, extra fields and oversized text. It also checks event references in the prose. Successful validation establishes a structural match. Review interpretations against the original event and repeat the test before acting.

### Review a connected browser game

On the [browser game wall](adapter.md), choose a capture or a specific pilot, then **Review**. No metric starts selected. Choose one or two pilots, a start step, a review question and one or two numeric fields. Select a public label for each field. For Garden Courier you can compare `steps` as **Actions** with `flowers` as **Rewards**. The start and end are observations, so other events between them remain unknown.

Review the exact draft. It uses a fresh reference and neutral pilot numbers. It includes the selected values rounded to six significant digits, simulated times, terminal flags, any alert counts at the selected steps, and whether the seeds match when comparing two pilots. It leaves out game and pilot names, the original metric names, seed values, action text, images, raw state, alert messages and file locations. A number can itself be sensitive. Check that the label describes the actual metric and that sharing each item is permitted.

The browser game workflow uses **Copy draft** or **Open Grok draft**. No automated provider request is available for these recordings. Keep the dialog open while reviewing. Paste the reply and choose **Check reply**. It must cite the excerpt’s own E-numbers, with an alert required for `investigate`. **Download review** saves the excerpt and opinion separately, with local step references and the full recording ID. Keep exports private. The application does not store the reply in game History. Changing the selection, opening an event or closing the dialog clears the current draft and reply.

## Enable one optional reviewer

Use a separate launch option. Restart the server without `--review` to turn it off. The following are alternatives. Replace example model IDs with a supported model you have access to.

```sh
node server.mjs --review ollama --model YOUR_INSTALLED_MODEL --open
node server.mjs --review grok --model grok-4.7 --open
node server.mjs --review openai --model YOUR_RESPONSES_MODEL --open
```

| Option | Requirements | Boundary |
| --- | --- | --- |
| Ollama | A local [structured-output model](https://docs.ollama.com/capabilities/structured-outputs) on `127.0.0.1:11434` | The app does not install a model. Confirm a local model and [disable cloud routing in the Ollama service](https://docs.ollama.com/faq) if privacy is required. Explicit cloud labels are rejected. Aliases and proxies remain under the operator's control. |
| Grok | Server environment variable `XAI_API_KEY`, access to [Responses and structured output](https://docs.grok.com/developers/model-capabilities/text/structured-outputs) | [API billing](https://docs.grok.com/developers/faq/billing) is separate. The model receives a fresh request with no connection to a saved Bot's instructions. |
| OpenAI | Server environment variable `OPENAI_API_KEY` and a compatible [Responses model](https://developers.openai.com/api/docs/guides/structured-outputs) | [API account and billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform) apply. Check current eligibility and [data controls](https://developers.openai.com/api/docs/guides/your-data). |

Provide credentials through the launching process environment, never a game file, CLI model name, browser or Git. Keep game adapters and cloud review sessions separate. The browser receives only the provider name, model name and whether the target endpoint is remote. API reviews are available only for the included Sky Relay evidence. The service refuses a request unless it references a saved run and the previewed draft matches that run. A button press requests one review. There are no background calls or retries.

The API message uses the preview's instructions and summary plus fixed formatting instructions and a schema constrained to the supplied IDs. No tools are enabled. Hosted requests set `store: false`, which is not a guarantee of zero retention. Check [Grok retention](https://docs.grok.com/developers/faq/security) or the relevant provider terms. Configure spending limits at the provider. Token counts appear when available.

## What was actually checked

- Local rule checks work without any model. The integration tests exercise provider request formats, validation, timeout behavior and rejection of stale previews with simulated transports. These tests do not establish paid account access.
- We also exercised a real, previously installed local model with Ollama 0.40.16 and cloud features disabled, using the public game only. The first four attempts yielded one timeout and three empty, length-limited replies. With shorter structured output and reasoning output disabled, four replies parsed. One treated an ordinary collision as suspicious. Another read an approach as a pass.
- We then clarified event wording and rule context, constrained allowed references and required a rule-failure citation for `investigate`. On eight additional packets the same model returned eight structurally valid, uncertain verdicts, including all four cases with known planted violations. That is a smoke test of one installation after changing the prompt. It says nothing about other models' accuracy. The evidence remains visible regardless of the verdict.
- No messages were sent to a personal bot in this evaluation. No paid API calls were made. The platform-specific deep link and return by paste require a signed-in device and intentional user action. The link construction and copied reply checks are covered locally.

Read the [connection review](../research/connections.md) for future MCP and job-submission options. No public tunnel, account credentials or automated message sender is part of this release.
