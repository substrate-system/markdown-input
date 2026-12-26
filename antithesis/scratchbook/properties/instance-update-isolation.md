# instance-update-isolation

## What led here

Coordination lens, "several instances on one page". The component holds
no shared mutable module state (`#slotted` and `#observer` are private
per-instance fields, `src/index.ts:42-44`), so the one path by which
one instance can write into another is DOM lookup. `handleChange_example`
(`src/index.ts:92-99`) calls `this.qs('p')`, which the base class
implements as `this.querySelector(selector)`
(`node_modules/@substrate-system/web-component/dist/index.js`, `qs`).
That is an unscoped descendant search. It returns the host's own `<p>`
only when the host has already rendered its template. Before that, the
first `<p>` in the subtree can belong to a nested `<md-input>`.

## Property

Changing `example` on instance A never changes the DOM belonging to a
different instance B (including one nested inside A).

## Failure scenarios (both run, headless Chromium, built `index.min.js`)

1. Detached composition. `inner` (`example="inner"`) is connected and
   rendered. `outer = document.createElement('md-input')`, then
   `outer.append(inner)` while `outer` is detached, then
   `outer.setAttribute('example', 'outer')`. Result: the inner paragraph
   read "outer" while `inner.getAttribute('example')` was still "inner".
2. Markup upgraded after parse.
   `<md-input example="outer"><md-input><p>inner-authored</p></md-input></md-input>`
   present in the body before the module is imported. The outer attribute
   callback runs before the outer connect, finds the inner element's
   authored `<p>` and overwrites it with "outer". The final DOM shows
   "outer" inside the inner instance's list and "inner-authored" is gone.

Current code: VIOLATES the property in both cases.

Controls that passed (run): two sibling instances stayed isolated; an
already rendered outer host finds its own `<p>` first (tree order), by
reading.

## Relation to other properties

The root cause (unscoped `qs('p')` before first render) is the same as
the authored-`<p>` overwrite (S6 in sut-analysis.md). The invariant is
different: that one is about conserving authored content, this one about
one instance writing into another. A change that only preserved authored
content before render could still leave scenario 1.

## Also observed (belongs to the reconnect and clone properties)

- Nested instances: after parse upgrade, set `inner.setAttribute(
  'example', 'edited')`, then move the outer host. The outer re-renders
  from strings captured at its first connect, so the inner element is a
  new node, its `example` attribute is gone and it shows "example" (run).
  This is one instance's move discarding another instance's state.
- `iframeDoc.importNode(renderedMdInput, true)` yields an undefined
  (plain `HTMLElement`) copy when the iframe registry has no `md-input`;
  `document.adoptNode` back into the main document and append upgrades it
  and it captures its own rendered output, nesting one level (run).
- `iframeDoc.adoptNode(el)` of a rendered element keeps the element
  defined and `example` updates still work (run). The reconnect re-render
  applies there as for any move.

## Instrumentation

All MISSING from the codebase (per existing-assertions.md).

- Workload: before an attribute or property write on instance A, snapshot
  the rendered paragraph text of every other instance; after the write,
  `assertAlways` they are unchanged, message
  "md-input example update never alters another instance". The other
  instances' nodes must be tracked by reference, and the check done
  before any operation that legitimately re-creates them.
- SUT side, optional, in `handleChange_example` after the lookup:
  `assertAlwaysOrUnreachable(p.closest('md-input') === this, ...)` with
  message "md-input example handler writes only into its own subtree".

## Open Questions

- Is nesting one `<md-input>` inside another a supported composition? If
  not, the priority drops to very low and the property only matters as a
  second angle on the unscoped lookup. If slotted content may be
  anything, it stands as written. `(needs human input)`
- Will a rewrite keep a descendant-selector lookup for in-place
  updates? If updates go through held node references, scenario 1 cannot
  occur and the property becomes a regression guard. `(needs human input)`

### Investigation Log

#### Is nesting `<md-input>` inside `<md-input>` supported?

- Examined: README, `docs/adr/` (ADR-003 light DOM), `docs/GLOSSARY.md`, `src/index.ts` comments, `test/`; searched for `nest`.
- Found: Nothing restricts or mentions what may be slotted beyond "the light DOM children as they were authored".
- Not found: Any statement about nesting.
- Conclusion: Needs human input.

#### Will a rewrite keep a descendant-selector lookup?

- Examined: `src/index.ts:78-99`, ADR-004, README, `WIP.md`.
- Found: The current pattern is deliberate: the handler updates in place, and the ADR-004 example also uses `this.qs(...)`.
- Not found: Any statement about a rewrite.
- Conclusion: Needs human input.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W6: priority rationale restated as narrowness of the trigger.
