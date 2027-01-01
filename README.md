# Arrow Witness

A temporary venue can have perfectly legible signs and still send visitors in circles. Check the walk, identify which photograph deserves a second look, and test a change before printing anything.

[Watch the 100-second demo with English captions](https://youtu.be/i7k6u3Y6b_U) · [Jump to the six recorded results](https://youtu.be/i7k6u3Y6b_U?t=61)

**[Inspect six recorded Nebius readings](https://clagradi.github.io/arrow-witness/readings.html).** On three public photos of Ocean Path, the app kept no direction from the full frames. Give it a closer view of the same posts and one right turn survives. Try the editor's reading for A. Merging A and B would now add two turns the signs never offered. Include the worn third post and the decision goes back on hold. The replay works without a key. [Images, token counts and method](docs/acadia.md#six-readings-of-ocean-path).

[Walk the public demo](https://clagradi.github.io/arrow-witness/) · [Read a real sign](https://clagradi.github.io/arrow-witness/photos.html) · [Check a repeated pin](https://clagradi.github.io/arrow-witness/pin.html) · [Run the image reader](#photo-reader) · [See the method](docs/graph.md)

![An observed walk returns to the ticket desk at Pier 09. The sign at the east junction points right.](docs/observed.png)

## One pin. Two signs.

[Compare two Ocean Path posts](https://clagradi.github.io/arrow-witness/pin.html). Two public photographs from Acadia share every decimal of their catalog coordinates. Pick an arrow under each photo, or mark either one **Unsure**. Then try combining arrows, copying the first sign and keeping the faces separate. Even a perfect reading can turn into a bad visitor guide when the wrong records are merged.

**Two people, one screen.** Pick one arrow under each photo. Press **Pass this screen** before comparing and hand the device over when the photos disappear. The second reader starts fresh. Only then can you see the two readings side by side. [Download the offline edition](https://github.com/clagradi/arrow-witness/releases/download/v0.7.0/Arrow-Witness.html) for a laptop with no connection. It opens directly in a modern desktop browser.

[Read with a practice partner](https://clagradi.github.io/arrow-witness/pin.html#second=practice). You can get the same total and still disagree about which way to turn. Choose both arrows before you see what the first reader picked. Inspect a disputed post, add a separate note and download the two original readings alongside your recheck. To try it with someone you know, use **Invite a second reader** after your first pass. Or choose **Acadia · two posts** in the field case menu to keep your walk open.

<details>
<summary>See an example handoff and the two answers</summary>

![One reader chooses left on post B. A postcard hides the reading while the screen changes hands. The second reader chooses right. Both counted two arrows.](docs/handoff.png)

</details>

Add the third post to see why a missing reading should remain open. Use **Check your own survey** on a local file. Save an audit, reopen it in a different browser and record an unreadable face after a return visit. The next reader gets fresh counts from the observations and can undo the new reading. With the optional [local reader](#photo-reader), you can ask for one independent reading per photo after locking yours. [Photo sources, data format and limits](docs/acadia.md).

## The second reader

[Open an unsolved photo](https://clagradi.github.io/arrow-witness/#second-look). A staged first reading records one direction. Use **100%** or **200%** to inspect the lettering. The small photograph outlines the portion in view. Tap another part of it to move there, or focus the enlarged photograph and use the arrow keys. You can select more than one direction. Lock your own reading before looking at the earlier one. The next screen names each walk whose outcome changes and shows where to look on the boards. The photograph is from the [US National Park Service](https://npgallery.nps.gov/AssetDetail/cb80ba2c-e675-4fde-aef5-2c8989aab960). The initial miss, training hall and walks are fictional.

After locking, try **Loop**, **Level exit** and **Stairs**. The identical pair of arrows fails both walks in the first hall and passes both in the second. In the third hall, only the step-free check fails. Each walk must work for every arrow a visitor could follow. [Why the trail itself stays out of the graph](docs/longmire.md).

With the [local server configured](#photo-reader), start [the same exercise](http://127.0.0.1:4451/#second-look). After locking your answer, press **Ask Nebius to read this photo** to send the photograph and destination once. Compare the draft with your reading, the two boards and each simulated walk. Even a draft that predicts the right number of arrivals can miss one of the arrows. Keep either human reading. The report retains the draft directions for review. Each model call can cost credits.

To see what the image reader missed, choose **Compare the draft across all three halls**. The same arrows go through six checks without a second model request. The list identifies each false pass or lost pass. You can perform the same comparison on your own reading without a model.

Want to repeat it with a colleague? Record your reading, choose **Export report → Download photo package**, then open the file in another browser. A new reader starts without the earlier answers. The report holds one photograph with a link to each decision. Inspecting the file directly can reveal the history, so use the reader interface for a blind exercise.

## Can you spare two site visits?

An unambiguous reading can still be wrong. Choose **A shortcut with stairs** and expand **Challenge a pass**. Test a one-sign budget, then a two-sign budget. At Pier 09 the first check covers one passing walk. A different sign adds a second. Each hypothetical checks a different mapped exit. A [small exact search](docs/second-look.md) chooses the signs that cover the most different walks without counting one twice. Only real observations belong on the record.

## Take a blind reading

[Read a Studio sign](https://clagradi.github.io/arrow-witness/#studio-1) before you see the map. A volunteer thought it might point two ways. Which arrow belongs to Studio? Compare and record your answer, then look at what happens to the four walks. Two of them must avoid steps.

To try this around a table, [download the kit](https://github.com/clagradi/arrow-witness/releases/download/v0.2.0/Arrow-Witness-Tabletop.zip). It has a board, five cards you can photograph, three plans and a facilitator sheet. [Instructions and expected outcomes](docs/field-kit.md).

## Can two readers disagree and still get the same answer?

Open **Two arrows, one sign**. Ask someone else to read D without hints. For a deliberate mistake, pick only Left. Compare, then add Right before recording. [Compare each walk](docs/recheck.md#compare-saved-readings) shows how the incomplete reading would have passed all four walks. With both arrows recorded, every start can reach a loop. The app preserves the blind answer separately.

A model reading also stays separate. If the draft disagrees, the operator can keep the current selection, use the draft or mark the visible arrows manually. A failed request leaves the selection alone. Arrival counts appear after recording, so a better score cannot tip off the blind reader.

## One destination, two directions

[Look for Longmire](https://clagradi.github.io/arrow-witness/photos.html) on an actual trail sign. Record the arrows before revealing the reference. Then try the same reading at a fictional junction where a missed arrow can hide a loop. The photograph shows what is printed. The junction illustrates what can go wrong during an audit.

After checking your answer, expand **What did the text reader see?** A [local OCR experiment](docs/ocr/README.md) found Longmire on lines 7 and 11. Neither text line carried the arrow. The photos are still needed to see the two opposite directions.

The exercise contains twelve questions on four photographs, including two missing destinations. When running locally with a configured reader, choose **Read once with Nebius** after locking an answer. The model gets the whole JPEG and the destination, without the volunteer’s choice, zoom box, reference or route. [Photographs, rights and method](docs/photos.md) · [Run the separate photo benchmark](docs/field-benchmark.md).

## Try it at Pier 09

1. **A loop at the pier.** Follow the red line from the west gate. A right arrow at D sends visitors back to the ticket desk. The two starts at the other gate still pass. Select **Test the fix**. One changed sign serves all four listed walks, including the two that must avoid steps.
2. **A shortcut with stairs.** The shortest arrow works for a standard walk. Choose the west step-free walk and watch the trace stop at the steps.
3. **Two arrows, one sign.** A clearer reading at D can change all four outcomes. Select **Read without hints** and pass the screen to a second reader. The earlier reading, plan and proposal are covered. Compare before saving. Keep both arrows if both are really there. The app will not quietly pick the easier branch.
4. **No step-free exit.** Replacing arrows cannot create a missing physical path. The app withholds a proposal.

**Plans → Create or edit a plan** starts a small real survey. Each approach faces one sign. Walk both sides of a junction as separate approaches. Add physical paths, their distances and any stairs independently of the sign readings. The destination on the signs and the final location must have the same name; an imported plan with different destinations is rejected before it changes the current survey.

## Hand a review to another operator

Choose **Export report**, then send that single JSON file. In a fresh browser, choose **Plans → Open a report**. The preview recalculates the first and current walk outcomes and the current minimum proposal from the included plan, initial readings and ordered reviews. It never trusts a saved verdict. Continue to inspect the preserved reading history and the recalculated walk comparison. **Reset** returns to the report as opened, keeping its imported provenance.

All imported evidence is labelled **unverified**, including a claimed model draft. It does not become an observation made by the new operator or an authenticated Nebius result. Sample and illustration sources remain labelled. Check the physical signs and routes; attach a new photo when making a new observation. The ordinary JSON report excludes photos, credentials, provider identities and provider prose. Draft evidence contains only arrows and review flags. A report is limited to 256 KB and 64 reading reviews; its fields and review chain are validated on opening.

When a saved reading has an uploaded photo, **Export report** offers **Report only · no photos** or **Download photo package**. The second choice is explicitly labelled as containing images: share only with permission, and check visible personal details. It is a single local JSON file containing the compact report and up to 12 different photographs, with an 8 MB total limit (7 MB image allowance), 700 KB per JPEG and at most 1440 × 1440 pixels. New acquisitions are redrawn once on canvas and encoded as JPEG. Imported JPEGs are independently parsed, decoded and bounded; EXIF, comments and noncanonical application metadata are stripped without recompressing image data. Unsupported frames or color-transform metadata are rejected. No sanitization flag is trusted. Bytes sanitized by this version and their checksums remain stable on repeated transfers. Older packages may contain an ICC application segment; its removal changes the checksum once during migration. The decoder and dimensions are checked again, without trusting the old source label. Original filenames and external URLs are excluded. This removes metadata, not visible personal information.

Open the photo package through **Plans → Open a report**. Before any plan, earlier answer or route outcome is revealed, the second reader sees only the destination and an included photo. Select every visible arrow or explicitly choose No clear arrow; **Lock my reading** freezes that answer. Then compare the earlier/locked readings, passing walks and minimum correction. Keep the earlier reading or record the locked one, and inspect the recalculated walks. The blind answer remains in history even if rejected. Different photo acquisitions and their linked reading positions survive another photo-package export and reopening. Multiple readings link to one photograph rather than duplicating it or consuming additional photo slots. The counter describes readings, never a verified person or identity. Version 1 packages remain readable; exactly identical legacy images for the same approach are merged. Older lossy encodings with different pixels are not merged by visual guesswork. The ordinary report remains photo-free.

Image checksums, pixel dimensions and the link to the destination/sign/reading position are checked locally before a package changes the survey. These checks detect internal inconsistency, not authenticity, author identity, actual sign installation or a completed physical walk. Every imported image and source claim remains unverified. A missing image is never fabricated. Offline review works in a clean browser session **after the app has loaded**; the file itself is data, not a standalone application or offline installer. No network request is needed to open or review it.

**Current plan** remains a separate, compatible export of paths and arrow readings. It starts a new survey without evidence or history when imported. Older reports without the underlying plan cannot restore a session; the import explains this rather than inventing the missing information. No report can certify physical accessibility or emergency wayfinding.

## Photo reader

The local edition asks **NVIDIA Nemotron 3.5 Super VL on Nebius Token Factory** to associate arrows with a named destination. It sees one image and one label. It cannot see the event graph, recommended repair, previous answers or other signs. The reviewer can correct, reject or retain more than one direction. Only a confirmed reading enters the graph.

The public site runs the entire manual survey locally. For the direct model integration, use Node 22 or later. No runtime packages are required.

```sh
git clone https://github.com/clagradi/arrow-witness.git
cd arrow-witness
npm start
```

Open [the local server](http://127.0.0.1:4451/). To enable inference, set `NEBIUS_API_KEY` privately in the server process environment before starting. Never put a key into the website, repository or a shared terminal transcript. Open **Inspect reading**, choose an example or a cropped photo, then choose **Send to Nebius**. Each request may incur a charge. Review the draft, select all plausible arrows and confirm. Nothing is sent on page load. Avoid faces and personal data. [Provider setup, limits and failure handling](docs/nebius.md).

**Verification scope.** On 1 January 2027 the direct adapter completed six live readings on three public Acadia photos, once per framing. [Recorded drafts](public/acadia-trial.json) show the directions accepted after the local checks. The sample is too small to estimate model accuracy. Automated tests use simulated responses. The illustrated venue signs are synthetic. The four single-photo exercises and three Acadia images use public, independently sourced photographs. Confirm real distances, surfaces, clearances and routes with venue staff. The app checks supplied stair flags only. Never use it to certify accessibility or direct emergency travel.

## How a proposed correction earns its label

- [Robust walks](docs/graph.md) require every listed interpretation to reach the destination from every starting walk. A failing trace supplies a concrete counterexample.
- [Where to look again](docs/recheck.md) measures the change in passing walks under a single clearer reading. Other observations stay fixed. These are hypotheses, never probabilities or physical repairs.
- [The plan editor](docs/plan-builder.md) supports one destination, up to 12 oriented approaches and 12 starts. Changing the paths, starts, approach identities or destination clears stale readings.
- The solver enumerates small edits by size. Shorter walks break ties. At the 8,000-candidate browser limit, an unproved result is withheld from the UI and export. A printable field sheet keeps simulated and observed results separate.

## Reproduce the checks

```sh
npm ci
npx playwright install chromium webkit
npm test
npm run test:browser
npm run test:field
npm run acadia
npm run acadia -- --post
npm run benchmark -- --sheet
```

The [benchmark](docs/benchmark.md) renders twelve public fixtures and leaves model metrics empty by default. Live scoring is opt-in and requires a separate request cap. The browser check serves the static build and a local test endpoint, checks keyboard and phone layouts with axe, prints the checklist, and tests review, cancellation and exports. The graph tests compare the solver against exhaustive small cases.

Run `npm run acadia:pack` to make the self-contained `field-copy/Arrow-Witness-evidence.html`. It includes all six verified inputs, the recorded readings, the decision exercise and licenses. No local server, network or API key is required to use it.

## Related work and credits

[SignAgent](https://signagent.com/airports/) and [Signplanr](https://signplanr.com/help/maps/detect-signs-from-a-plan) address sign management and plan extraction. [Automatic sign placement](https://www.sciencedirect.com/science/article/pii/S0097849320300248) is an established research problem. This prototype concentrates on the morning before an event, when someone needs to tell a confusing photo from a real conflict between signs and paths, with evidence a volunteer can check on foot.

Built with OpenAI Codex assistance. Original code and venue illustrations are [MIT licensed](LICENSE). The browser bundles local copies of [Archivo](public/fonts/archivo-license.txt) and [IBM Plex Mono](public/fonts/plex-license.txt) under their font licenses and an [icon subset from Lucide](public/lucide-license.txt). The [four gallery photographs](docs/photos.md#credits) retain their own licenses or public-domain status. The [Acadia photographs](docs/acadia.md#public-source-files) by Aislinn Gara Grady, National Park Service, are public domain. No runtime analytics or external font requests.
