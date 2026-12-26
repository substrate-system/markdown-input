---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Property Relationships

Clusters group properties that share a code path or a failure
mechanism. A property can sit in more than one cluster. Dominance
notes are suspicions from synthesis, not confirmed results.

## One-shot capture of element children

Properties: authored-content-conserved,
mid-parse-upgrade-conserves-content, definition-timing-confluence,
host-operations-during-streaming-conserve-content,
slotted-component-load-order, lifecycle-outcomes-reached

Notes: All trace to `src/index.ts:52-56`. Capture reads
`this.children` (elements only), runs once, and runs at whatever moment
`connectedCallback` fires relative to parsing.
`authored-content-conserved` is the timing-free form (text nodes and an
overwritten `<p>`); the next two are the timing-dependent forms.
For content inside element children,
`definition-timing-confluence` probably dominates
`mid-parse-upgrade-conserves-content` for detection: text lost from a
child in a mid-parse upgrade also makes the DOM differ from the
after-parse reference. The reverse does not hold, because an early
definition can leave children outside the list with nothing lost, which
fails confluence and passes the token check. Neither covers bare text,
which the after-parse reference itself drops. `lifecycle-outcomes-reached` supplies the
reachability anchors (captured children, captured nothing, connected
while loading) that show the other five were actually exercised; a
workload that only uses a deferred module script passes them
vacuously. Two anchors overlap: "md-input was defined while the
document was still parsing" (`definition-timing-confluence`, in page at
definition) and "md-input connected while the document was loading"
(`lifecycle-outcomes-reached`, SUT-side). They are kept apart because
the first needs no instrumented build, but one would do if the catalog
is trimmed.
`host-operations-during-streaming-conserve-content` was added after
evaluation. It combines this cluster with the stale-snapshot one: a
reconnect while a child is half parsed re-renders from a capture that
is incomplete because parsing has not finished. Its first loss shares
a code path with `mid-parse-upgrade-conserves-content` and its second
with `post-capture-changes-survive-rerender`, but a workload that
varies delivery without host operations, or runs host operations only
after load, passes on both, which is why it is a separate property.
Its `Always` excludes the case where the definition lands inside an
open child, so that loss reports under
`mid-parse-upgrade-conserves-content` only.

## Empty capture cannot be told from no capture

Properties: reconnect-render-fixed-point,
rendered-output-rerender-fixed-point, direct-render-is-idempotent,
lifecycle-outcomes-reached

Notes: `!this.#slotted.length` (`src/index.ts:52`) means both "not yet
captured" and "captured nothing", so the component captures its own
output. `reconnect-render-fixed-point` is the single-instance case
(nests once, then stable). `rendered-output-rerender-fixed-point` is
the fresh-instance case (clone, reparse, upgraded server-rendered
markup; one level per generation, unbounded, quadratic for lists).
Neither implies the other: a per-instance "has rendered" flag would
satisfy the first and leave the second violated.
`direct-render-is-idempotent` reaches the same self-capture by calling
`render()` before the first connect.

## Re-render from a stale snapshot

Properties: post-capture-changes-survive-rerender,
failed-connect-recovery-keeps-current-content,
live-form-state-survives-render, reconnect-render-fixed-point

Notes: Every connect re-renders from the strings captured at first
connect. `post-capture-changes-survive-rerender` covers host edits
between connects. `failed-connect-recovery-keeps-current-content` is
the same mechanism where the first render threw, so the snapshot was
never shown; it cannot be expressed as a before/after `innerHTML`
comparison, which is why it is separate.
`reconnect-render-fixed-point` is the complement with no host edits in
between. As raw checks the complement is not clean: the before and
after `innerHTML` comparison of `post-capture-changes-survive-rerender`
also fails for an empty instance, so it would dominate
`reconnect-render-fixed-point` completely (coverage-balance finding 2,
by reasoning, not run). The catalog therefore gates the two:
`reconnect-render-fixed-point` is checked only when the host changed
nothing since the last connect, and
`post-capture-changes-survive-rerender` only for a non-empty first
capture, so each cause reports under one message. They are the first
merge candidates if the catalog is to shrink.

## The outerHTML to innerHTML boundary

Properties: slotted-element-round-trip-fidelity,
captured-content-reparse-adds-no-active-nodes,
slotted-child-activates-once, live-form-state-survives-render,
slotted-component-load-order

Notes: Children cross `outerHTML` at `src/index.ts:54` and `innerHTML`
at `:102-107`, so each is destroyed and recreated. The five properties
are five different oracles on that one path: structural equality with
the authored node, no newly active content, external effects not
repeated, live control state kept, and independence from the
definition order of a custom-element child. An earlier version of this
note expected an implementation that moved nodes instead of serializing
them to satisfy all five. The wildcard evaluation tested that (W3) and
it does not: moving an already-active custom-element child into a
wrapper connects it twice with `append` and with `moveBefore`, and
`append` also reloads an iframe and drops focus. Only leaving children
where they were authored met the effects property. For that reason
`slotted-element-round-trip-fidelity` no longer requires a list item
per child. `slotted-element-round-trip-fidelity` now owns structural
equality alone; the SUT-side equality assertion that
`captured-content-reparse-adds-no-active-nodes` used to carry was
withdrawn as a duplicate, and that property keeps the probe counter for
executed handlers.

## Two write paths for the `example` value

Properties: attribute-value-stays-inert,
example-text-matches-attribute, attribute-connect-order-commutes,
instance-update-isolation, property-write-survives-upgrade

Notes: `render` writes the value as HTML (`src/index.ts:103`);
`handleChange_example` writes it as text into the first `<p>` it finds
(`:95-98`). `attribute-value-stays-inert` and
`example-text-matches-attribute` are the security and the correctness
reading of the HTML path; the first is the stricter oracle for values
that contain markup, the second also catches entity and whitespace
differences. `attribute-connect-order-commutes` and
`instance-update-isolation` share the unscoped `this.qs('p')` as root
cause: one overwrites an authored paragraph, the other a nested
instance's paragraph. `property-write-survives-upgrade` is a separate
mechanism (an own property shadowing the prototype accessor) on the
same attribute, and owns the property/attribute mirror assertion.

## Connect aborted before render

Properties: shared-debug-storage-cannot-block-render,
renders-under-trusted-types,
failed-connect-recovery-keeps-current-content,
one-observer-iff-connected, lifecycle-outcomes-reached

Notes: `connectedCallback` has two throw points before the observer is
created: `debug('connected')` at `src/index.ts:47` (before capture)
and `render` at `:59` (after capture). The first two properties are
the two environments that trigger them. Which side of capture the
throw falls on decides whether a later reconnect recovers cleanly, and
that is what `failed-connect-recovery-keeps-current-content` checks.
`one-observer-iff-connected` is related through
`disconnectedCallback`, where `debug('disconnected')` at `:73` runs
before the observer is disconnected. With storage throwing or `DEBUG`
invalid, an ordinary remove therefore leaks the observer, so
`one-observer-iff-connected` and
`shared-debug-storage-cannot-block-render` share the unguarded logger
as a cause, and removing the logger from shipped code would close that
route for both. All of them need "rendered" to be
checked as the template existing, never as `:defined`; the
`lifecycle-outcomes-reached` anchor "defined but did not render" marks
that state.

## Reveal depends on the script that can fail

Properties: example-page-always-revealed,
script-delivery-recovers-after-faults,
demo-preserves-origin-debug-setting, live-form-state-survives-render

Notes: These are the properties where delivery faults matter most.
`example-page-always-revealed` and
`script-delivery-recovers-after-faults` are the page-level and the
element-level reading of ADR-006's two layers: safety with a deadline
while faults are active, and liveness after faults stop.
`demo-preserves-origin-debug-setting` shares
`example/index.ts:4-8` with the quota-exceeded path that keeps the
page hidden. `live-form-state-survives-render` belongs here for its
type-before-upgrade case, which only opens when the stylesheet has
failed or is not linked while the script is late (a stylesheet that is
merely slow blocks rendering), and for browser-restored values after
back navigation, which need only a late script.

## Registration and class identity

Properties: exported-class-matches-registry,
property-write-survives-upgrade, event-namespace-agreement

Notes: `define()` returns silently when the tag is taken, and it is
also what installs the `example` accessor, so the losing copy's class
has neither registration nor accessor.
`exported-class-matches-registry` holds today after it was narrowed to
what ADR-002 does not already accept, and now also covers a foreign
definition registered first and two differing builds on one page.
`event-namespace-agreement`
holds today, including across duplicate copies, because both copies
use the same tag string.

## Build to package to consumer

Properties: build-emits-complete-artifact-set,
package-exports-resolve-and-load, every-format-defines-element,
consumer-install-runtime-deps, published-types-resolve,
release-tag-implies-published-version

Notes: A causal chain. `build-emits-complete-artifact-set` is a
precondition for the rest: with the chained build stopping at `tsc`,
the minified and CSS export targets do not exist at all.
`package-exports-resolve-and-load` owns "the declared target exists";
`every-format-defines-element` owns "the target evaluates and behaves
the same". `consumer-install-runtime-deps` and
`published-types-resolve` are the two ways a consumer project fails
after a successful resolve. `release-tag-implies-published-version`
depends on the build because the first build of a release happens
inside `npm publish`, after the tag is pushed.

## Can a green test run be trusted

Properties: green-test-run-means-assertions-ran,
test-suite-rejects-broken-component

Notes: The first is about the runner (exit 0 without a completed
plan), the second about the test (assertions that prove nothing).
`green-test-run-means-assertions-ran` is a precondition for the second
to mean anything.

## Guards for functionality not yet built

Properties: event-namespace-agreement,
removed-instances-are-reclaimable, editing-surface-is-reachable,
script-delivery-recovers-after-faults,
exported-class-matches-registry

Notes: Not a shared code path. These are the properties whose value
lies in the editor the README describes, not in the present scaffold.
Four hold today and would catch a regression.
`editing-surface-is-reachable` is expected to stay unreached until an
editing surface exists.

## The value a user sees and submits

Properties: wrapped-editor-matches-bare-twin,
live-form-state-survives-render, slotted-component-load-order,
post-capture-changes-survive-rerender, editing-surface-is-reachable

Notes: `wrapped-editor-matches-bare-twin` was added after evaluation.
It is a differential check: a `markdown-area` inside `md-input` against
a twin inside a plain `div`, compared on `value`, `defaultValue`,
submitted entries and reset. It does not name any scaffold structure,
so it is the property most likely to survive a rewrite, where the twin
becomes a bare `markdown-area`. Three of its observed causes are the
mechanisms of other properties seen through the editor: the stale
snapshot (`post-capture-changes-survive-rerender`: a move reverts the
value), destroy and recreate at upgrade
(`live-form-state-survives-render`: typed text becomes `defaultValue`),
and definition order (`slotted-component-load-order`: a leading
newline is lost). It probably dominates
`live-form-state-survives-render` for a `markdown-area` child and not
for native controls, which that property keeps.
`editing-surface-is-reachable` asks the complementary question of
`md-input` alone: with no editor supplied, can a user edit anything.

## Light DOM rendering (ADR-003)

Properties: rendered-markup-html-round-trip,
renders-under-trusted-types, rendered-output-rerender-fixed-point,
slotted-child-activates-once

Notes: ADR-003 decides that components render into light DOM by
assigning `this.innerHTML` and never attach a shadow root. Each of
these is a consequence of that decision and not of one line of code:
block template elements are split apart under a `<p>` ancestor, the
`innerHTML` sink is blocked on Trusted Types hosts, the rendered
template is indistinguishable from authored children when markup is
cloned or reparsed, and without slots a child cannot be placed inside
the template without being moved. `renders-under-trusted-types`
disagrees with the ADR directly, and its entry says so.

## Conflicts between properties

- `slotted-child-activates-once` against any render that relocates
  children (see the boundary cluster). For children that are active
  before the element is defined, both cannot hold. Each entry carries
  an open question for the owner.
- `post-capture-changes-survive-rerender` against
  `example-text-matches-attribute`: if a generator edits the template
  paragraph, "no edit reverts on a move" and "the paragraph always
  equals the attribute" cannot both hold. The first is restricted to
  host content.

## Merge candidates (not applied)

The coverage-balance evaluation counted about eight root causes behind
about thirty failing checks and proposed these merges. They are
recorded and not applied, because which properties to keep is the
owner's call (see `evaluation/synthesis.md`, bias B2).

- `reconnect-render-fixed-point` into
  `post-capture-changes-survive-rerender`, keeping the empty-capture
  `Reachable`.
- `attribute-connect-order-commutes` into `authored-content-conserved`,
  keeping its `Unreachable`.
- `instance-update-isolation` into `example-text-matches-attribute`.
- `direct-render-is-idempotent` as an operation of
  `authored-content-conserved`.
- `slotted-component-load-order` into `definition-timing-confluence`.
- `package-exports-resolve-and-load` into
  `every-format-defines-element`.
- `event-namespace-agreement` into `exported-class-matches-registry`.

