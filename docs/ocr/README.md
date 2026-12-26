# The two Longmires

[Read the original sign](https://clagradi.github.io/arrow-witness/photos.html) · [See the photograph and credits](../photos.md#credits) · [Inspect the raw text](wonderland.json)

On the Mount Rainier photograph, the seventh line of the saved text says **LONGMIRE**. So does the eleventh. Their top text candidates both have confidence 1. Neither line includes an arrow character. Look back at the sign and the arrows point in **opposite directions**. A route check that drops the second possibility can miss a loop.

This was a separate, local Apple Vision text-recognition experiment. It does not evaluate Nebius. It measures what can be recovered by looking for words in recognized text before associating those words with arrows.

## Results

| Input | Text lines | Lines with a directional arrow character |
| --- | ---: | ---: |
| [Wonderland](wonderland.json) | 12 | 0 |
| [Neuschwanstein](neuschwanstein.json) | 11 | 0 |
| [Mönchengladbach](mg-cyclists.json) | 26 | 0 |
| [Cedar Grove](cedar-grove.json) | 5 | 0 |

All ten present labels matched complete words within at least one line. Neither absent label matched. Joining all lines in returned order produced the same counts. There were 54 lines in total.

Four selected photographs with overlapping queries cannot establish accuracy on unseen signs. An arrowhead may be a shape, not a character. We did not use word positions, classify any arrows with OCR or measure the performance of other recognition systems. The reference directions and artificial walk are separate from this measurement.

## Method and reproduction

One on-device [Vision text request](https://developer.apple.com/documentation/vision/vnrecognizetextrequest) per unmodified, checksum-verified photograph. Accurate mode, revision 3, English and German, language correction off. No target, custom words, crops or maps. We kept the top candidate of each observation. The [settings](settings.json) and [line matches](scores.json) are available here. The photo exercise reveals only the matching lines after an answer, and never sends them to a model.

The scoring step normalizes text with NFKC, converts to lowercase, replaces non-alphanumeric runs with a single space, and checks contiguous whole words. A directional glyph has a Unicode name containing ARROW and at least one of LEFT, RIGHT, UP, DOWN, NORTH, SOUTH, EAST or WEST. The signal is lexical only.

From the project root, check saved results without contacting a service. Python uses only its standard library.

```sh
python3 scripts/score-ocr.py
node --test tests/ocr.test.js
```

For a new measurement on macOS with the Xcode command line tools, use an empty `test-results/ocr` directory. The macOS version and available recognition languages may affect the results. The reusable scripts use repository-relative paths. Only file paths in the archived photo records have been shortened to match this checkout.

```sh
xcrun swift scripts/recognize.swift
python3 scripts/score-ocr.py --fresh
```

The four photo credits, including the CC BY 4.0 attribution to John Phelan for the Cedar Grove sign, are in [the image ledger](../photos.md#credits). The extra text records here are OCR output and can include recognition errors.
