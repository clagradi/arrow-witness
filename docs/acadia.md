# A coordinate can name several approaches

[Try the two photographs](https://clagradi.github.io/arrow-witness/pin.html). Read Ocean Path at each post before comparing. If the grain makes a direction hard to see, choose **Closer**. Mark it **Unsure** if it still needs a second look.

Imagine preparing a visitor guide from a folder of geotagged photographs. A spreadsheet groups photographs by location and destination. Should it keep the first arrow or combine what it found? In this pair, either rule changes what at least one sign says. A survey team can catch that mistake before making a map or printing a replacement.

## Two readers at one table

Read the two signs first. **Pass this screen** appears next to **Compare readings**. Choose **Hide choices and pass**. Wait until you see the handoff page before you give someone the device. The viewer checks the catalog photographs and clears the previous zoom, selections and visible results. If a photograph fails to load, the first reader keeps their answers and can try again.

The next person presses **Start my reading**. They can choose **Unsure** on either sign. **Compare readings** opens the two sets of choices, the editor markings and any questions for review. Try **Inspect B** if you disagree. Use **Save both readings** to keep a record. The original choices survive a recheck, and the export labels the first source as `device`.

The first reading is held in the open page’s memory. The app writes neither a link nor a saved file during the handoff. Closing or refreshing the tab loses unsaved choices. This is a courtesy between readers, not a way to prove they worked independently. Anyone can inspect their own browser. If a survey is open further down, its contents remain on that page too. Use a fresh tab for a shared device.

## Without a network

Download [Arrow-Witness.html](https://github.com/clagradi/arrow-witness/releases/download/v0.7.0/Arrow-Witness.html) before leaving. Open the saved file in a current desktop browser. If a phone's file preview cannot run JavaScript, use [the regular page](https://clagradi.github.io/arrow-witness/pin.html) while online. The single file contains five JPEGs, fonts, licenses, and the Acadia comparison and survey tools. It has no model service. External source pages and the web link for a distant reader need a connection.

On two offline laptops, **Save comparison** on one and move the JSON file to the other. The second reader chooses **Open a saved comparison** before starting. The [practice file](https://github.com/clagradi/arrow-witness/releases/download/v0.7.0/Practice-Reader.json) has the same two scripted choices as **Try a practice partner**. It is an example of a file transfer. No person or model supplied the practice answers.

To reproduce the file from this tag with Node 22 or later, run `npm ci` and `npm run build:field`. In `field-copy`, run `shasum -a 256 -c SHA256SUMS` to check both files. After installing the Playwright Chromium and WebKit browsers, `npm run test:field` exercises the saved file with networking disabled, including transfer between browser engines and an uncertain reading.

## A second reader at the same pin

1. Read both posts. **Invite a second reader** gives you a link to send, or you can share the JSON from **Save comparison**. For a solo test, [try the practice partner](https://clagradi.github.io/arrow-witness/pin.html#second=practice). That reader is a fixed example.
2. Open the link in a new tab or select **Open a saved comparison** on a fresh page. The app checks both medium JPEGs against the local catalog. It keeps the first choices off screen until you enter both of yours and press **Compare readings**.
3. Try Ahead on A and Right on B with the practice partner. They read Ahead and Left. Either pair would add two arrows when combined. At B the two readers picked opposite turns. A shared total hides the disagreement.
4. Choose **Inspect B** and read the selected carving again. Your new note sits beside the original observations. **Unsure** keeps the face open. An arrow that still differs from the editor leaves it open too. Even if the two readers agree, a difference from the editor deserves inspection.
5. **Save both readings** exports an end-of-review record. The original questions are listed in `review`. The optional second look appears in `followUp.rechecks` and the remaining questions in `followUp.stillOpen`. **Remove note** withdraws a recheck. Only the single-reader `acadia-comparison.json` starts another independent reading.

The link contains the two directions and a short catalog check in its fragment. The check catches transcription mistakes. Anyone with the URL can decode or replace the choices. Links omit identities, device information, model readings and photographs. File imports accept at most 64 KiB of Acadia v1 JSON with the two matching source URLs, identifiers and hashes in order. The app uses its own photographs and editor readings, recalculates both totals, and labels any supported model fields supplied by file as unverified. It ignores imported scores and free text. File and link handling never request inference. A matching image cannot establish who recorded an observation or verify the route.

## Direct observations

All three National Park Service records give exactly **44.3593788146973, −68.2397308349609** for Acadia National Park, Maine. Open the location fields on the records below to check. The captions identify separate approaches. The photo readings are our editorial judgments of the carvings and may be challenged.

| Record | Where the caption places it | What we can see for Ocean Path |
| --- | --- | --- |
| [A · Beach overlook](https://npgallery.nps.gov/AssetDetail/18204392-26dc-45d4-bf4d-20ccdf145a67) | By the path near the overlook | Ahead. At high resolution look for two shaft edges, a flat base and a triangular tip under the letters. |
| [B · Upper post](https://npgallery.nps.gov/AssetDetail/12825a99-8fd6-4eed-8d53-2a2ee6ba7cd3) | Top of the stairs from the upper lot | Right. The left arrow one line above belongs to Beehive. |
| [C · Foot of the stairs](https://npgallery.nps.gov/AssetDetail/fa6ca475-a235-48bc-9359-fb5f64c44e1b) | Base of the stairs to the upper lot | Open. We can read the words. A split in the timber makes the arrow uncertain. Get a clearer view of this particular face. |

Each picture has its own ID. The pin is a catalog field. The camera positions, distances and connections between photos are unknown. This is a hypothetical import error. We have no evidence of an error in the park’s signage, a guide or a real navigation product.

The [park guide](https://www.nps.gov/places/sand-beach.htm) describes 51 steps on one approach to Ocean Path, separate from the 37 steps down to the beach. The photographs cannot establish all alternatives or prove a route step-free. This exercise provides no navigation advice. No on-site inspection was made.

## Count the changed observations

An association is one arrow on one approach. The reference pair consists of A ahead and B right. The import simulation always uses this disclosed pair, independently of your answer and the optional model.

| Policy | A after import | B after import | Unsupported additions | Losses |
| --- | --- | --- | ---: | ---: |
| Combine arrows | Ahead, right | Ahead, right | 2 | 0 |
| Copy A to B | Ahead | Ahead | 1 | 1 |
| Keep separate | Ahead | Right | 0 | 0 |

Compare each assigned set with the original on that face. Count additions and omissions independently. An open reading blocks numerical claims about that group. Try **What if a third sign is too worn to read?** and download the three observations. Load that file into **Check your own survey**. The first pair's calculations remain intact and the larger group goes on hold.

These numbers describe a difference in data. They do not measure lost visitors, risk or field accuracy. For the next step, the [three halls exercise](https://clagradi.github.io/arrow-witness/#second-look) tests how a single real sign reading would play out in three explicitly fictional layouts.

## Hand a survey to a second reader

1. Open **Check your own survey** and select **Check sheet**. In the fictional venue, combining the two Hall 2 faces adds two unsupported arrows. The terrace entrance is unreadable, so the Cafe pair stays unresolved.
2. Select **Save audit with coordinates**. Open the downloaded file with **Open JSON file** in a clean browser on the same page. You can also paste its contents and select **Check sheet**.
3. For this rehearsal, imagine a clear second photograph of the terrace entrance shows **Left**. Select that direction under **Return visit** and press **Record reading**. The combined total rises from two to four. **Undo last reading** restores the unanswered question. Never guess a direction from a nearby sign.
4. Save the updated audit, or choose **Save observations only** for a plain version 1 sheet. Both downloads include coordinates. The original file stays unchanged. Manual JSON edits start a new review, clearing in-tab undo history.

An audit (`kind: "pin-audit"`) can be up to 1 MiB. The reader validates all nested observations together and recomputes groups, decisions and totals from scratch. It cannot verify the observer or the physical reading. It preserves order inside each group because the first observation matters. An audit does not store how different groups were originally interleaved. The editable sheet normalizes directions and destination text and must fit the limits below.

## Try a survey of your own

Use **Check your own survey**. A file stays in the browser. The analysis makes no requests, saves no browser state and displays the input as text. The optional JSON download includes your labels and coordinates, so check it before sharing. Reloading clears the page.

```json
{
  "version": 1,
  "observations": [
    {"id":"foyer","label":"Facing the lobby","target":"Hall 2","lat":0,"lon":0,"arrows":["left"]},
    {"id":"lift","label":"Facing the lift","target":"Hall 2","lat":0,"lon":0,"arrows":["straight"]}
  ]
}
```

The example is fictional. Use a unique approach ID of up to 48 ASCII letters, digits, hyphens or underscores. Labels and targets take up to 90 characters. A reading is a set drawn from `left`, `straight`, `right` and `back`. An empty list means no reliable reading. The form accepts 1–256 records and up to 256 KiB of UTF-8 JSON. Latitude and longitude must be numbers within their geographic ranges.

Grouping requires equal coordinates **as JavaScript numbers** and an equal destination after trimming, collapsing whitespace and lowercasing. There is no proximity search or rounding step. Nearly identical positions stay separate at the precision of the parsed numbers. A shared location with a different destination is a different group. Repeated groups are classified as matching, different or in need of review. Matching readings alone cannot identify the same sign. The [core](../src/pin-audit.js) never replaces observations.

## Independent readers

For the optional model, follow the [local reader setup](../README.md#photo-reader) and open [the local exercise](http://127.0.0.1:4451/pin.html). Lock both choices. Each press asks Nebius Token Factory for a single independent Nemotron 3.5 Super VL reading. Provider usage can cost money. A request contains the destination and one complete verified medium JPEG. Neither the detail viewport nor your observation, the pin or the other post enters the prompt. The higher-resolution files are only used by the viewer. The app does not ask a model to merge data, infer a route or review your own survey.

You can request A and B in either order. The comparison identifies missing readings and differences without replacing your observations. The saved comparison records separate responses, public photo hashes, provider and model identifiers, and the three hypothetical imports. The model transcript, visual explanation and photo bytes stay out of the report. A reset discards drafts and cancels outstanding work in the client. A request already delivered to a provider may still be billed. The browser test uses a simulated transport. The separate experiment below used the direct production adapter.

As a lexical control, Apple Vision revision 3 returned zero text observations on each of the three full medium JPEGs. We ran C and B once, then added A in a separate run with identical settings. Accurate mode, English and German, one best candidate, no vocabulary, language correction, resizing, crop or text hints. See the [original observation lists and settings](acadia-ocr.json). This small result measures text extraction alone. It says nothing about arrow recognition or relative model performance.

## Six readings of Ocean Path

[Open the comparison](https://clagradi.github.io/arrow-witness/readings.html) or inspect the [recorded inputs and drafts](../public/acadia-trial.json). The comparison starts on B. Try A, add the editor's reading and then include C. You can do all three steps offline in the standalone file.

On 1 January 2027 the project author ran the three medium NPS photographs through `nvidia/Nemotron-3.5-Super-VL` directly on Nebius Token Factory. Each request contained one image, the target “Ocean Path” and the same instructions. The model saw no editor answer, prior result, annotated rectangle, map or other sign. Two configuration attempts failed before the six completed readings. The provider rejected the schema keyword `uniqueItems`. Uniqueness is still enforced locally.

| Post | Full photo | Post detail | Editor's reading |
| --- | --- | --- | --- |
| A · Beach overlook | No direction | No direction | Ahead |
| B · Top of the stairs | No direction | Right | Right |
| C · Foot of the stairs | No direction | No direction | Unclear |
| Input / output tokens | 5,481 / 204 | 3,198 / 221 | |

These are the directions **retained by the adapter**. It clears an answer when the model flags an unreadable sign, fails to associate a row with the target, or returns text that lacks the destination. A blank is a request for review. A failed request never counts as a blank. The app retained no raw response text, so we cannot distinguish the reasons for any individual blank.

The detail run recovered B using 2,283 fewer input tokens over the three calls. Its other agreement with the editor is the blank for C. A still needs a reader. Taking the editor's A and the detail draft for B, a union would add a right turn to A and an ahead arrow to B. The [grouping logic](../src/pin-audit.js) keeps the approaches separate. Including C puts the decision back on hold.

The full run came first. We then used the existing Post view rectangles from [the earlier viewer](https://github.com/clagradi/arrow-witness/blob/8b49e9a/src/acadia.js), enlarged threefold with Lanczos, and encoded them as JPEG. The new framing changes size, context and encoding together. One reading per condition on three photos cannot isolate the cause or establish general accuracy. An editor interpretation is no substitute for visiting the site.

### Check the recording offline

After installing the development dependencies, run the following in the project directory.

```sh
npm run acadia
npm run acadia -- --post
npm run acadia:pack
npm run test:readings
```

The first two commands validate the inputs and write fresh, unscored files under `test-results/`. The third verifies the six images and builds `field-copy/Arrow-Witness-evidence.html`. The fourth checks the same decision in Chromium and WebKit and substitutes a changed image to ensure the comparison stops. All four commands work without a key. The recording is pinned by SHA-256 in [acadia-evidence.js](../src/acadia-evidence.js). The hash checks local consistency, without authenticating the provider. To compare the three encoded details byte for byte with their source rectangles, run `npm run acadia:pack -- --regenerate` with FFmpeg. Different encoder builds can produce different bytes.

### Request a new sample

These commands spend provider credits. Set `NEBIUS_API_KEY` privately in the process environment only if you intend to run them. Each command allows up to three requests, stops at the first failure and never retries. The script calls the same [server-side reader](../src/nebius.js) with a 30-second timeout, waits 11 seconds between requests and stores only an allowlisted result in a new local directory. Reruns can differ. The recording on this page is never replaced.

```sh
npm run acadia -- --live --max-requests=3
npm run acadia -- --post --live --max-requests=3
```

Alternatively, open [the local comparison](http://127.0.0.1:4451/readings.html) with the [local server configured](nebius.md#run-locally). Request just one frame. Fresh drafts appear separately from the saved evidence.

## Public source files

All five files are unmodified NPGallery renditions. **NPS Photo by Aislinn Gara Grady**, National Park Service. Each linked catalog record lists public domain, full granting rights. The application adds a removable outline when reviewing the photographs. It does not change the stored images. No affiliation or endorsement is implied.

| File | Dimensions | SHA-256 |
| --- | --- | --- |
| [acadia-path.jpg](https://npgallery.nps.gov/GetAsset/18204392-26dc-45d4-bf4d-20ccdf145a67/proxymdres.jpg) | 1512 × 1006 | `7e922412c8c144edc83f7682b7e2ee27398f71fa885a6e3527ad75d43e7b50d6` |
| [acadia-path-full.jpg](https://www.nps.gov/npgallery/GetAsset/18204392-26dc-45d4-bf4d-20ccdf145a67/proxy/hires) | 3024 × 2012 | `b1689272ff4c3c0f03ede8bb9c18dc8fc57ed34fba9e239d85b33c74e285f792` |
| [acadia-upper.jpg](https://npgallery.nps.gov/GetAsset/12825a99-8fd6-4eed-8d53-2a2ee6ba7cd3/proxymdres.jpg) | 1512 × 1006 | `d419bb1304b7df7f609afc0520e50f401c673baecf72648e12278d050fe9efd0` |
| [acadia-upper-full.jpg](https://www.nps.gov/npgallery/GetAsset/12825a99-8fd6-4eed-8d53-2a2ee6ba7cd3/proxy/hires) | 3024 × 2012 | `4f0a637340fa723945597c36b7851e240c112c480f75b5dbe9d98548d6425fbd` |
| [acadia-lower.jpg](https://npgallery.nps.gov/GetAsset/fa6ca475-a235-48bc-9359-fb5f64c44e1b/proxymdres.jpg) | 1006 × 1512 | `4cace717c011f72d67a239c4279c91699fe6c0ed1b16092ef31f6a1ed973b034` |
