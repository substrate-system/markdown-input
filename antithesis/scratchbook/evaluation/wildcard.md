---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Evaluation: Wildcard

The frontmatter commit is the one the brief prescribes. The catalog names
`73a30d8a274b2542f65778d4a2e9b7c87337c534`, which is HEAD. Line numbers
here are from the HEAD tree. Between the two, `src/index.ts` changed by 6
lines and `package.json` by 1.

## Summary

The individual entries are careful and honest. The problem is what the set
is about. It specifies how a placeholder should carry arbitrary children
through a list, in a repo whose README describes a text editor. Three
consequences:

- Several "implementation-neutral" invariants would fail a correct
  editor built the way `markdown-area` documents (W2).
- At least one pair of properties cannot both hold under the repo's own
  light DOM decision, shown by experiment (W3).
- The most durable property available today, that wrapping
  `markdown-area` in `md-input` is transparent to the user's text, is
  missing. It can run now and is violated now (W4).

The 60 per-property open questions reduce to six owner decisions, listed
at the end. Decision 1 alone touches 20 of them.

Experiments: `run.cjs` and `run2.cjs` in
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-eval-wildcard/`
(temporary), using the existing throwaway build. Each result below comes
from `run2.cjs`, one run per engine, headless Chromium 159 (revision
1255) and WebKit 27.2 (revision 2388).

## Findings

### W1. The catalog is a defect list for code that is expected to go

Scope: catalog-wide.

Of the 38 properties, 32 are "Violated". My grouping, from
`src/index.ts`, `property-relationships.md` and the evidence files, puts
the 22 violated component properties on nine code causes:

| Cause | Properties |
|---|---|
| Capture runs once, elements only (`:52-56`) | authored-content-conserved, definition-timing-confluence, mid-parse-upgrade-conserves-content |
| Empty capture looks like no capture (`:52`) | reconnect-render-fixed-point, rendered-output-rerender-fixed-point, direct-render-is-idempotent |
| Every connect renders from the old snapshot | post-capture-changes-survive-rerender, live-form-state-survives-render, failed-connect-recovery-keeps-current-content |
| `outerHTML` then `innerHTML` (`:54`, `:102`) | slotted-component-load-order, slotted-element-round-trip-fidelity, captured-content-reparse-adds-no-active-nodes, slotted-child-activates-once, renders-under-trusted-types |
| `example` interpolated as HTML (`:103`) | attribute-value-stays-inert, example-text-matches-attribute |
| Unscoped `qs('p')` (`:95`) | attribute-connect-order-commutes, instance-update-isolation |
| Own property shadows the accessor | property-write-survives-upgrade |
| Unguarded `debug()` (`:47`, `:73`) | shared-debug-storage-cannot-block-render, one-observer-iff-connected |
| Block template in the light DOM | rendered-markup-html-round-trip |

Some properties have more than one cause; this places each once. Seven
of the nine causes sit in the capture, render and `example` code, so a
rewrite of `src/index.ts:46-108` would remove most of this category in
one change.

This looks like selection by symptom: a bug was observed, then inverted
into an invariant. That is a fair way to find properties, but it has two
costs:

1. An `Always` that fails on the first trivial input gives a run nothing
   to search for. Appending `<md-input># hi</md-input>` settles
   `authored-content-conserved` immediately. Until fixed, those failures
   also cover other defects behind the same assertion.
2. Nobody can tell which properties describe the product and which
   describe the scaffold. The catalog says so in its Open Questions
   (lines 113-119) but no entry carries the label.

Suggested action: add a field to each entry, for example "Applies to:
scaffold | any implementation | package". Separate "known failing,
acceptance criterion" from "worth searching for".

### W2. "Phrased to survive a different implementation" is not true of several entries

Scope: catalog-wide claim, specific slugs.

The catalog says the invariants "are phrased to survive a different
implementation" (lines 117-118). `sut-analysis.md:561-564` says the same
of the content, idempotence and injection properties.

Some name the scaffold's structure directly:

- `slotted-element-round-trip-fidelity`: "one list item per authored
  element child".
- `example-text-matches-attribute`: "its template paragraph shows
  exactly the `example` attribute".
- `one-observer-iff-connected`: "a connected `md-input` has exactly one
  observing MutationObserver". Deleting the observer, which only logs,
  would violate this. So would an editor that needs two. The risk is
  "no observer outlives its connection"; "exactly one" is not a user
  concern.

Others would fail a correct editor that follows the installed
dependency's documented design
(`node_modules/@substrate-system/markdown-area/README.md`, lines
162-216 and 558-590):

- With a child `<textarea>`, "its `defaultValue` becomes the default
  value, and the textarea is removed". Removing it violates
  `authored-content-conserved` ("every authored element ... is present
  exactly once"), `slotted-element-round-trip-fidelity`, and
  `live-form-state-survives-render` ("each slotted form control keeps
  its `value`").
- Element children are flattened: `<b>hi</b>` gives the value `hi`.
  This violates the same first two.
- Text is split into preview spans and one leading newline is dropped.
  A check that each text node survives "with text unchanged" fails; a
  check on the value passes.

Suggested action: state the content properties over the value the user
sees and submits, and treat element-tree conservation as conditional on
Decision 2. Replace "exactly one observer" with "none after disconnect,
and no growth across moves".

### W3. Two properties conflict under ADR-003, and a dominance note is wrong

Scope: slotted-child-activates-once,
slotted-element-round-trip-fidelity, slotted-component-load-order,
live-form-state-survives-render.

`property-relationships.md:81-83` says an implementation that moved
nodes instead of serializing them "would be expected to satisfy all five
together". I tested that with a minimal element that, on upgrade, moves
each existing child into `ul > li`, against a plain `<div>` twin:

| Late definition | img errors | child connects | iframe loads | focus kept |
|---|---|---|---|---|
| `<div>` twin, both engines | 1 | 1 | 1 | yes |
| move with `append`, both engines | 1 | 2 | 2 | no |
| move with `moveBefore`, Chromium | 1 | 2 | 1 | yes |
| move with `moveBefore`, WebKit | not supported in this build | | | |

The typed input value survived in every row.

So, when the children are already active before definition:

- `slotted-element-round-trip-fidelity` requires each child to end up
  inside a new list item.
- `slotted-child-activates-once` requires the same effect counts as the
  `<div>`.
- ADR-003 says to render into light DOM and "Do not call
  `attachShadow`", which rules out slots.

Neither node-moving variant met the second while meeting the first. The
custom-element child still connected twice under `moveBefore`; it had no
`connectedMoveCallback`, and a third-party child cannot be assumed to
have one. The "keeps keyboard focus" assertion in
`live-form-state-survives-render` also fails with plain `append`.

I did not try every possible design. An element that inserts its own UI
beside untouched children would satisfy the effects property, but not
the list item one.

Suggested action: drop the list item clause, or limit the effects
property to children inserted after definition. Correct the dominance
note.

A smaller tension: `post-capture-changes-survive-rerender` says no edit
may revert on a move, and `example-text-matches-attribute` says the
template paragraph always equals the attribute. If the generator edits
that paragraph, both cannot hold. Limit host edits to host content.

### W4. Missing: wrapping `markdown-area` must be transparent

Scope: a missing perspective. Closest slugs:
slotted-component-load-order, live-form-state-survives-render,
editing-surface-is-reachable.

`sut-analysis.md:539-541` leaves out properties about editing, values
and forms because they "would be vacuous now". They are not vacuous if
the workload supplies the editor. `markdown-area` is installed, and
`slotted-component-load-order` already slots it, but only to compare
load order.

I put `<markdown-area name=body>orig</markdown-area>` inside a form,
typed into it, moved the wrapper, and read the value and `FormData`:

| Wrapper | after typing | after move | same node |
|---|---|---|---|
| `<div>`, Chromium | `orig typed` | `orig typed` | yes |
| `<md-input>`, Chromium | `orig typed` | `orig` | no |

WebKit gave the same outcome (the typed text landed before `orig`). In
both engines the submitted form data reverted with the value.

`live-form-state-survives-render` names `value`, `checked` and
`selectedIndex`, which reads as native controls, and its generator is
described that way. A form-associated custom element is the case this
package is for.

Proposed property, as a differential check:

- For any sequence of host operations and typing, `value`,
  `defaultValue`, `FormData` and form reset for the `markdown-area`
  inside `<md-input>` equal those of a twin inside a `<div>`.

It is feasible today, needs no SUT marker or template selector, is
independent of how `md-input` renders, and becomes the core contract if
`md-input` ends up wrapping an editor. In the wrapper design the twin is
a bare `<markdown-area>`. It could carry a High priority while several
scaffold entries drop.

Editor concerns to write as `AlwaysOrUnreachable` guards, none of them
modeled now: exactly one entry per `name` in `FormData` (a wrapper that
copies `name` inward without care can submit twice or not at all), undo
history across moves, and prerendered markup upgrading without losing
the value.

### W5. The owner's sibling package already uses Antithesis's browser tester

Scope: catalog-wide and topology.

The installed `markdown-area` package lists `@antithesishq/bombadil` in
`devDependencies` and documents running it
(`package.json`; README line 1048:
`bombadil browser test ... test/bombadil.ts`), next to hegel browser
tests. No scratchbook file mentions it: a search for "bombadil" under
`antithesis/` found nothing. `existing-assertions.md` excluded
`node_modules/` from its scan, which is right for assertions but hid
this.

It matters because 20 properties are "Operation sequences only", and
the topology plans a hand-built Playwright driver plus a bridge into the
page. The owner already has a pattern for random operation testing in a
real browser.

Suggested action: record it in the topology as an option for those 20.
I did not evaluate the tool; it is not installed here.

### W6. Priorities use more than one scale

Scope: catalog-wide.

- The `example` attribute being scaffold lowers
  `attribute-connect-order-commutes` ("only with the scaffold `example`
  attribute"). It does not lower `attribute-value-stays-inert` or
  `property-write-survives-upgrade`, both High on the same attribute.
- Undecided support lowers `renders-under-trusted-types`,
  `slotted-child-activates-once` and `instance-update-isolation`. It
  does not lower `live-form-state-survives-render`,
  `definition-timing-confluence` or `reconnect-render-fixed-point`,
  whose own open questions ask whether the usage is supported.
- `green-test-run-means-assertions-ran` is High for a defect in the
  `tapout` runner, a separate package.

"High" therefore mixes "severe if supported" with "severe and
supported".

Suggested action: record severity and confidence of support separately,
or apply one rule: undecided support caps at Medium.

### W7. Two entries assert against recorded decisions without saying so

Scope: release-tag-implies-published-version,
renders-under-trusted-types.

- ADR-007:38 records the release order as "lint, document, tag, push,
  build, publish". Tagging before building is the documented design.
  The evidence file quotes this, but the catalog entry does not. It is
  a disagreement with an ADR, and the owner should see it as one.
- ADR-003 decides that components render "by assigning
  `this.innerHTML`", the sink that Trusted Types blocks. The evidence
  notes the sink is deliberate; the entry does not. Satisfying the
  property needs a policy or a change to the ADR.

`exported-class-matches-registry` (ADR-002) and
`script-delivery-recovers-after-faults` (ADR-006) handle accepted
trade-offs correctly and are good models.

### W8. Two scenarios nobody modeled

Scope: missing angles, lower confidence in their value.

- **Different versions on one page.** ADR-002 cites "duplicate versions
  in a dependency tree". The topology's duplicate page loads two copies
  of the same build, so it cannot show version skew. Once an editor
  release exists, an app written for it can silently get the older
  element, with no `value`. The silence is accepted by ADR-002; the
  consequence for typed text is not discussed.
- **Browser-restored state.** Back/forward navigation and reload can
  refill form fields before a late script upgrades the element. The
  evidence for `live-form-state-survives-render` says restoration was
  "not tried". It is the same loss as typing before upgrade, but needs
  no missing stylesheet, so it may be easier to reach.

### W9. Some "other engines not run" questions are cheap to close

Scope: mid-parse-upgrade-conserves-content,
captured-content-reparse-adds-no-active-nodes,
script-delivery-recovers-after-faults.

These are listed as open, but builds of other engines were in the local
Playwright cache.

- `captured-content-reparse-adds-no-active-nodes`: WebKit reproduces the
  violation. A `<style>` whose text holds `</style><img onerror=...>`,
  and a comment holding `--><img onerror=...>`, both ran their probe
  after render, as in Chromium.
- `mid-parse-upgrade-conserves-content`: still open for WebKit. All text
  survived, but the definition landed after parsing (`readyState` was
  `interactive` and the late text was present), so the risky state was
  not reached. Chromium lost the text, with definition while loading.
- Firefox: no result. Three cached builds failed with a navigation
  error under the installed Playwright version.

## The smallest set of owner decisions

There are 60 per-property open questions. 55 fall under six decisions,
3 are engine checks rather than decisions, and 2 are left over. "(2)"
marks a slug with two questions under that decision.

**1. Is the capture, render and `example` scaffold kept, or replaced by
a wrapper around `markdown-area`?** 20 questions:
slotted-component-load-order, lifecycle-outcomes-reached,
reconnect-render-fixed-point, rendered-output-rerender-fixed-point,
post-capture-changes-survive-rerender,
failed-connect-recovery-keeps-current-content,
direct-render-is-idempotent, rendered-markup-html-round-trip,
attribute-value-stays-inert (2), slotted-element-round-trip-fidelity,
example-text-matches-attribute (2), property-write-survives-upgrade,
instance-update-isolation, one-observer-iff-connected,
event-namespace-agreement, removed-instances-are-reclaimable,
editing-surface-is-reachable (2).
"Replaced" makes some moot and turns the rest into design inputs; the
event list and value API still need specifying.

**2. What may go between the tags: markdown text, a fallback textarea,
arbitrary elements, active components, nested `md-input`?** 10
questions: authored-content-conserved (2), slotted-component-load-order,
attribute-connect-order-commutes, live-form-state-survives-render,
captured-content-reparse-adds-no-active-nodes,
slotted-element-round-trip-fidelity, slotted-child-activates-once,
instance-update-isolation, one-observer-iff-connected.
"Text or a textarea only" would retire or narrow most of these.

**3. Which host operations and load modes are supported: early or
mid-parse definition, move, clone and reparse, prerendered markup,
property writes before upgrade, placement in `<p>`, import in Node?** 6
questions: definition-timing-confluence, reconnect-render-fixed-point,
rendered-output-rerender-fixed-point, rendered-markup-html-round-trip,
property-write-survives-upgrade, every-format-defines-element.

**4. Which hostile environments are supported: Trusted Types, sandboxed
frames?** 4 questions: renders-under-trusted-types (2),
shared-debug-storage-cannot-block-render,
failed-connect-recovery-keeps-current-content.

**5. What is the package contract: which formats, which TypeScript
modes, and does shipped code contain the debug logger?** 4 questions:
every-format-defines-element, published-types-resolve,
consumer-install-runtime-deps,
shared-debug-storage-cannot-block-render.
Removing the logger from shipped code would answer the last two at once
and close the storage route of one-observer-iff-connected.

**6. Is anything other than the component and its package in scope:
the demo, the test runner, the release process, the build machinery?**
11 questions: release-tag-implies-published-version (4),
demo-preserves-origin-debug-setting (2),
test-suite-rejects-broken-component (2), example-page-always-revealed,
build-emits-complete-artifact-set, consumer-install-runtime-deps.
A "no" makes the finer questions moot. A "yes" leaves the release and
demo policy questions to answer individually.

Engine checks: mid-parse-upgrade-conserves-content,
captured-content-reparse-adds-no-active-nodes,
script-delivery-recovers-after-faults.
Left over: the reveal deadline (example-page-always-revealed) and
in-page retry (script-delivery-recovers-after-faults).

Ask 1 first. If the answer is "replaced", ask 2 and 3 about the new
design, not the scaffold.

## Passes

- "Defined" is kept separate from "rendered", and pages are served over
  HTTP so checks do not pass vacuously.
- Entries say whether faults help, and do not oversell packaging checks.
- The `<div>` twin in slotted-child-activates-once is the right kind of
  oracle; W4 extends it.
- ADR-002's accepted collision is a state to reach, not a violation.
- Chromium results I repeated agreed with the catalog: mid-parse loss,
  reparse activation, value loss on move.
- Violated entries are stated as observations with their method.

## Uncertainties

- **Decision 1 may already be settled outside this repo.** Sources for
  this run are limited to the repo, and nothing in the repo states
  whether the scaffold is kept or replaced. No finding above depends on
  an answer. Ask the owner.
- The nine-cause grouping is my judgment from reading, not a test of
  nine fixes.
- W3 covers late definition and two ways of moving nodes only.
- WebKit was a Playwright build, not Safari. Each experiment ran once
  per engine in its final form.
- I read in full only some of the evidence files, mainly the rendering,
  slotted-content and `example` ones. For the rest I relied on the
  catalog entry and searches.
