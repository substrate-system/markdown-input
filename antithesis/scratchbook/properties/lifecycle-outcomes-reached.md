# lifecycle-outcomes-reached

## What led here

Lifecycle Transitions lens. "Defined" and "rendered" are different states
and nothing in `src/index.ts` records which path an instance took.
Several catalog invariants are only meaningful if the run actually visits
the unusual paths; without anchors a passing run may have exercised only
"define, then append an empty element".

## Code paths and outcomes

| Outcome | Where | How the workload reaches it |
|---|---|---|
| First capture took element children | `src/index.ts:52-56` | markup with children, defined after parse |
| First capture took nothing | same | empty element, or definition before parse |
| Connect ran while the document was still loading | `:46` | early or mid-parse definition |
| `connectedCallback` began with `isConnected` false | `:46` | a preceding custom element, inserted in the same operation, removes the host from its `connectedCallback` |
| `example` handler found no `<p>` | `:95-96` | attribute present with no authored `<p>` before first render (defined before parse, or set on a never-connected empty element) |
| Connect aborted before render (defined, not rendered) | `:47` or `:102` | blocked or invalid debug storage, throwing `innerHTML` |

Reconnect outcomes are already anchored elsewhere and are not repeated:
"md-input reconnected with an empty capture"
(`reconnect-render-fixed-point`) and "md-input: re-render from a
previously captured snapshot" (`post-capture-changes-survive-rerender`).
The shadowing own property is anchored in
`property-write-survives-upgrade`.

## Status

Ran (headless shell 1255, `exp-pd-lifecycle/run.cjs`): with a throwing
`localStorage` getter, the element matched `:defined`, its authored
`<b>mine</b>` was untouched and unrendered, `pageerror` was raised, and a
move after restoring storage rendered it. `remove()` while storage was
blocked also raised. The other rows were not run by me; sut-analysis.md
reports the capture-timing ones as confirmed.

The `isConnected` false row was run later
(`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run.cjs`, section C, and `run2.cjs`):

- A wrapper or fragment holding `[x-k, md-input]` is appended, both already
  upgraded, and `x-k` removes the host from its `connectedCallback`:
  `md-input`'s `connectedCallback` then starts with `isConnected` false. It
  captures and renders while detached. `disconnectedCallback` follows, and
  no observer stays on the host.
- A child that removes the host during the host's own render does NOT reach
  this anchor: `isConnected` was true at the top of the callback.
- `innerHTML` insertion of the same pair does not reach it either:
  `md-input` was removed before upgrade and never connected.

The anchor stays. The workload needs its own "remover" custom element placed
before the host, using `createElement` plus `append`. It depends only on the
operation sequence, not on faults. The observer left on a detached element
by the child-removes-host case is a different state, checked after
`super.connectedCallback` (see one-observer-iff-connected).

The attribute-in-parsed-markup case with an authored `<p>` runs the handler
before first render without taking the `!p` return, so the anchor below is
named for what it observes.

## Suggested instrumentation (all MISSING, per existing-assertions.md)

SUT side, `assertReachable`, one unique message each:

- after capture, `#slotted.length > 0`:
  "md-input first connect captured authored children"
- after capture, `#slotted.length === 0`:
  "md-input first connect captured no children"
- top of `connectedCallback`, `document.readyState === 'loading'`:
  "md-input connected while the document was loading"
- top of `connectedCallback`, `!this.isConnected`:
  "md-input connectedCallback ran on a detached element"
- in `handleChange_example`, the `!p` return:
  "md-input example changed with no paragraph to write"

Workload side (the component cannot report a callback that threw without
a try block that alters its control flow):

- `assertReachable`, when after `whenDefined` a connected element matches
  `:defined` and has no template:
  "workload saw a defined md-input that did not render".

A first-connect test is needed for the two capture messages, since the
branch at `:52` is also taken on an empty reconnect.

## Antithesis angle

Delayed or dropped script responses and chunked HTML move the definition
point relative to parsing. The other rows need only operation sequences
and environment setup by the workload page.

## Open Questions

- Will the capture and render scaffold survive a rewrite? If not, the
  capture rows go and only "defined but not rendered" stays meaningful.
  `(needs human input)`

### Investigation Log

#### Will the capture and render scaffold survive a rewrite?

- Examined: README, ADR-001, ADR-003, ADR-009, `docs/GLOSSARY.md`,
  `WIP.md`, `package.json`, `src/index.ts`.
- Found: ADR-001 and ADR-003 record `render` with `innerHTML` and reading
  children first as template decisions. `microtags` and `markdown-area` are
  declared but not imported.
- Not found: any description of a rewrite or what it keeps.
- Conclusion: `(needs human input)`.

#### Can `connectedCallback` run detached here?

- Examined: three insertion arrangements plus the child-removes-host case,
  Chromium 1255 (`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run.cjs` section C, `run2.cjs`).
- Found: yes, for an appended wrapper or fragment where a preceding sibling
  removes the host. Not for child-removes-host or `innerHTML` insertion.
- Not found: a way to reach it without another custom element on the page.
- Conclusion: resolved. The anchor is kept, the table row corrected.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I6: the five SUT-side anchors require an instrumented build served next to the shipped one.
- Implementability I1: on the sandboxed page the module request is blocked by CORS, so the "defined but did not render" anchor was unreachable as planned.
