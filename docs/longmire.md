# Would you change the sign?

[Try the photograph first](https://clagradi.github.io/arrow-witness/#second-look). Select every arrow you see for Longmire and lock your reading before reading on.

## Two boards in one photograph

The [National Park Service photograph](https://npgallery.nps.gov/AssetDetail/cb80ba2c-e675-4fde-aef5-2c8989aab960) shows two boards on one post at Mount Rainier. The last line of the Wonderland board reads Longmire, 2.0, with a right arrow. The last line of the Rampart Ridge board reads Longmire, 3.0, with a left arrow. The NPS lists the photograph as public domain. The [photograph inventory](photos.md#credits) identifies the image used in the exercise.

There is a reason for both signs. The [NPS trailhead description](https://www.nps.gov/places/wonderland-trail-longmire-trailhead.htm) describes a junction where the Ridge route connects back through the Trail of the Shadows. The [winter map, page one](https://www.nps.gov/mora/planyourvisit/upload/Longmire-Winter-Trails-1-30-26_508-2.pdf#page=1) also shows both branches. A reader who expects exactly one direction for a given name would drop part of the evidence.

**A question to leave open.** The map labels the Wonderland branch 1.5. The photograph shows 2.0 without a visible unit. The guide describes a 0.1-mile spur followed by about 1.9 miles to the junction. The three sources do not establish that the distances share both endpoints. A site reviewer would need to check where each measurement starts and ends.

The two panels face different ways. A left or right symbol in the photograph does not establish a turn from an audited approach. The application never converts the photograph into a geographic route or proposes changing a trail sign.

## One change to a fictional hall

Keep both arrows at the entrance A. Left reaches the exit in 24 m. Right reaches B in 8 m. The sign at B always says ahead. Now change only the passage beyond B. The two starts share the entrance. One requires a step-free route. A check passes only if every available interpretation leads that person to the exit.

| Passage after B | Standard | Step-free | Minimum sign changes |
| --- | --- | --- | --- |
| 8 m back to A | Loop | Loop | 1 |
| 16 m to the exit, level | Arrives | Arrives | 0 |
| 16 m to the exit, stairs | Arrives | Stairs | 1 |

A single decision at A can prevent a loop or keep both visitors off the stairs. Both arrows already work with a level exit. The preview runs [the same auditor and search](graph.md) in each hall. The displayed change count refers to the plan with both recorded arrows.

## Compare mistakes by person

1. Try left alone. All six checks appear to pass. That hides two looping walks and one step-free failure.
2. Try right alone. All six pass/fail results match the reference, even though a board is missing. A good score cannot confirm that a reader read the complete sign.
3. Try no clear arrow. The entrance becomes unresolved. Three checks that passed with the full reading no longer pass.

The six results are paired comparisons on one image in three related layouts. They are not independent samples of model accuracy. The photo reference was checked against the NPS description and the visible boards. No assumptions about real trail accessibility enter the comparison.

An optional [Nebius reading](nebius.md) uses exactly one request after you choose to send the photograph. Changing the preview reuses those arrows locally. A request failure leaves the draft absent. A returned empty set records an abstention. Each remains distinct from a correct reading.

Only the original loop and the operator's selected reading enter the saved exercise. Neither alternative layout goes into the file. A file imported from another browser gets a blind review without the built-in answer key, even if it includes exactly the same photo.

Run `node --test tests/hall-comparison.test.js` for the counterexamples. Run `npm run test:browser` for both browser engines, the offline handoff and simulated provider outcomes.
