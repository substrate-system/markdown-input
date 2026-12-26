# reconnect-render-fixed-point

Connecting the same instance again, with no host mutation in between,
leaves the rendered DOM as it was after the first connect.

Fixed point: let `S(n)` be `el.outerHTML` after the n-th connect of one
instance. With no attribute or child change by the host between
connects, `S(n) == S(1)` for all `n >= 1`.

## What led here

`connectedCallback` (`src/index.ts:46-59`) captures `this.children`
whenever `#slotted.length` is 0 and then calls `render` through the base
class (`dist/index.js:82-84` of `@substrate-system/web-component`).
`render` (`src/index.ts:101-108`) always emits a wrapper `<div>`, so
after the first render the element has one element child even if the
host authored none. The guard at `src/index.ts:52` cannot tell "not yet
captured" from "captured nothing", so the second connect captures the
component's own output.

## Observed (ran, headless Chromium shell 1255, built index.min.js)

Each case: one instance, connected once, then removed and re-appended 4
times. `p` is the count of `<p>` elements, `len` is `outerHTML.length`.

| Authored markup | connect 1 | connects 2 to 5 |
|---|---|---|
| empty | p=1 li=0 depth=2 len=120 | p=2 li=1 depth=5 len=228 |
| text `# hi` | p=1 li=0 depth=2 len=120 | p=2 li=1 depth=5 len=228 |
| `example="X"`, no children | p=1 li=0 depth=2 len=126 | p=2 li=1 depth=5 len=228 |
| `<em>a</em>` | p=1 li=1 depth=4 len=139 | unchanged |
| `example="X"` + `<em>a</em>` | p=1 li=1 depth=4 len=145 | unchanged |

Violated for any instance whose first capture was empty: it nests once
and is stable from the second connect on. Satisfied (serialization
only) for instances with authored element children. Satisfied
serialization does not mean node identity: the subtree is destroyed and
rebuilt on each connect (reading, `src/index.ts:102`).

Note `example="X"` with no children: the re-rendered inner `<p>` keeps
the old value, so a later attribute change updates only the outer `<p>`
(by reading, `qs` returns the first match).

## Failure scenario

A host reorders a list, moves the input into a dialog, or a framework
re-parents it. An empty input now shows a second placeholder inside a
list item. This is the default state of `example/index.ts`, which
appends an empty `<md-input></md-input>`.

## Instrumentation (all MISSING, per existing-assertions.md)

- Workload: after each move operation on a tracked instance,
  `assertAlways(el.outerHTML === firstSnapshot, "md-input reconnect of
  the same instance leaves its DOM unchanged", details)`. Reset the
  snapshot after any host mutation of attributes or children.
- SUT side, at `src/index.ts:52`, for search guidance:
  `assertReachable("md-input reconnected with an empty capture")` when
  the element already rendered once and `#slotted` is empty. This needs
  a "has rendered" flag that does not exist today.

Needs only random DOM operation sequences, no fault timing. Not run:
`Element.moveBefore`, and Firefox or WebKit.

Reproduce: `/private/tmp/claude-501/s/193664394812/scratchpad/exp-pd-idempotency/exp.js`
(run with `run.cjs`, `EXE` set to the headless shell). That directory is
temporary.

## Open Questions

- Is moving an element a supported host operation? The analysis assumes
  so (sut-analysis.md, Assumptions). If not, the property drops to Low.
  `(needs human input)`
- Should a reconnect re-render at all? If a rewrite renders
  once per instance, the invariant can be strengthened to node identity
  of the children, which today's code would violate for every case in
  the table. `(needs human input)`

### Investigation Log

#### Is moving an element a supported host operation?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows; the README of `@substrate-system/web-component`.
- Found: no statement about moving, reordering or reconnecting.
  `src/index.ts:72-76` has a `disconnectedCallback` that tears down the
  observer and each connect creates a new one, which shows the lifecycle
  was written with disconnect in view but says nothing about reconnect.
- Not found: any doc saying moves are supported or unsupported.
- Conclusion: `(needs human input)`.

#### Should a reconnect re-render at all?

- Examined: ADR-001, ADR-003, `src/index.ts`, the base
  `connectedCallback`.
- Found: the re-render comes from the base class, which calls `render`
  on every connect; ADR-001 describes that call and ADR-003 says
  light-DOM children are destroyed on re-render unless read first.
  `src/index.ts:81-83` avoids re-rendering on attribute changes so nodes
  are not thrown away. Nothing addresses reconnect.
- Not found: a decision to re-render, or not to, on reconnect.
- Conclusion: `(needs human input)`.

## Additional evidence (evaluation gap: document adoption)

Same run as in `post-capture-changes-survive-rerender.md` (`taskb.cjs`,
section B1, Chromium 1255 and WebKit 2388). An empty `<md-input>` adopted
into a `DOMParser`, `createHTMLDocument` or iframe document nested its own
template once when it was appended there, and stayed stable through three
further crossings. An element with authored element children serialized the
same after each crossing. Adoption counts as one more reconnect: VIOLATED
for an empty first capture, satisfied otherwise. `adoptNode` without an
insertion does not render.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I7.6 and coverage 2: check gated on "no host mutation since the last connect", so the empty self-capture cause reports here and stale-snapshot loss reports under post-capture-changes-survive-rerender.
- Gap fill (coverage 10): adoption into another document and back added to the operation list. See "Additional evidence" above.
