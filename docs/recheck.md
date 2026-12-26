# Recheck an observation before replacing a sign

`rechecks(plan, readings)` ranks individual sign approaches where a new field observation could change a route outcome in the supplied graph. It uses the same deterministic `audit()` function as the route view. It never calls the replacement solver, assigns a likelihood, contacts a model, changes a sign, or mutates the supplied data.

```js
import { rechecks } from './src/recheck.js';

const nextObservations = rechecks(survey.plan, survey.readings);
```

The result is an array with this shape:

```js
{
  node: 'D',
  kind: 'ambiguous',
  swing: 4,
  gain: 4,
  alternatives: [
    { arrow: 'left', passed: 4, affected: ['West-walk', 'West-step-free', 'South-walk', 'South-step-free'] },
    { arrow: 'right', passed: 0, affected: [] }
  ]
}
```

This is the result for the third Pier example, “Two arrows, one sign”. Its current observation at D contains left and right. Reading D as only left would make all four supplied starts arrive under the remaining observations. Reading it as only right would make none arrive. That contrast makes D useful to inspect. It does not show which arrow is physically present or authorize removing a real direction from the observation.

## Independent hypotheses

A reading containing more than one direction is labelled `ambiguous`. Each of its recorded directions is tried separately. A missing or empty reading is labelled `unreadable`, and all four directions are tried, including directions for which the plan contains no physical path. Directions are returned in the stable order `left`, `right`, `straight`, `back`.

Each hypothesis changes exactly one sign's temporary reading to a single direction. Every other observation remains as supplied, including empty readings and all remaining ambiguity. The graph and starting walks also remain unchanged. The destination itself and already-single-direction observations are skipped.

An unreadable sign may remain unreadable on a second visit, have no arrow at all, or show a direction that the map omitted. These are still possible field outcomes. The four directional alternatives are counterfactual questions, not an exhaustive probabilistic prediction. The current baseline remains unresolved where it lacks readable evidence.

## Ranking and result fields

- `node` is the approach ID to inspect.
- `kind` distinguishes multiple recorded directions from an empty or absent reading.
- `swing` counts starting-walk IDs whose arrival status differs between the directional hypotheses. It concerns arriving versus failing, rather than a different failure reason or distance.
- `gain` is the largest possible increase in arrived starts compared with the current original survey.
- Each alternative contains its `arrow`, the total `passed` count, and `affected`, the starting-walk IDs that failed in the original survey and would arrive under this single hypothesis. Affected IDs retain the original start order. Already-successful starts never appear there.

Results sort by descending `swing`, then descending `gain`, then ascending raw approach ID. No locale-dependent sorting is used. A sign is filtered out when neither the arrival outcomes vary nor any hypothesis improves the current arrival count. Thus an unreachable uncertain sign is omitted. An unreadable sign whose four directional possibilities all arrive can still be useful, with zero swing and positive gain, because the current unreadable observation cannot establish arrival.

The second Pier example has a known single upward arrow leading to stairs. It produces no recheck suggestion merely because the step-free walk fails. The fourth example also uses known single arrows and has no step-free exit. Re-observation scoring is deliberately limited to uncertainty already represented in the readings.

Two unreadable signs in series can produce no individually useful suggestion even when clarifying both would resolve the walk. The function does not combine hypothetical observations or perform a longer observation search. This prevents a one-sign suggestion from claiming gains that require a second sign to become readable too.

## Interpretation in the field

A list of multiple arrows can mean visual uncertainty about one arrow, or it can accurately represent several directions physically printed for the same destination. The algorithm cannot distinguish them. Narrow a reading only after the new photograph or on-site observation supports that change. If both arrows are genuinely present, keep both and investigate the route or sign itself. A more convenient route result is never evidence that an inconvenient visible arrow should be ignored.

All counts describe the supplied oriented approaches, distances and stair markings only. They are not a measured visitor outcome, an accessibility certification, or proof that a field observation will be correct. Inspect the sign and relevant paths before changing the recorded evidence or any physical sign.

## Compare saved readings

Two readers can disagree about a direction yet agree that the route fails. The converse is more costly. An arrow missed on one board can make every start appear to pass. On a field visit, check the sign again before accepting the more convenient result.

Use **Two arrows, one sign** at Pier 09. Have a second reader choose Left at D and compare. Then add Right and record. The four saved walks can all loop. All four would arrive if the observer had dropped Right. In [Studio card 1](https://clagradi.github.io/arrow-witness/#studio-1) choose Back and record it. The printed arrow set differs from the earlier estimate, but both sets yield zero successful walks. **Compare each walk** records this distinction even when no arrival changes.

The comparison appears after saving a blind observation or a model review when the arrow sets differ. It replays every start with all other signs held fixed at the time of the decision. **Saved** identifies the decision. Other readings are alternatives for comparison. Equal sets share one row, irrespective of arrow order. An empty recorded set means unresolved. An untouched input before an upload is not a reading.

The field log keeps each decision. In **Export report**, see `events[].impact` for the different sets, their sources, the complete list of starts whose success changes, and a trace for each start. For a failure, the trace is one witness. For a success, it is the longest successful walk. Changing another sign later leaves these historical comparisons untouched. The report excludes photo data, transcripts and model prose.

In the test suite the model sometimes suggests an arrow that would let more people arrive. The recorded choice stays with the reviewer. To repeat these interaction checks with test doubles and no provider account, run `npm run test:browser`.

## Verification

```sh
node --test tests/recheck.test.js
```

The dedicated checks cover missing directions and paths, ambiguity, step-free differences, already-successful starts, unreachable signs, the Pier examples, isolated hypotheses, a chain requiring two observations, immutable inputs, stable ordering, special approach IDs, validation failures, and all 256 pairs of direction subsets on a two-sign graph.
