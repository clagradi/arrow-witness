# Studio tabletop field kit

The Studio kit gives a judge a short hands-on version of the observation workflow. Its intended play time is three to five minutes after printing and cutting. Two people can compare an initial uncertain reading with a second reading entered before the route and proposal are revealed. This duration is a design target; no participant timing study has been run.

The exercise uses three signed approaches, one destination and four starting walks. Two starts require avoiding marked steps. All distances and route data are synthetic. The board and cards stay on a table and must never be installed as public wayfinding.

## Read a sign without printing

[Open card 1](https://clagradi.github.io/arrow-witness/#studio-1) to read the Studio sign before seeing a map or a proposed change. Select the arrow you see, compare with the earlier reading, and decide what to record. Check all four walk results on the plan. Try [card 2](https://clagradi.github.io/arrow-witness/#studio-2) and [card 3](https://clagradi.github.io/arrow-witness/#studio-3) from a fresh page or use the field case menu. The illustrated signs use the same Studio arrows as the cut-outs, in a different setting. A second destination on the sign tests which arrow belongs to Studio.

[Download the print kit](https://github.com/clagradi/arrow-witness/releases/download/v0.2.0/Arrow-Witness-Tabletop.zip) or [view the three-page PDF](https://github.com/clagradi/arrow-witness/releases/download/v0.2.0/Arrow-Witness-Tabletop.pdf). The ZIP also includes three importable plans and separate images of all five cards.

## Generate the kit

With the repository's existing dependencies installed and `dist/` already built:

```sh
node scripts/field-kit.mjs
```

The default output is `test-results/field-kit/`. Override the output directory or set a path to an existing Chromium installation as needed.

```sh
node scripts/field-kit.mjs --out=test-results/facilitator-kit
node scripts/field-kit.mjs --executable='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
```

The generator uses the existing Playwright dependency, bundled fonts, Node built-ins and the application's real graph, importer and local server. It adds no dependencies. It renders three A4 PDF pages, five PNG cards, three canonical JSON plans, a printable HTML source, a brief README, license notices, and a private UI verification result and screenshot. No requests reach the public website or any model provider during generation or verification.

The PDF's first page is the facilitator's complete instruction and answer sheet. The second page is the board, and the third contains the five cut-out cards. Print pages two and three at actual size. Dark text and thin rules sit on white paper to limit ink use. The application link is clickable in the PDF and printed in full. A QR code is omitted to keep the generation dependency-free.

## The experiment

Keep A and C in place throughout. Change only the B card between rounds. The top of the printed board is Ahead, and the bottom is Back. A card names the first direction of travel; a bent path continues to the next letter without a new decision.

1. Import `01-first-reading.json`. The initial B observation contains both back and right. Every plausible branch must arrive, so its successful right branch cannot hide the loop through B, C and A. All four robust arrival checks fail.
2. Select **Reread B without hints** and give the second reader the screen. In that dialog choose **New photo** and provide a cropped camera photograph of B-01, or the included `signs/B-01.png`. The PNG is a generated copy of the printable card, not a camera image. Read the actual down arrow, called **Back** in the application, compare with the earlier uncertain observation, then record it. The arrow remains back even though the proposed right arrow would be more convenient. The loop still fails all four starts.
3. Test the proposal and return to Observed. The planned right arrow passes all four modeled starts, while the actual down observation remains intact.
4. Import `02-stairs.json` and use B-02. Its upward arrow takes a shorter path containing steps. Both standard starts arrive, while both step-free starts fail. A right arrow would pass all four.
5. Use B-03 and import `03-confirmed-direction.json` as the exercise's confirmed right reading. All four starts arrive, and no further sign correction is needed.

The generated PNGs let a judge try the manual import and blind-review flow immediately. Printing and photographing the cards adds a camera exercise. Neither method measures the photo model's accuracy, and the app does not contact a provider for this kit.

## Verified results

| State | Arriving starts | Smallest all-start correction |
| --- | --- | --- |
| Initial B back-or-right | 0 of 4 | One sign, B right |
| Independently confirmed B back | 0 of 4 | One sign, B right |
| B ahead, through steps | 2 of 4 | One sign, B right |
| Confirmed B right | 4 of 4 | Zero changes |

`tests/field-kit.test.js` checks the canonical importer, concrete loop witness, one-sign recheck alternatives, preserved observations, stair-specific outcomes, optimal corrections, generated-card agreement and isolated fixture data.

```sh
node --test tests/field-kit.test.js
```

The generator also serves the actual current `dist/` on a separate ephemeral loopback port and imports all three JSON files through **Plans → Import plan**. It loads the B-01 PNG through the real photo input inside the blind dialog, verifies that the earlier-answer tools are hidden before comparison, records Back, checks the unchanged failure count, compares the proposal, and then checks the stair and confirmed-direction plans. It fails on page errors or external requests. Its private `verification.json` reports the checked counts and its screenshot shows the real review state.

The final PDF was rendered with the already-installed Poppler renderer and visually reviewed. It has three A4 pages, readable text and card glyphs, an uncluttered board, and no cropped content. Font metadata is retained through the PDF generator. Archivo and IBM Plex Mono are SIL Open Font License 1.1 fonts, and full notices accompany the output. Original kit source and layout follow the project's MIT license.

## Limits

This is a deterministic synthetic tabletop exercise. A successful run demonstrates the application's behavior under its supplied model. It does not show real venue accessibility, visitor outcomes, external image-model accuracy, physical scanner behavior or a learner study. Real routes require separately surveyed surfaces, distances, clearances and other conditions. A supplied stair flag alone is insufficient to certify an accessible path. Any publication or distribution of the generated bundle is a separate action.
