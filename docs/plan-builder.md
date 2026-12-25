# Venue plan editor

The editor lives entirely in the existing plan dialog. It edits an isolated copy of the current survey. It accepts a canonical imported plan or one of the sample plans, and it can create a new two-location plan with one standard and one step-free starting walk. The blank plan has no observed arrows.

## Integration

Load `designer.css` after the main stylesheet, and allow that static file through the local server and static build. Mount a host element inside `#panel` after opening the application's existing modal.

```js
import { mountDesigner } from './src/designer.js';

const dispose = mountDesigner(host, survey, updated => {
  // updated has passed graph validation and field.unpack().
  // Close the dialog, start a new field survey and discard old photos here.
  boot(updated, null);
}, () => {
  // Return to the plan panel without changing the open survey.
  planPanel();
});
```

The returned `dispose()` removes the editor's contents and prevents further callbacks from its retained form. Call it when the parent replaces or closes the panel. The module does not open or close dialogs, set the parent dialog's title, change global application state, access storage, make network requests, or read photograph data.

`onSave(updated)` receives a fresh canonical survey only after `validate()` and `unpack()` succeed. The UI button is **Open plan**. The parent should reset its photographs, selected location, and observation history when opening that survey. The editor displays this consequence before saving. `onCancel()` leaves the initial survey unchanged.

## Supported edits

- Venue name and destination wording.
- One to twelve named sign approaches, one oriented view per approach.
- Up to four outgoing paths per approach, with an explicit destination location, distance in metres, and stair marking.
- One to twelve named starting walks, each with a starting approach and a standard or step-free requirement.
- A new blank plan, restoration of the current plan, and undo for the last approach/walk removal or plan reset.

Paths are directed and are not silently mirrored. Opposite views at a junction should be distinct approaches. Zero metres is supported because the existing graph format permits it. Missing, negative, nonfinite or excessively large distances fail validation. A path can deliberately point back to the same approach, allowing the existing checker to identify the resulting loop.

Generated approach IDs use available letters A through L, then short P-prefixed IDs when an imported plan already uses a letter for its destination. Existing IDs are preserved. The destination itself cannot be removed or selected as a starting walk. Removing an approach removes incoming paths and starting walks attached to it, and offers undo. A draft can temporarily have no starting walk after this removal, but cannot be opened until one is added.

Readings are taken only from the canonical initial survey. They are retained when the target and complete plan identity are unchanged. Plan identity includes approach IDs and labels, physical paths and distances, stair markings, and starting walks. Node or start ordering does not matter. Renaming only the venue preserves the readings. Any structural change or destination change clears all readings conservatively. Draft data cannot inject its own readings, photos or unrelated metadata into the saved result.

## Accessibility and integration selectors

All controls have associated visible labels. Approach sections use native `details`/`summary`; path groups and starting walks use fieldsets and legends. Keyboard focus is retained across structural rerenders. Invalid fields in collapsed approaches are revealed before native validity reporting. Status and validation messages use a live region that can receive focus. Button targets are at least 44 pixels, and layout remains within the parent dialog's available width.

Styles and selectors use the `aw-` prefix. Relevant selectors for integration tests are `.aw-designer`, `.aw-toolbar`, `.aw-approach`, `.aw-paths`, `.aw-exit`, `.aw-start`, `.aw-status`, and `.aw-actions`. Generated IDs are unique per mount. Tests should prefer accessible roles and names, including **New blank plan**, **Restore current plan**, **Add sign approach**, **Add starting walk**, **Cancel**, and **Open plan**.

```sh
node --test tests/designer.test.js
```

The dedicated Node checks cover canonical blank state, draft isolation, metadata removal, reading retention/invalidation, plan reordering, numeric boundaries, ID generation, approach/start limits, deletion cleanup, and unsavable incomplete drafts. Browser layout and accessibility checks are performed by the integrating application owner after the stylesheet and module are served.
