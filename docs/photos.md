# What did the sign actually say?

[Read the signs](https://clagradi.github.io/arrow-witness/photos.html) · [Run the same inputs locally](field-benchmark.md)

At the Wonderland Trail junction, the same place name appears twice. A reader who returns one direction can quote a real arrow and still miss the other. In a crowded venue that omission can change which routes an organizer believes will work.

[An independent text-only check](ocr/README.md) found both instances of Longmire. The matching lines from that offline experiment become visible after you lock each answer. They do not enter any provider request.

## How to read

1. Read the label at the top. Inspect all the panels in the photograph. **Full photo** fits the entire frame. The expand icon opens the unaltered file.
2. Select every direction visibly tied to that destination. Up means ahead and down means back. Use **No clear arrow** when there is no visible association. Do not infer the way from geography.
3. Check your reading. A missing, extra or substituted arrow changes the set. Expand the test junction to see how the two readings behave.
4. On a local server with a configured image reader you can request a separate reading. This can cost money. A successful response stays alongside the first one. A failed request never counts as an empty prediction.

The page keeps this exercise in tab memory until a restart, navigation or reload. The dashboard opens it in a new tab to preserve an unsaved plan. No model is embedded in the public site.

## What the exercise tests

There are twelve labels across four public images. Nine have one direction, one has two directions, two have no legible match. A first visual inspection catalogued the panels. A second AI reader received the same pictures without the initial answers. We used labels both passes agreed on and excluded obscured words. The negative examples ask for a label that cannot be read in the photograph. No claim is made about what a partly hidden board says. These are development labels, with no independent human ground truth or field survey. Four images are too few to estimate general model accuracy.

Each provider request contains the full JPEG and the target. An in-page crop is just an aid for human inspection. The local server receives no reference answer, previous reply, score, site name, filename or map. The model may of course read other text visible in the photograph. The reader returns a set of directions only when the target is matched in its transcription. The exercise and the command-line benchmark use the same [fictional junction](../src/probe.js).

For example, at this junction **left** reaches a hall and **right** loops back. A reading of left alone reports arrival for both walks. A reading of left and right forces the auditor to flag the loop. Neither result describes the trail to Longmire. Photographs alone cannot verify a path, current signs, distances or accessibility.

## Credits

The MIT license in this repository covers our code and original illustrations. The photographs below have separate terms. Each image is a byte-for-byte copy of the linked 960-pixel-wide Wikimedia Commons rendition. The browser can magnify a region using CSS. No retouching or synthetic imagery was used. Authors and agencies have not endorsed this project.

### Mount Rainier, USA

[Wonderland Trail Junction (DSC05963.JPG)](<https://npgallery.nps.gov/AssetDetail/cb80ba2c-e675-4fde-aef5-2c8989aab960>) by NPS Photo. [National Park Service · public domain](<https://npgallery.nps.gov/AssetDetail/cb80ba2c-e675-4fde-aef5-2c8989aab960>).

[Download on Commons](<https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/The_Rampart_Ridge_Trail_connects_to_the_Wonderland_Trail_for_further_adventures%2C_or_loop_back_to_Longmire._%28cb80ba2c-e675-4fde-aef5-2c8989aab960%29.JPG/960px-The_Rampart_Ridge_Trail_connects_to_the_Wonderland_Trail_for_further_adventures%2C_or_loop_back_to_Longmire._%28cb80ba2c-e675-4fde-aef5-2c8989aab960%29.JPG>) · [Bundled image](../public/signs/wonderland.jpg) · 960 × 1440 pixels

SHA-256 `7f2b121cdb7dae281d5d0f26e422a8a834f211d2cd83688f397b8fb5f45033e3`

### Neuschwanstein, Germany

[Signpost for visitors at Neuschwanstein.jpg](<https://commons.wikimedia.org/wiki/File:Signpost_for_visitors_at_Neuschwanstein.jpg>) by Wilfredo Rodríguez (Wilfredor). [CC0 1.0](<https://creativecommons.org/publicdomain/zero/1.0/>).

[Download on Commons](<https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Signpost_for_visitors_at_Neuschwanstein.jpg/960px-Signpost_for_visitors_at_Neuschwanstein.jpg>) · [Bundled image](../public/signs/neuschwanstein.jpg) · 960 × 640 pixels

SHA-256 `70216a8d785d199dcfaa0d6943283b45e1443fa5f93d3a36c2796d2c2c2ed86c`

### Mönchengladbach, Germany

[Direction signs for cyclists in MG (2026-12) Germany.jpg](<https://commons.wikimedia.org/wiki/File:Direction_signs_for_cyclists_in_MG_(2026-12)_Germany.jpg>) by Johann Artur Jans Gutmann (Kaap bij Sneeuw). [CC0 1.0](<https://creativecommons.org/publicdomain/zero/1.0/>).

[Download on Commons](<https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Direction_signs_for_cyclists_in_MG_%282026-12%29_Germany.jpg/960px-Direction_signs_for_cyclists_in_MG_%282026-12%29_Germany.jpg>) · [Bundled image](../public/signs/mg-cyclists.jpg) · 960 × 841 pixels

SHA-256 `9661a58f221a262b9bfb273055e91608221eae9945fba0d292971103d2e8c6c5`

### Cedar Grove, USA

[Directional sign, Cedar Grove GA.jpg](<https://commons.wikimedia.org/wiki/File:Directional_sign,_Cedar_Grove_GA.jpg>) by John Phelan (Faolin42). [CC BY 4.0](<https://creativecommons.org/licenses/by/4.0/>).

[Download on Commons](<https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Directional_sign%2C_Cedar_Grove_GA.jpg/960px-Directional_sign%2C_Cedar_Grove_GA.jpg>) · [Bundled image](../public/signs/cedar-grove.jpg) · 960 × 720 pixels

SHA-256 `1ba8fbdc51ce5c00efeec436cb151cc841ab11063bef0d77bfc37740d105abf9`
