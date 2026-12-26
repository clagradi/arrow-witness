# Real-photo development benchmark

Run `node scripts/benchmark.mjs --field` to verify every [Commons JPEG](photos.md#credits) checksum and validate all 12 target/image inputs locally. The four photographs and their attribution, license and SHA-256 are registered in `src/photos.js`. The manifest preserves this provenance. Two target labels are absent; one target has two visible directions. Multiple cases share photographs, so 12 readings are not 12 independent photographs.

The default benchmark remains the original synthetic corpus. Field artifacts default to `test-results/field-benchmark`; synthetic artifacts default to `test-results/benchmark`. Use distinct custom `--out` directories when retaining both. No scores are pooled across corpora. `--field --sheet` is rejected. `--only=ID,ID` selects IDs from the active corpus regardless of flag order.

A dry run performs no provider request and reports model metrics as null. It loads the full bytes of each 960-pixel-wide Commons image without cropping, resizing, rendering or re-encoding. A checksum mismatch or image validation failure stops the run before any provider request. A successful dry run establishes input integrity, not model accuracy.

Live measurement requires both `--live` and an explicit `--max-requests=1..24`. For example, `node scripts/benchmark.mjs --field --live --max-requests=12`. This is billable and requires a separately supplied process credential. No live request was made while implementing this mode. Limits, sequential pacing, no retries and fail-stop provider-error behavior match the synthetic runner. Requests contain only the target label and its JPEG. Expected answers, provenance, notes and maps stay local.

The runner reuses exact direction-set scoring, including complete sets for repeated labels. Absent targets require an empty set. Provider errors remain errors and are excluded from completed-reading denominators; they never become successful abstentions. Field reading metrics exclude route outcomes. The separately labelled `artificialRouteProbe` applies the existing toy graph only: it is not evidence of navigation, accessibility or route correctness at any photographed location.

This is a small, public development corpus with reference answers checked in two visual passes using AI. Use it to inspect individual errors. Twelve readings of these four photos cannot establish accuracy in the wild or safety.
