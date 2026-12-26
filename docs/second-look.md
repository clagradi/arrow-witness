# Second look at a recorded single arrow

`secondLook` asks where another independent reading could be useful when walks already pass. It runs locally on the supplied plan and readings. It does not read a photo or change a saved reading.

```js
import { secondLook } from './src/second-look.js';

const result = secondLook(plan, readings, { budget: 2 });
```

The budget is 1, 2, or 3 signs; the default is 2. At most 12 single-arrow signs with another mapped exit are supported. Invalid input uses the existing `audit()` validation. Invalid budgets or too many eligible signs throw `RangeError`.

For each eligible sign, the module independently substitutes every **other physically mapped exit**. All other readings remain exactly as recorded, including ambiguity. Missing, empty and multiple-arrow readings are skipped, as are the destination and signs without an alternative mapped exit. A currently unused sign can appear with no affected walks.

Only walks that pass the original `audit()` count. Each alternative lists the IDs of those walks that would fail, their existing audit reason, and one compact witness from `audit()`. A witness contains node IDs in `path`, directions in `arrows`, `meters`, and failure location `at` (plus `arrow` where supplied). A failed witness is not a distance estimate for a completed walk. Labels remain available from the caller's plan.

Example response for one recorded left arrow with a mapped right exit that loops:

```json
{
  "passedWalkIds": ["west"],
  "signs": [{
    "node": "desk",
    "recorded": "left",
    "affectedWalkIds": ["west"],
    "alternatives": [{
      "arrow": "right",
      "failures": [{
        "id": "west",
        "reason": "loop",
        "witness": {
          "path": ["desk", "desk"],
          "arrows": ["right"],
          "meters": 1,
          "at": "desk"
        }
      }]
    }]
  }],
  "selection": {
    "budget": 2,
    "nodes": ["desk"],
    "coveredWalkIds": ["west"],
    "coveredCount": 1
  }
}
```

`selection` checks every subset of up to the budget. It maximizes the number of **different** currently passing walks represented by at least one failure under at least one independent alternate for a selected sign. It then prefers fewer signs and, for an exact tie, the lexicographically first sorted list of raw sign IDs. IDs and walk lists use raw JavaScript string ordering; alternatives use left, right, straight, back. Empty coverage selects no signs. Plan and readings are never mutated.

## A volunteer's trade-off

Suppose sign A covers walks 1, 2, 3, 4; B covers 1, 2, 5; C covers 3, 4, 6. With time to reread one sign, select A: four walks. With time for two, select B and C: six different walks. Picking the largest sign first would reach only five with a second sign. With time for three, B and C still suffice; A adds no new walk to this coverage.

These are separate “what if this one direction were different?” checks. Their union helps allocate rereading time; it does not say the alternate directions are likely, identify a mistaken sign, or say all the listed failures would happen together. Go to the selected signs and record the direction independently before changing any reading. Results depend on the supplied exits, stair markings, starts and readings; omitted exits are not invented.
