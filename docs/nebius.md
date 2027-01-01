# Direct Nebius photo reading

The optional photo reader uses **Nebius Token Factory directly**, with the fixed
model `nvidia/Nemotron-3.5-Super-VL` and endpoint
`https://api.tokenfactory.nebius.com/v1/chat/completions`. There is no model router,
fallback provider, mock production mode, automatic retry, or client-side key.

Official sources checked on 2026-12-25:

- [Nebius quickstart](https://docs.tokenfactory.nebius.com/quickstart): direct endpoint and `NEBIUS_API_KEY` authentication.
- [Nemotron 3.5 Super VL model catalog](https://nebius.com/models/nvidia/Nemotron-3.5-Super-VL): image input and structured output availability.
- [Vision request examples](https://docs.tokenfactory.nebius.com/api-reference/examples/vision-capabilities): image URL content parts and inline base64 input.
- [Structured output](https://docs.tokenfactory.nebius.com/ai-models-inference/json): JSON schema request shape.
- [Chat completion reference](https://docs.tokenfactory.nebius.com/api-reference/inference/create-chat-completion): request, completion, reasoning and token-limit fields.

On 1 January 2027 the production adapter completed [six direct readings of
three public photos](acadia.md#six-readings-of-ocean-path) using promotional
credits. A first compatibility check caught something the simulated tests
missed. A schema containing `uniqueItems` returned HTTP 400. The request now
omits that keyword and the local validator still rejects duplicate directions.
The recorded exercise shows the accepted drafts and token counts. A blank
direction requires review. It can reflect a model abstention or a failed
target or readability check.

On the public site [inspect the six recordings](https://clagradi.github.io/arrow-witness/readings.html)
without an account. When running locally with a server key, **Read full photo**
and **Read detail** each send one of the verified inputs with the original
target. A fresh reply appears separately and never overwrites the recording.

## Run locally

Use Node 22 or later. Set `NEBIUS_API_KEY` in the server process environment,
then run:

```sh
node server.js
```

Open `http://127.0.0.1:4451`. `PORT` may select another port, but the CLI always
binds to `127.0.0.1`. Do not put a credential in a browser field, URL, source file,
exported report, or command intended for a shared log. The server does not read
`.env` files automatically. Offline assets work without a key.

## Review a photo in the survey

Select **Inspect reading** and check the visible arrows. If you ask for a
second reading, the selection stays in place. The server sees the image and
target only. The draft can agree, disagree or return no direction. To prevent
a silent overwrite, a disagreement disables recording until you choose
**Keep selection**, **Use draft**, or edit the arrows. The separate **Record**
button commits the decision. Closing the dialog discards the attempt.

The [walk comparison](recheck.md#compare-saved-readings) records how a
different decision would have changed the outcome. It is local and makes no
further requests. Its saved report excludes photos and model-generated prose.
For the separate real-photo exercise, answers stay locked and the reader
always appears alongside the human answer and reference.

## Can two wrong readings fail in different ways?

Open [the Longmire exercise locally](http://127.0.0.1:4451/#second-look) after setting up the server. Lock a reading first. No upload happens until you choose **Ask Nebius to read this photo**. Only this photograph and its target are sent. The model receives neither your answer nor the other reader's answer, the photo key, or any of the paths. Check the image for private details before sending. A configured server can consume provider credit.

The exercise checks the recorded arrows against the two physical boards separately from the hall simulation. Compare these possibilities.

| Reading | Simulated arrivals | What it missed |
| --- | --- | --- |
| Left | 2 of 2 | The upper board points right and can send both walks back to the entrance. |
| Right | 0 of 2 | The loop is real in the exercise, but the lower board also offers a way out. |
| Left and right | 0 of 2 | Both boards are represented. Every direction must arrive to pass. |
| No clear arrow | 0 of 2 | The walk is unresolved. A missing reading does not establish a loop. |

This table lists counterfactuals for one fictional hall. It reports no provider measurements. The app displays the photo key only for its own training case. Uploaded packages are always unverified, even if they reuse the same venue name and image.

While a request is pending, the two record buttons are disabled. Close the dialog to discard this attempt. A failed request leaves both original choices available, without adding an abstention. Success records nothing until you choose between the earlier and locked human readings. The report stores the draft directions, the locked reading and the human decision, excluding the transcript and visual evidence text. A later import labels the model result as an unverified claim. Only a separate photo package includes the image.

## Local API

`GET /api/status` returns:

```json
{"ready":false,"model":"nvidia/Nemotron-3.5-Super-VL","provider":"Nebius Token Factory"}
```

`ready` means a nonempty, syntactically usable server key is configured. This
endpoint does not contact Nebius or verify credits, entitlement or inference.

`POST /api/read` accepts `application/json`, without content encoding:

```json
{"image":"data:image/png;base64,...","target":"Hall"}
```

Exactly those two fields are allowed. The image must be one PNG, JPEG or still
WebP, with canonical base64, at most **1 MiB**, **2048 pixels per side**, and
**4 million pixels**. The server checks signatures/container headers and sizes;
it is not a full local pixel decoder. Animated PNG/WebP containers are rejected.
Crop a single sign and resize large photographs before upload. The destination
label must be 1–80 characters, contain a letter or number, and contain no control
characters. A venue graph, map, route, previous photo or conversation is never
accepted or forwarded. Bytes are kept in request memory, not written to disk.

Successful response:

```json
{"arrows":["left"],"evidence":"A left arrow appears on the Hall row.","text":"HALL","model":"nvidia/Nemotron-3.5-Super-VL","provider":"Nebius Token Factory"}
```

The directions are `left`, `right`, `straight`, `back`; `[]` means no clear
reading. A clearly visible set can contain multiple arrows. Internal structured
output also requires boolean readability and target-association fields. If
either fails, or the transcribed text lacks the normalized target phrase, the
adapter returns `[]`. It rejects invalid JSON, schema deviations, incomplete
completions, refusals, tool calls, or an unexpected returned model. Evidence is
at most 240 characters and visible text at most 300. Render both using
`textContent`, never as HTML or executable instructions.

Photos and destination labels are explicitly treated as untrusted data in a
fixed system instruction. Prompt instructions and output checks reduce obvious
failure modes; they do not prove that a model read the photograph correctly.
Every result is a draft observation for human review, never a building safety
or accessibility certification. In particular, do not infer stairs or step-free
access from the arrow reading alone.

Errors use a non-200 status and `{ "error": { "code": "...", "message": "..." } }`:

| Status | Typical codes |
| --- | --- |
| 400 | `invalid-input`, `invalid-target`, `invalid-image`, `json` |
| 403 | `local-only`, `origin` |
| 413 / 415 | `image-too-large`, `image-dimensions`, `request-too-large` / `content-type` |
| 429 | `busy`, `local-budget`, `provider-rate-limit` |
| 503 | `not-configured`, `provider-budget` |
| 502 / 504 | `provider-auth`, `model-unavailable`, `provider-error`, `provider-input`, `provider-length`, `provider-response` / `provider-timeout` |

If a first request fails, diagnose it before spending more credits. A 400 or 422 from Nebius yields `provider-input`. A `length` finish yields `provider-length`, even if the partial text would parse. Neither is an abstention. The endpoint does not retry, switch models or raise the limit. The strict provider schema is a first check. Locally, the evidence must also contain a visible character and fit on one line. An empty tool list is harmless, while an attempted action is refused.

The server allows one in-flight reading, six provider attempts per minute and
32 per process session. Failed provider attempts count too. Each call requests
one non-streamed completion, at most 512 output tokens, no stored completion and
`reasoning_effort: "none"`, with a 20-second timeout. There are no automatic
retries, including after a timeout; a timed-out request may still be billable.
These are application limits, not a dollar guarantee or a substitute for an
account budget. Restarting resets the local counters.

## Local serving boundary

Requests must use the exact loopback Host/port. POST also requires a matching
local HTTP `Origin`; cross-site fetch metadata is rejected. There are no CORS
allowances. Normal app requests should use relative paths. For an explicit local
CLI request, supply the same Origin header as the app.

Only `/`, `/index.html`, `/app.js`, `/styles.css`, `/designer.css`, `/photos.html`, `/photos.css`,
`/pin.html`, `/pin.css`, `/readings.html`, `/readings.css`, `/src/*.js` excluding
`nebius.js` (case-insensitive), and supported static files under `/public/` are
served. Traversal, encoded paths, hidden path segments, symlinks, directory
listings and private repository directories are excluded. API responses use
`no-store`; a restrictive content security policy limits browser connections to
this origin. The application does not log photos, labels, provider response
bodies or credentials. A local startup message contains only the loopback URL.

## Reproduce the checks

```sh
node --test tests/nebius.test.js tests/acadia-trial.test.js tests/acadia-evidence.test.js
npm run test:readings
```

All inference transports in these tests are fake. HTTP tests connect only to an
ephemeral loopback port and temporary fixture directory, exercising origin and
Host checks, asset confinement, input validation, missing credentials, actual
response mapping, concurrency and quotas. Tests also cover token settings,
model identity, conservative unreadability handling, schema failures, upstream
errors and timeout cancellation. They do not measure model accuracy.
