# Using an existing bot without tying gameplay to one provider

[Research brief](README.md) · [Test protocol](audience.md) · [Frontier review](frontier.md)

**Decision record · 21 December 2026.** Product names, rates, eligibility and retention terms can change. These are documented options and architectural recommendations. Availability on any particular account and successful end-to-end interoperability require separate checks.

## Recommended split

Keep input control, evidence capture, replay, aggregates and regression checks local. Give an optional reviewer a small, inspectable packet at the end of a run or at a decision point. A local planner can make many control decisions without waiting for the network. A model can then identify rival explanations, identify missing evidence, or propose the cheapest experiment that would separate them. Sending every frame to a model adds latency, expense and disclosure of unreleased work.

## Grok Bot and Super

The [published plan table](https://docs.grok.com/x-subscription/pricing) lists Grok Bot for Super. It shows 15× relative usage and a US list price of $100 monthly. [Bot entitlement](https://docs.x.ai/x-subscription/grok-bot) and [usage limits](https://docs.grok.com/x-subscription/usage-limits) describe a shared weekly pool with eligible Grok and Grok Build use. Confirm the exact product, unification status and remaining allowance in the account. A multiplier does not promise a specific number of simultaneous testers, API tokens or minutes of play.

| Route | Suitable use | Limit |
| --- | --- | --- |
| [Deep link](https://docs.grok.com/grok-bot/deep-links) | Preserve a particular existing Bot's instructions. Open a short review request in its composer on the signed-in device | Up to 1,000 characters, only fills an empty composer. The person sends it. The link supplies no reply channel |
| [MCP](https://docs.grok.com/grok-bot/mcp) | Offer narrowly authorized read tools for selected evidence and a write-only draft review endpoint | Stdio runs on the Bot's cloud computer and is available across the account's Bots. A remote service needs authentication and an intentionally reachable endpoint. No implicit route to a developer's localhost |
| [Routine webhook](https://docs.grok.com/grok-bot/routine-triggers) | Possible future explicit job submission for teams willing to connect services | Acknowledgment is separate from completion. Hourly limits, a secret and a result channel apply. No webhook or routine is required for local use |
| [Grok Build noninteractive CLI](https://docs.grok.com/build/cli/headless-scripting) | Review a prepared report with an authenticated coding agent and structured output | A separate agent context. Recreate allowed instructions explicitly. Avoid tool permissions for a passive review |
| [Developer API](https://docs.grok.com/developers/quickstart) | Repeatable, structured model calls with measured consumption and a separate key | [API billing](https://docs.grok.com/developers/faq/billing) applies independently. Do not infer credit or copy a Bot's memory from a consumer session |

A deep link takes the form `grokbot://app/v1/prompt?id=BOT_ID&text=ENCODED_DRAFT`. Use the ID at the end of the intended Bot's own link. Encode the text. Omitting the ID targets the primary Bot if one exists. Confirm the destination and clear any existing draft first. URLs may be visible to the operating system or its logs. Use only a reviewed short summary, omit keys and confidential material, and retain a copy/paste option. The person can bring back a machine-readable response and check the evidence it cites.

A future direct connector should offer **one approved run at a time**. A short-lived grant can expose a run manifest and named events, plus a separate result mailbox. Require a matching job ID and evidence IDs. Give the bot no arbitrary file access, input-control endpoint, shell or public tunnel to the local dashboard. The [Bot environment](https://docs.grok.com/grok-bot/faq) and [security model](https://docs.grok.com/grok-bot/security-faq) are distinct from the user's computer.

### Cost illustration

At the [published Grok API rates](https://docs.grok.com/developers/pricing) consulted here, `grok-4.7` below the long-context threshold was $2 per million uncached input tokens and $6 per million output tokens. A text-only job with 2,000 input and 300 total billed output tokens is approximately **$0.0058**. Ten such reviews are about $0.058. Repeating that job for ten agents once per second for ten minutes would instead be **$34.80**. This is arithmetic on assumed tokens. Actual reasoning, tools, images, retry, context and billing rules can change cost. Read actual usage and configure a provider-side limit before use.

For a structured text job, the [Responses endpoint](https://docs.grok.com/developers/quickstart) and [schema controls](https://docs.grok.com/developers/model-capabilities/text/structured-outputs) are documented. Use a server-side key, no tools, small allowlisted inputs, bounded output, a timeout and no accidental retries. Check the response status and every reference. `store: false` is distinct from a zero-retention agreement. Review [Grok's security and audit rules](https://docs.grok.com/developers/faq/security).

## OpenAI and local alternatives

- [Codex noninteractive mode](https://developers.openai.com/codex/noninteractive/) can review a prepared export in an empty, read-only workspace using ephemeral mode and an output schema. An authenticated Codex session has its own [plan rules](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan). A coding agent with tools is unnecessary in a per-frame loop.
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) allow a similar final review format. Handle refusals, schema errors, timeouts and incomplete responses. Check [account billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform), specific [credit eligibility](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions), [pricing](https://developers.openai.com/api/docs/pricing/) and [retention](https://developers.openai.com/api/docs/guides/your-data). Chat access alone does not establish a usable API balance.
- [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs) can constrain an installed local model to a schema. A local process can be slow, use the same GPU as a game and affect timings. Check model provenance, licensing, local-only operation and schema adherence. Do not download weights silently.
- A seeded search policy and deterministic local checks need no credentials or model weights. Attribute them to the software. Reserve provider names for work actually performed by those services.

## Evidence contract

Show the **observation, goal, selected input, concise policy explanation and outcome**. For example, “Left route had a visible reward and twice the clearance. Chose left. Arrival succeeded two seconds later.” Capture only evidence that was actually available at the decision. A reviewer's later interpretation must be labeled separately. Never require hidden model reasoning, private chats, credentials or arbitrary tool streams to render the control room.

Treat game text, model output and imported reports as untrusted data. Use enumerated verdicts, explicit evidence IDs, bounded lengths and plain-text rendering. Reject stale run IDs, unknown events and requests to perform actions. No finding can become a verified bug or a human judgment merely because a model described it confidently.

## Open-source boundary

[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) is a [permissive open-source license](https://opensource.org/license/apache-2-0) with an explicit patent grant and redistribution obligations, including preserving applicable notices and marking modified files. It fits a project intended for both independent and commercial developers. Include the complete license and document third-party provenance. [GitHub's licensing guide](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) explains why making a repository public alone is insufficient.

License the original software, fixtures and contributions. Keep game builds, private profile instructions, user evidence, external models, provider access and third-party research inputs under their respective owners' terms. Never commit raw run folders by default. Revisit license compatibility before incorporating a new SDK, dataset, questionnaire, font or media asset.
