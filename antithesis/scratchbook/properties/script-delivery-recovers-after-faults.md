# script-delivery-recovers-after-faults

## What led here

The component stylesheet hides `md-input` while `:not(:defined)`
(`src/index.css`), and definition happens only as an import side effect
(`src/index.ts:111`). Nothing in the package retries. So after a delivery
fault, the question is which recovery actions actually bring the authored
content back.

## What was run

Script: `exp-pd-failure-recovery/run.mjs` in the session scratchpad. A
local server failed `/b.js` (the bundled component) once, then served it
correctly. Headless Chromium (headless shell revision 1255).

| First fetch | re-add script tag, same URL | `import()` same URL | `import()` new URL |
|---|---|---|---|
| connection destroyed | load | ok | ok |
| HTTP 503 | load | ok | ok |
| 200 with truncated body | `load` event fires | rejects with the cached SyntaxError | ok |

The truncated case is the hazard: the same URL never re-evaluates in that
document, and the script element still reports `load`, so a loader that
trusts `onload` believes the retry worked. In the truncated run the
element was defined only after the new-URL import.

The `example/` page reload recovered after a dropped script
(`fouce.mjs`, see `example-page-always-revealed`).

## Current status

Satisfied for reload and for retry after a transport error (ran it, this
Chromium only). Same-URL retry after a truncated 200 response does not
recover (ran it); that is browser module-map behavior, not code in this
repo, so the property is stated over full page reload.

A truncated response that the HTTP layer detects (short Content-Length) was
not run; it should behave like a transport error (assumption).

## Suggested instrumentation (all MISSING, per existing-assertions.md)

- Workload, inside `ANTITHESIS_STOP_FAULTS` or an `eventually_` command:
  reload, then `assertAlways(defined && rendered && visible, "md-input is
  rendered after reload once delivery faults stop")`. "Rendered" means the
  template `ul` exists, not only `:defined`.
- Anchor: `assertSometimes(firstLoadLeftElementUndefined, "md-input stayed
  undefined because its script did not arrive intact")`.
- Optional: `assertSometimes(truncatedBodyReceived, "component script
  arrived truncated")`. Network faults delay or drop packets; a clean
  truncated 200 probably needs a custom fault or a faulty-server mode.

## Why not a property on the stylesheet itself

Hidden-while-undefined is the stated design (ADR-006, "Component level").
It makes a lost script hide authored content for good on that page load.
That is a design consequence, not an invariant the code claims to satisfy.
ADR-006 states it: the component stays hidden until defined, using
`display: none` for "something that may never appear", and names
never-running JS as the failure mode of `:defined`. Its page-level layer
reveals the page, not the undefined element. So no property requires
authored content to show when definition never happens.

## Open Questions

- Is in-page retry (no reload) something consumers are expected to do? If
  so, the truncated case needs a cache-busted URL and belongs in docs or
  in the property. `(needs human input)`
- Do Firefox and WebKit allow same-URL retry after a transport error? The
  property is stated over reload, so it does not depend on this.
  `(partial: Chromium allows it; Firefox and WebKit not run)`

### Investigation Log

#### Should authored content stay visible if definition never happens?

- Examined: ADR-006 in full, `src/index.css`, README CSS section.
- Found: ADR-006 decides that each component hides itself until defined, acknowledges "if JS never runs, the element stays hidden forever", and accepts `display: none` for "something that may never appear". The stylesheet implements it and the README says it is hidden until defined.
- Not found: Any time bound or fallback at element scope.
- Conclusion: Resolved: no, by stated design. No second property.

#### Is in-page retry something consumers are expected to do?

- Examined: README install and use sections, `docs/adr/`, `src/`.
- Found: Only static import and `<script type="module">` forms. No loader, retry or load event is described.
- Not found: Any statement about retrying.
- Conclusion: Needs human input.

#### Do Firefox and WebKit allow same-URL retry after a transport error?

- Examined: The earlier Chromium run; the investigation rule limiting browsers to the cached Chromium.
- Found: Chromium retried successfully.
- Not found: Firefox and WebKit results. Not answerable from code or docs.
- Conclusion: Partly answered; unchanged property.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Fit 3 and 11, implementability I2: the failure anchors need server error, reset and truncation modes. The fit lens notes that this mostly exercises Chromium reload behavior.
