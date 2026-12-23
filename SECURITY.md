# Local operation and data handling

The Gauntlet is a prototype for a single operator on a trusted computer. The server binds to IPv4 loopback, checks the Host and Origin, and requires a per-process request token for writes. It does not authenticate individual users or encrypt stored files. Other local users, programs, extensions or tabs with access to the service or files may see records or use a configured model or account. Do not expose it through a public tunnel, reverse proxy, shared host or untrusted network. Shut it down with Ctrl+C when finished.

A user-initiated top-level browser link can open the static `/live.html` entry page from an offline report. Links can select a view, recording, study or player for inspection. They never start a test or submit answers. Cross-site requests cannot use this entry point to fetch data or send controls. Keep links private because they can include study and recording identifiers.

## Know what runs

- Sky Relay uses the local browser and Node server. The dashboard loads no third-party scripts or analytics. Provider review is off by default. The external app handoff only runs if you open a draft. Sky Relay simulations run without automatic provider requests. Live persona sessions have [separate, optional model controls](docs/agents.md).
- A browser pilot module is trusted local code. It can access the process environment, disk and network. Inspect any imported code before launch. Use only the minimum required credentials with fully trusted code. Remove unrelated keys from the launching environment. Offline browser contexts and request filters are useful for testing. They are insufficient for executing untrusted games or modules.
- Local model software can forward requests elsewhere. Verify its configuration and model source before use. Follow the [reviewer guide](docs/reviewers.md) for provider boundaries. A URL passed to a desktop app can appear in OS logs. Do not put private notes, paths, tokens or participant data in a draft.
- Treat saved archives and reviews as data from their authors. Input replay and event checks cannot establish authorship, intent or truth. Never run code or commands suggested in a review automatically.

## Live models

- Only use model profiles, local services and pilots you trust. A startup profile can name an environment variable and destination that receive a key. Inspect every entry before loading a file. Keep keys out of JSON, URLs, model IDs and browser inputs. Use a restricted key in a dedicated process and set spending limits with your provider.
- Native, Scout and JSON weights run in-process. Local inference uses loopback, which can still route to another machine through a proxy or a service's cloud feature. A model list or tag check cannot certify where inference happens. Use offline services for private builds.
- Remote planners require `--online` and a per-run review. The request ceiling limits planner calls, without imposing a dollar cap. Local processes that can reach the server can use the operator's configured access. A custom pilot can also bypass application limits. A timeout can still incur provider charges.
- [OpenRouter sign-in](https://openrouter.ai/docs/guides/overview/auth/oauth) creates a separate key. Authorize on the provider's page and paste only the one-time code into the app. The server holds the key in memory. Disconnect and revoke the key at the provider to end access. Closing a tab alone leaves the process running. An environment key can still be present after disconnect.
- Inference sends a structured simulated player summary, including current priorities and optional previous visit information. See [the packet definition](docs/agents.md#what-a-model-sees). Local recordings can contain the full starting memory, model identifier, decision inputs, selected goal, cue, timing and token counts. A summary-only study still saves player-level results. Never include these files or private feedback in a public issue.

## Know what is stored

| Material | Default location | How to remove |
| --- | --- | --- |
| Sky Relay automated recordings, metadata and reviewer opinions | `~/.playtest-observatory/records` or `--dir` | Remove the recording in History. This also removes its associated opinions. |
| Sky Relay voluntary responses | Same root, separate `rating-*.json` files | Use Player study, then **Inspect or erase individual responses**. Check code and time. |
| Live persona feedback | Memory in one browser tab and files the participant or operator saves | Remove a token, export a replacement collection and retire previous copies. Reload clears the tab. Delete downloads separately. |
| Population studies | `cohorts` inside the browser session root, or `~/.playtest-observatory/game-runs/cohorts` for the CLI without `--runs` | Stop the study and server before removing a specific UUID folder. Partial group files can remain after interruption. |
| Persistent simulated players | `agent-memory` under the browser session root | Inspect and clear the selected lineup in Agents. Remove other banks separately while stopped. Starting memories in historical recordings and exports remain. |
| Agent comparisons | `agent-studies` under the browser session root | With all tests and the server stopped, remove only the intended study folder. Its separate memory bank, recordings and copies remain. |
| Browser sessions | `~/.playtest-observatory/game-runs` or `--runs` | With the server stopped, remove only the specific run directories you intend to discard. |
| CLI runs and replication outputs | `artifacts/` or the specified output root | Manage these separately from dashboard History. |
| Exported copies | Browser downloads or your selected destination | Remove each separately, including backups and shared copies. |

The tilde means the operator's home directory. Keep evidence on an access-controlled local disk that does not synchronize to shared storage. Set `--dir` and `--runs` explicitly if necessary. Data remains until removed. Recording files can include proprietary art, user-authored labels, full reported game state, inputs, images and any data a game emits. Limit hook output to the test's needs. A terminal state or exception may still expose sensitive information.

The built-in volunteer flow stores a random code, timestamp, preferences, familiarity, play order, course settings, forecast, outcomes and optional responses after Save. A transferred case includes the selection and its simulated outcomes. No participant video, audio, typed names or per-key tape are required. A linkage code can become identifying when combined with other records. Ask for informed participation, allow withdrawal and define a retention plan. The sample form is for voluntary local testing. Check requirements for your participants and jurisdiction before conducting a study.

An audience plan contains simulated game settings, two ranges of interests and an optional pilot rule. Loading a plan replaces the current setup. It never adds participant answers. Profile sensitivity and matched-group files contain synthetic results. In contrast, **Export comparison** in the cross-course report includes counts by seed from participant responses. Individual choices may be inferable when counts are small, even with the codes omitted. **Export responses** includes the codes and raw answers. Keep both forms of participant export private. Erasure changes later reconstructed estimates and leaves exported copies untouched.

Each browser build comparison writes two local recordings. Save enough disk space for both. The paired JSON and CSV exports include file hashes, recording IDs, pilot and audience labels, status and measurements. JSON can include the test question and any error that ended the comparison. The decision log and full recordings can reveal much more, including the strategies, event data and screen contents of unreleased builds. Pairing is a consistency check on local files, without an authenticity guarantee.

## Report a problem

For a security issue use [GitHub private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately) if the repository offers it. Otherwise request a private contact in an issue without disclosing sensitive details. Never attach account secrets or raw player records to a public issue. For ordinary correctness bugs, a seed and minimal example with the included games is preferable.

## Live persona studies

A downloaded questionnaire includes a build hash and study ID. A response adds a random token, answers and permission fields. The token links check-ins and can support withdrawal. Treat any linked responses, filenames, timestamps and small group summaries as sensitive. Arrange consent, access, storage, retention and withdrawal before inviting volunteers. Nothing in the questionnaire uploads a file. Only open trusted, reviewed HTML.

Use a studio folder outside the repository and outside cloud sync for private work. CSV and JSON exports include simulation details and may reveal game content. Closing a browser tab does not stop a live game or a cohort. Stop the run in its own view or close the local server.

## Developer projects and forecast files

Review `gauntlet.json` and the complete pilot before using `doctor`, `open`, `scan`, `study`, `freeze` or `play`. The pilot is trusted local code with the operator’s permissions. Project files can refer to paths outside the project. The built-in example play page only serves the bundled Garden Courier game after a build check. It listens on loopback, accepts no response submissions and does not serve the operator’s arbitrary files.

By default the CLI writes measurements, active recordings, controller memory, cohort data and forecast packs to `PROJECT/.gauntlet/`. `--out` and score reports may put copies elsewhere. Keep them on a private local volume. Version-control exclusions do not prevent synchronization or accidental distribution. A scan may contain game metrics, alert text and local model names. A full recording can also include state, actions and images. Stop local servers before archiving a project. Remove the relevant output folders and any copied exports according to your retention plan.

The new offline check-in and optional event SDK use a random code per participant and study. The code can link game choices, declared interests, optional ratings and a later response. Treat it as sensitive. A participant can decline, discard a response or withhold a download. The organizer controls any transferred copies and is responsible for consent, withdrawal, retention, access and secure deletion. The form confirms the follow-up window by self-report. Game integrations supply their own observation coverage.

The validation tab holds imports in browser memory. Reloading clears the in-tab collection. **Clear answers** clears the active study in this tab. **Remove a player** removes a code across both sources in the active study. Neither control modifies downloaded files, backups or earlier reports. A private collection contains player codes. The aggregate exports omit those codes but can still expose small groups or project details. No data is de-identified by guarantee. Keep human data, private builds and model settings out of public issues and release packages.

Forecast fingerprints check consistency. The application cannot authenticate a participant, determine whether two different codes came from one person, establish the truth of an event or prove prospective registration. Treat imported files as untrusted data. Prefer inspecting JSON exports over opening CSV from an unknown source in a spreadsheet.
