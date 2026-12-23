# Build and verify the player cards

[Deck](README.md) · [How to sample](sampling.md) · [Results](results.md)

## Read without installing anything

From a checkout, open `research/personas/index.html` in a browser with JavaScript. With the standalone download, save the HTML file first. The full offline guide can show the artwork, source notes and precomputed research without a server or a network connection. Only the sources themselves need the web. No API or sign-in is used.

## Work from the repository root

Node 20 or newer can pack the guide, generate examples and run the local consistency tests without installing packages. The release was built with Node 20.17.0. Use an empty output location or move earlier output aside. Rebuilding writes the named output files.

```sh
npm run test:cards
npm run cards:bundle
npm run cards:examples
```

- `test:cards` checks the 24 cards, polls, aggregate results, paired choices, sampling, validation, CSV and the portable document. It also verifies all text profiles are current.
- `cards:bundle` writes `The-Gauntlet.html`. It embeds 24 WebP files, two fonts, license text, local scripts and styles. The source URL and bundled paths do not point to a private host.
- `cards:examples` writes eight pairs of CSV and JSON files and an explanation in `artifacts/panel-examples/`. The files are plans. They do not run a game. The RPG grid and two-stage speed example are explicitly invented.
- After changing `cards.js`, `questions.js`, `survey.js` or `polls.js`, run `node research/personas/notes.mjs` and inspect the generated `profiles/` changes. Update the prose and expected figures when the evidence changes.
- [ART.md](ART.md) explains the art direction, prompts, typography and rights. The public header uses text so no private studio file is needed. Layout, illustrations and fonts are included.

### Optional browser and print checks

Install the locked development dependencies and use a Chromium browser. With a local Chrome installation, set the environment variable `GAUNTLET_BROWSER` to `chrome` and skip the Chromium download. In PowerShell use `$env:GAUNTLET_BROWSER = 'chrome'`. Browser checks and export run headlessly with the browser sandbox enabled.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run test:cards:browser
npm run cards:print
```

The browser test opens both the source and a portable file offline. It checks the front and back of every card, navigation, comparison, search, question withdrawal and submissions, memory-only tallies, exports and width at 320, 393, 768, 1024 and 1440 CSS pixels. It fails on unexpected HTTP requests. To check an existing portable file instead of generating one, pass its path after `npm run test:cards:browser --`. Tests use synthetic responses.

The print tool builds 48 PNGs at 1,260 × 2,040 pixels in `gauntlet-print/cards`. It also makes the 40-page field guide and 48-page alternating front/back PDF in `gauntlet-print/pdf`. It checks layout bounds, internal link targets and the presence of all card art. PDF byte digests can depend on browser, platform and metadata.

For physical cards, use Python with `reportlab==4.4.10` and `pypdf==6.21.4` installed. Pin the latter because the imposition code uses a low-level object registration method. It wraps the individual pages as forms so the art and text stay together.

```sh
python research/personas/sheets.py gauntlet-print letter
python research/personas/sheets.py gauntlet-print a4
python research/personas/verify_print.py gauntlet-print
```

Both files have 12 pages. Each two-page spread covers four cards. Print **portrait, double-sided, flip on the long edge, actual size**. Backs reverse the two columns. Do not mirror a second time. Print the first two pages on one sheet and hold against the light to check your printer's registration. Cards are 5 inches tall and about 3.09 inches wide. Trim along the marks. For small screens or screen readers use the HTML or text profiles. No physical printer is required to review the edition.

## Recreate the exploratory analyses

This is optional. The browser uses local summaries. Only the following Python studies retrieve public source data. The downloads are checked against source-file digests in the scripts. Each program makes its own numeric summaries in memory. The repository excludes individual responses, quotes, file caches and game assets. If a public host fails or changes a source, keep the existing results and investigate before replacing them.

The research environment used Python 3.12.6, NumPy 2.2.4, pandas 2.2.3, pyreadstat 1.3.9 and narwhals 2.31.0. Use an isolated environment with the corresponding packages. Enable assertions, which are part of the checks. From the repository root, in a disposable checkout, run the following commands. Review the resulting diff, including floating point rounding.

```sh
python research/personas/survey.py
python research/personas/verify_survey.py
python research/personas/title_study.py
python research/personas/experience.py
python research/personas/verify_experience.py
python research/personas/session.py
python research/personas/sparse.py
python research/personas/verify_session.py
npm run test:cards
```

| Question | Design and study source | Saved output | Check |
| --- | --- | --- | --- |
| Which interests occur together? | [Plan](method-plan.md), [Tondello et al.](https://osf.io/au863/) | [81 interest tables](survey.js) | Independent tabulation with pandas and NumPy |
| Does knowing the game help? | [Plan](title-study-plan.md), [Possler et al.](https://osf.io/ezt8r/) | [Title study](titles.js) | Original summary rows, title counts, direct withholding for each of 6,239 cases across sensitivity settings and four methods |
| What does a good session feel like? | [Plan](experience-plan.md), [Perrig et al. via IRW](https://itemresponsewarehouse.org/tables/fivpei_perrig_2023_pxi/) | [Experience summaries](experience.js) | Counts, bounds for all allocations of 33 removals and 9,306 held-out cases across six settings |
| Can game events recognize an answer? | [Plan](session-plan.md), [Volden](https://zenodo.org/records/17723526) | [Session summaries](session.js) | Compare reconstructed events, paired reports, labels and forecasts |
| How much can three answers tell us? | [Follow-up](sparse-plan.md), same COLTAG sessions | [Schedule summaries](sparse.js) | Combined check of 69,786 forecasts across the two COLTAG analyses, independent event scan and augmented least squares, including training folds with a constant feature |

Repeated checks reuse responses. More forecasts do not add participants. See [results and data credits](results.md). Study and community links identify the original works. The project license does not relicense third-party materials.

## Study files

**Plan JSON** uses schema `the-gauntlet/panel/1`. Start with `source.mode`, `source.kind`, `source.note`, `source.total`, `source.entries` and `counts`. Entries and counts have the same order, including zeros. The plan holds the generation seed, allocation method, original and optional resampled counts, size, repeats, largest share gap and omissions. Each `pairs` record has one profile, one cell, one repeat number, a profile seed, a shared start seed and an AB or BA order. The start seed field is `trialSeed` in JSON and `paired_seed` in CSV. For a change-of-situation entry, `scenario` and `axis` describe the two questions, `first` and `second` give the selected actions. They are both inside a single scenario. Never treat that pair of choices as the two builds.

**Count JSON** uses schema `the-gauntlet/question/1`. Check `mode` before use. Under `ask`, rows are the preferred approach and columns the setting. Under `shift`, rows and columns are the two choices before and after a change. The 5 × 5 array includes all submitted response types. The nine `eligible` weights omit unsure and other responses. Leaving without submitting makes no record. The local tally is a convenience for one facilitator with informed participants. Keep real data and exports private.

**Source files** contain fictional card material, study prompts and public aggregates. The linked text profiles are generated. Run `npm run test:cards` after edits. The separate dashboard uses its existing test and recording formats. No sample file changes a live pilot.
