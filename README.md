# Arrow Witness

A temporary venue can have perfectly legible signs and still send visitors in circles. Check the walk, identify which photograph deserves a second look, and test a change before printing anything.

[Walk the public demo](https://clagradi.github.io/arrow-witness/) · [Read a real sign](https://clagradi.github.io/arrow-witness/photos.html) · [Run the image reader](#photo-reader) · [See the method](docs/graph.md)

![An observed walk returns to the ticket desk at Pier 09. The sign at the east junction points right.](docs/observed.png)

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

**Plans → Create or edit a plan** starts a small real survey. Each approach faces one sign. Walk both sides of a junction as separate approaches. Add physical paths, their distances and any stairs independently of the sign readings. Save a versioned JSON plan before leaving the tab. Photos are excluded. Export a separate report to retain the proposed changes, alternative readings, review history and modeled outcomes.

## Photo reader

The local edition asks **NVIDIA Nemotron 3.5 Super VL on Nebius Token Factory** to associate arrows with a named destination. It sees one image and one label. It cannot see the event graph, recommended repair, previous answers or other signs. The reviewer can correct, reject or retain more than one direction. Only a confirmed reading enters the graph.

The public site runs the entire manual survey locally. For the direct model integration, use Node 22 or later. No runtime packages are required.

```sh
git clone https://github.com/clagradi/arrow-witness.git
cd arrow-witness
npm start
```

Open [the local server](http://127.0.0.1:4451/). To enable inference, set `NEBIUS_API_KEY` privately in the server process environment before starting. Never put a key into the website, repository or a shared terminal transcript. Open **Inspect reading**, choose an example or a cropped photo, then choose **Send to Nebius**. Each request may incur a charge. Review the draft, select all plausible arrows and confirm. Nothing is sent on page load. Avoid faces and personal data. [Provider setup, limits and failure handling](docs/nebius.md).

**Verification scope.** The direct adapter has been exercised with simulated provider responses. No live Nebius accuracy result is claimed. The illustrated venue signs are synthetic. The four exercise photos are public, independently sourced examples. Confirm real distances, surfaces, clearances and routes with venue staff. The app checks supplied stair flags only. Never use it to certify accessibility or direct emergency travel.

## How a proposed correction earns its label

- [Robust walks](docs/graph.md) require every listed interpretation to reach the destination from every starting walk. A failing trace supplies a concrete counterexample.
- [Where to look again](docs/recheck.md) measures the change in passing walks under a single clearer reading. Other observations stay fixed. These are hypotheses, never probabilities or physical repairs.
- [The plan editor](docs/plan-builder.md) supports one destination, up to 12 oriented approaches and 12 starts. Changing the paths, starts, approach identities or destination clears stale readings.
- The solver enumerates small edits by size. Shorter walks break ties. At the 8,000-candidate browser limit, an unproved result is withheld from the UI and export. A printable field sheet keeps simulated and observed results separate.

## Reproduce the checks

```sh
npm ci
npx playwright install chromium
npm test
npm run test:browser
npm run benchmark -- --sheet
```

The [benchmark](docs/benchmark.md) renders twelve public fixtures and leaves model metrics empty by default. Live scoring is opt-in and requires a separate request cap. The browser check serves the static build and a local test endpoint, checks keyboard and phone layouts with axe, prints the checklist, and tests review, cancellation and exports. The graph tests compare the solver against exhaustive small cases.

## Related work and credits

[SignAgent](https://signagent.com/airports/) and [Signplanr](https://signplanr.com/help/maps/detect-signs-from-a-plan) address sign management and plan extraction. [Automatic sign placement](https://www.sciencedirect.com/science/article/pii/S0097849320300248) is an established research problem. This prototype concentrates on the morning before an event, when someone needs to tell a confusing photo from a real conflict between signs and paths, with evidence a volunteer can check on foot.

Built with OpenAI Codex assistance. Original code and venue illustrations are [MIT licensed](LICENSE). The browser bundles local copies of [Archivo](public/fonts/archivo-license.txt) and [IBM Plex Mono](public/fonts/plex-license.txt) under their font licenses and an [icon subset from Lucide](public/lucide-license.txt). The four [photographs](docs/photos.md#credits) retain their own licenses or public-domain status. No runtime analytics or external font requests.
