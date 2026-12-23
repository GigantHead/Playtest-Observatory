# Local operation and data handling

The Gauntlet is a prototype for a single operator on a trusted computer. The server binds to IPv4 loopback, checks the Host and Origin, and requires a per-process request token for writes. It does not authenticate individual users or encrypt stored files. Other local users, programs, extensions or tabs with access to the service or files may see records or cause a configured review request. Do not expose it through a public tunnel, reverse proxy, shared host or untrusted network. Shut it down with Ctrl+C when finished.

A user-initiated top-level browser link can open the static `/live.html` entry page from an offline report. Links can select a view, recording, study or player for inspection. They never start a test or submit answers. Cross-site requests cannot use this entry point to fetch data or send controls. Keep links private because they can include study and recording identifiers.

## Know what runs

- Sky Relay uses the local browser and Node server. The dashboard loads no third-party scripts or analytics. Provider review is off by default. The external app handoff only runs if you open a draft. **Reading a review, starting a simulation and saving a game do not trigger a provider request.**
- A browser pilot module is trusted local code. It can access the process environment, disk and network. Inspect any imported code before launch. Keep credentials out of that process. Offline browser contexts and request filters are useful for testing. They are insufficient for executing untrusted games or modules.
- Local model software can forward requests elsewhere. Verify its configuration and model source before use. Follow the [reviewer guide](docs/reviewers.md) for provider boundaries. A URL passed to a desktop app can appear in OS logs. Do not put private notes, paths, tokens or participant data in a draft.
- Treat saved archives and reviews as data from their authors. Input replay and event checks cannot establish authorship, intent or truth. Never run code or commands suggested in a review automatically.

## Know what is stored

| Material | Default location | How to remove |
| --- | --- | --- |
| Sky Relay automated recordings, metadata and reviewer opinions | `~/.playtest-observatory/records` or `--dir` | Remove the recording in History. This also removes its associated opinions. |
| Sky Relay voluntary responses | Same root, separate `rating-*.json` files | Use Player study, then **Inspect or erase individual responses**. Check code and time. |
| Live persona feedback | Memory in one browser tab and files the participant or operator saves | Remove a token, export a replacement collection and retire previous copies. Reload clears the tab. Delete downloads separately. |
| Population studies | `cohorts` inside the browser session root, or `~/.playtest-observatory/game-runs/cohorts` for the CLI without `--runs` | Stop the study and server before removing a specific UUID folder. Partial group files can remain after interruption. |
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
