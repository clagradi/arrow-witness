# Offline graph engine

`src/graph.js` is a dependency-free browser ES module, also tested with Node 22.
It checks the supplied finite model. It does not interpret images, assess a
building, certify access, or establish that a real route is safe. Confirm the
physical paths, sign readings, stairs and distances in the field.

Run the focused checks from the app directory:

```sh
node --test tests/graph.test.js
```

## Model

```js
import { validate, audit, solve, apply } from './src/graph.js';

const plan = {
  goal: 'hall',
  nodes: [
    { id: 'west', label: 'West approach', edges: {
      left: { to: 'stairs', meters: 5, stairs: true },
      right: { to: 'hall', meters: 20, stairs: false },
    } },
    { id: 'stairs', label: 'Stair landing', edges: {
      straight: { to: 'hall', meters: 5, stairs: false },
    } },
    { id: 'hall', label: 'Hall', edges: {} },
  ],
  starts: [
    { id: 'visitor', node: 'west', label: 'West visitor', stepFree: false },
    { id: 'step-free', node: 'west', label: 'West step-free', stepFree: true },
  ],
};
const readings = { west: ['left'], stairs: ['straight'] };

validate(plan, readings); // { ok: true, errors: [] }
audit(plan, readings);    // visitor arrives; step-free has blocked-stairs
const result = solve(plan, readings);
result.changes;          // [{ node: 'west', arrow: 'right' }]
audit(plan, apply(readings, result.changes)).ok; // true
```

Each node is an **oriented approach to a sign**, not an unoriented room. Model a
different approach as a different node when left/right has a different meaning.
Arrow names are exactly `left`, `right`, `straight`, `back`. Edges list physically
available paths, independently of what the photographed sign appears to say.
Edges require a known target, nonnegative finite `meters` (at most `1e9`), and a
boolean `stairs`. There are 1–64 nodes and 1–64 starts; node/start ids are unique
within their respective lists, nonempty strings of at most 128 characters.
Labels are optional strings. `stepFree` is a required boolean.

Each reading is an array of distinct possible arrows. `[]` or an absent entry
means unreadable; the engine does not infer a choice from physical exits. A
reading may name a valid arrow without a physical edge: this produces
`missing-path`. An unknown node or an unknown arrow name is invalid input.
The goal is terminal, even if it has edges or unreadable readings. Reaching it
ends the walk.

## API

### `validate(plan, readings)`

Returns `{ ok, errors: [{ code, path, message }] }`, with JSON-compatible values.
Missing readings are valid inputs with unresolved outcomes. `audit` and `solve`
throw a `TypeError` with the same diagnostics on `error.issues` for invalid model
inputs. Invalid budgets throw `RangeError`; these are never impossibility proofs.

### `audit(plan, readings)`

Returns:

```js
{
  ok: false,
  routes: [{
    id: 'step-free', label: 'West step-free', node: 'west', stepFree: true,
    ok: false, reason: 'blocked-stairs',
    path: ['west', 'stairs'], arrows: ['left'], meters: 5,
    at: 'west', arrow: 'left',
  } /* one record per start, in plan order */],
  summary: { starts: 2, passed: 1, failed: 1, worstMeters: 10, totalMeters: 10 },
}
```

All plausible branches must reach the goal. The first failing branch in fixed
arrow order (`left`, `right`, `straight`, `back`) is returned as a witness.
Changing the order of the input reading array does not change the result.

| `reason` | Meaning | Witness |
| --- | --- | --- |
| `goal` | All plausible branches arrive. | `path` is the longest branch in meters; ties use fixed arrow order. |
| `loop` | A plausible walk repeats a node. | `path` includes the repeated node; `at` identifies it. |
| `unresolved` | A reached sign has no reading. | `path` stops at that sign; `at` identifies it. |
| `blocked-stairs` | A step-free walk can select a stair edge. | `path` includes the blocked edge's target; `at` and `arrow` identify its source. |
| `missing-path` | A plausible arrow has no modeled physical path. | `path` stops at its source; `arrows` includes the final unmatched arrow. |

`meters` is the sum of listed physical witness edges; for blocked stairs it
includes the blocked edge, not a claim that it can be traversed. For a loop it
is only the finite witness distance. Summary distances include **successful
starts only**: `worstMeters` is their maximum; `totalMeters` is the sum of each
successful start's longest branch. Empty successful sets have distance totals 0.
Use the summary as an optimization metric only when `ok === true`.

### `apply(readings, changes)`

Returns a new readings object with cloned arrow arrays. Each change is
`{ node, arrow }`, setting that node to a single arrow. Node changes must be
distinct; malformed changes/readings throw `TypeError`. This helper has no plan,
so callers must use `validate`/`audit` to check node and physical compatibility.
It never mutates its inputs.

### `solve(plan, readings, { budget = 25000 } = {})`

One field change replaces one sign with one physically available arrow, at unit
cost. The solver searches all relevant assignments by increasing change count.
It chooses the fewest changed signs, then the smallest sum of longest start
distances, then the smallest maximum start distance. Exact ties use stable node
id order (JavaScript string sort) and fixed arrow order. Changes apply jointly
to all starts, including visitor and step-free starts.

Every result contains `{ status, reason, changes, after, explored, optimal,
complete }`. `after` is an audit of the supplied readings plus returned changes.

| `status` | Meaning |
| --- | --- |
| `solved` | Exact minimum and distance tie-break search completed. `optimal` and `complete` are true; `minimumChanges` is present. `reason` is `already-valid` or `minimum-changes`. |
| `impossible` | All permitted sign assignments were exhausted, with none passing. `complete` is true, `optimal` is false, `changes` is empty, and `reason` is `no-feasible-assignment`. This applies only to the supplied model and replacement rules. |
| `limit` | Search stopped without completing the proof. `optimal` and `complete` are false, and `minimumChanges` is absent. `reason` is `budget-exhausted` or `graph-limit`. A feasible incumbent may appear in `changes`/`after`; do not present it as an optimum. |

`budget` counts complete candidate audits, including the original readings. It
must be an integer from 1 to 100,000. Search stops before exceeding it. There is
also a limit of 12 editable nodes reachable from the starts under any physical
edge, ignoring stairs for this reachability bound. The goal and unreachable
nodes are excluded, as are nodes without an alternative replacement. An already
passing input returns immediately even for larger graphs.

Auditing uses depth-first traversal with active-path loop detection and cached
successful suffixes. The traversal has at most `O(S(V + E))` visits; materializing
witness paths adds up to `O(SV²)` copying. Search is exponential: if editable
node `i` has `Aᵢ` replacement arrows, at most `∏(1 + Aᵢ)` assignments exist, each
requiring an audit. Candidate and graph limits bound synchronous work; this
engine is intended for small demonstrations, typically 3–10 sign nodes.

## Reproducible verification

The focused test file covers ambiguous branches, actual loop witnesses,
unreadable signs, missing physical paths, visitor/step-free differences,
impossible models, zero distances, input validation, mutation isolation, and
both search limits. Its independent oracle expands bounded walks rather than
using the engine traversal. It then enumerates a Cartesian product of all
keep/replace assignments and compares minimum cost and both distance metrics:

- 2,592 combinations: all 81 directed two-sign/two-arrow topologies, 16 reading
  combinations, and two stair patterns, with three simultaneous starts.
- 125 three-sign reading combinations, including unavailable observed arrows.

These are finite model checks, not evidence that a photographed venue matches
the input graph.
