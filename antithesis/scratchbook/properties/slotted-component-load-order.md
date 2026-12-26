# slotted-component-load-order

## What led here
`src/index.ts:52-56` serializes children with `outerHTML` and 101-108
recreates them from that string. A child that is itself a custom element is
therefore constructed again. If it was already upgraded and had rendered
into its own light DOM, the serialized string contains that output and the
new instance renders on top of it. Which happens depends only on which of
the two definitions arrived first. The package lists
`@github/markdown-toolbar-element` and `@substrate-system/markdown-area` as
dependencies, so custom-element children are a likely use (neither is
imported today).

## Property
The DOM under `<md-input>` with a custom-element child is the same whether
the child's definition or `md-input`'s definition runs first.

## Failure scenario
Two bundles, fetched independently. Child first: the child connects twice
and its self-rendered nodes are duplicated. `md-input` first: once.

## Evidence (ran it)
Same `run.cjs` as above. Child `x-w` appends a `<button>` in
`connectedCallback`.
- Child defined before `md-input`: two buttons, two connect calls.
- `md-input` module first, child module after: one button, one call.

Current code: VIOLATES for a child that is not idempotent on connect. An
idempotent child would hide the difference in markup, though it would
still be constructed twice and lose private state and listeners.

## Evidence with the declared dependencies

`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run.cjs` section D and `run2.cjs`, each in both definition
orders:

- `markdown-toolbar-element` 2.2.3 (`<markdown-toolbar>` with `<md-bold>`):
  same markup in both orders.
- `markdown-area` 0.0.5 with simple text, or with a `<textarea>` fallback:
  same markup and `value` in both orders.
- `markdown-area` authored as `<markdown-area>\n\n\nhi</markdown-area>`:
  `value` is `"\n\nhi"` when `md-input` is defined first and `"\nhi"` when
  the child is defined first. It drops one leading newline on each upgrade,
  and the round trip upgrades it twice.

So a real dependency of this package, not only a synthetic child, changes
its value with definition order. The workload should slot `markdown-area`
with leading blank lines and compare `value` as well as the element tree.

## Implementation notes
Two script URLs on the static server; network faults reorder their arrival
when both are `async`. The workload can also force either order.

## Suggested assertions (all MISSING, per existing-assertions.md)
- Workload: `assertAlways(tree === referenceTree, 'slotted custom element
  output is independent of definition order', {order, tree})`.
- Workload: `assertSometimes(childDefinedFirst, 'a slotted component was
  defined before md-input')` to confirm the risky order was explored.

## Open Questions

- Is the component expected to tolerate children that render into
  themselves? If children are restricted to plain HTML, this property
  drops to the node-identity concern only. `(needs human input)`
- Will a rewrite keep the string round trip? Moving nodes instead of
  reserializing would change the failure mode but the check stays valid.
  `(needs human input)`

### Investigation Log

#### Is the component expected to tolerate children that render into themselves?

- Examined: README, `docs/GLOSSARY.md`, ADR-003, `package.json`
  dependencies, `src/index.ts`, `example/`, the installed `markdown-area`
  and `markdown-toolbar-element`.
- Found: README says the component "builds on markdown-area", which renders
  into its own light DOM. Neither dependency is imported by `src/`. ADR-003
  only says children are destroyed on re-render unless read first.
- Not found: any statement of which children are accepted.
- Conclusion: `(needs human input)`. The newline result above shows the
  concern applies to a declared dependency.

#### Will a rewrite keep the string round trip?

- Examined: ADR-001, ADR-003, README, `WIP.md`, `package.json`.
- Found: ADR-003 records assigning `this.innerHTML` as the rendering
  decision. `microtags` is a declared, unimported dependency.
- Not found: any description of a rewrite or its rendering method.
- Conclusion: `(needs human input)`.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I4: no page or asset covered this. It needs two independently fetched bundles, a synthetic child and a bundled `markdown-area`.
