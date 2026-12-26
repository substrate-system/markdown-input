---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Evaluation: Coverage Balance

## Summary

Coverage of the named risks is nearly complete: every F1-F8 area and
every discovery-time finding has at least one property. The problem with
the set is not holes but shape. It is heavy with overlapping oracles on a
handful of root causes and with packaging and tooling checks that gain
nothing from Antithesis. The real holes are small: S7 (partial), S8
second half, L4 (the hidden-until-defined half), L6, the second bullet of
F5, and document adoption. 38 is more than this 111-line component needs
as a workload plan. About 31 after merges, about 24 once build, package,
release and tooling checks move to a CI list.

All findings below come from reading the catalog, the analysis, the
topology and grepping the evidence files. Nothing was executed.

## Findings

Catalog-wide findings first.

### 1. Too many properties for the distinct mechanisms (catalog-wide)

The catalog says "32 violated today" and its own relationships file
groups them into a few root causes: one-shot capture, empty capture
versus no capture, stale snapshot, the `outerHTML`/`innerHTML` boundary,
two write paths for `example`, connect aborted before render, and the
build chain. A first run would therefore report around thirty failures
that reduce to about eight causes. That is fine as a research record and
poor as a triage surface. Several pairs share not only a cause but the
oracle. Concrete merges follow (findings 2 to 7).

### 2. `reconnect-render-fixed-point` is subsumed by `post-capture-changes-survive-rerender`

- `post-capture-changes-survive-rerender` invariant: "`innerHTML`
  immediately before and after a move".
- `reconnect-render-fixed-point` invariant: "`outerHTML` as it was after
  the first connect" after a move with no host mutation.

With no mutation, "immediately before the move" equals the first-connect
snapshot, and a move changes no host attribute. So the first check fails
whenever the second does. `property-relationships.md` ("Re-render from a
stale snapshot") says the dominance holds "for instances that have
authored children, and not for empty ones". That appears wrong: an empty
instance renders its template, then nests it on the next connect, so
`innerHTML` before and after differs. The only thing the second property
adds is its `Reachable` "md-input reconnected with an empty capture".

Suggested: merge, keep that anchor, and make "move with no edits first"
an explicit workload case.

### 3. `slotted-element-round-trip-fidelity` and `captured-content-reparse-adds-no-active-nodes` carry the same check

- Fidelity: `Always` "each slotted element is equal to its authored
  snapshot" (`isEqualNode`).
- Reparse: SUT-side `Always` "captured child survives re-serialization
  unchanged" -- "each list item child equals the captured node".

These are one equality assertion under two messages. Suggested: one
property with the equality check, the list item count check, and the
probe counter; keep the child-type lists from both as generator input.

### 4. `attribute-connect-order-commutes` is split between two existing properties

Its "neither order rewrites an authored `<p>`" half is in
`authored-content-conserved` ("an authored paragraph can also be
overwritten"). Its "both orders give the same DOM" half is the shape of
`definition-timing-confluence` / `example-text-matches-attribute`.
Suggested: fold into `authored-content-conserved` and keep the
`Unreachable` "handleChange_example wrote to an authored paragraph".

### 5. `instance-update-isolation` and `direct-render-is-idempotent` are thin

- `instance-update-isolation` (Low): same unscoped `this.qs('p')`.
  `example-text-matches-attribute` already has `AlwaysOrUnreachable`
  "change handler writes only the template paragraph", which a write
  into a nested instance violates. Suggested: merge, add nesting to that
  property's generator.
- `direct-render-is-idempotent` (Low): needs a direct `render()` call
  that may not be public API, and reaches the self-capture the relations
  file already assigns to the empty-capture cluster. Suggested: make
  `render()` one workload operation checked by
  `authored-content-conserved`, or drop.

### 6. `slotted-component-load-order` is a second confluence property

Same claim shape as `definition-timing-confluence` (DOM independent of
definition order), with a custom-element child. Suggested: one confluence
property with two assertion messages. `mid-parse-upgrade-conserves-content`
is worth keeping apart: permanent loss is a different severity and its
oracle needs no reference DOM.

### 7. Build, package, release and tooling are over-invested (catalog-wide)

Eight of 38: `build-emits-complete-artifact-set`,
`package-exports-resolve-and-load`, `every-format-defines-element`,
`consumer-install-runtime-deps`, `published-types-resolve`,
`release-tag-implies-published-version`,
`green-test-run-means-assertions-ran`,
`test-suite-rejects-broken-component`. Four of the 15 High priorities are
here (`build-emits...`, `every-format...`, `consumer-install...`,
`green-test-run...`), against three High properties that depend on fault
timing (`definition-timing-confluence`,
`mid-parse-upgrade-conserves-content`,
`live-form-state-survives-render`), which is the thing the two-container
topology exists for.

- The catalog says the six build entries are in it "not because fault
  injection helps find them".
- `test-suite-rejects-broken-component` says "a plain CI mutation script
  would serve as well".
- `release-tag-implies-published-version` cannot run in the planned
  topology: `deployment-topology.md` says it needs a bare git remote and
  a stub registry, "Neither is in this topology". No test command in the
  topology's table runs it either.
- The F8 risk is real; the point is where it is checked, not whether.

Suggested: move these to a separate "CI checks" section that does not
count toward the Antithesis set, and merge
`package-exports-resolve-and-load` into `every-format-defines-element`
(resolve, then evaluate, one matrix). This is a judgment for the owner;
the catalog already asks it as an open question.

### 8. L4: nothing asserts that an undefined element is hidden

S/L table below. `md-input:not(:defined) { display: none }`
(`src/index.css`) is the component's one shipped visual guarantee
(README, "Avoid a flash of undefined content"). `script-delivery-
recovers-after-faults` checks only that the element is visible and
rendered after recovery. `package-exports-resolve-and-load` checks only
that the CSS target exists. No property would notice if the built
stylesheet lost the rule, or applied it permanently while faults are
active.

Caveat for the synthesizer: the user's global instructions say "do not
write tests that check CSS". A property for L4 (and arguably the
computed-opacity check in `example-page-always-revealed`, and the
"visible" clause in `script-delivery...`) may conflict with that. This
needs the owner, not a silent gap fill.

### 9. S7: in-place attribute update is only incidentally checked

S7 claims attribute changes update in place "so the component does not
throw away nodes". `example-text-matches-attribute` compares text and
`innerHTML` strings, which do not detect node replacement or lost control
state. `live-form-state-survives-render` would catch a re-render on
attribute change only if the workload writes `example` after typing, and
its Antithesis Angle lists delayed script, missing stylesheet and moves,
not attribute writes. Suggested: add "set `example`" to that property's
operations (or a node-identity clause). No new property needed. This one
holds today, so it is a regression guard on a documented design choice.

### 10. Document adoption has no property (component blind spot)

`deployment-topology.md` says "Cross-document cases (iframes, adopted
nodes) happen inside one browser", but the word "adopt" appears in no
catalog entry (only an ADR-006 "adopt the pattern" sense). Evidence
files for `instance-update-isolation` and `exported-class-matches-
registry` mention `adoptNode`. Adoption is a move plus, sometimes, an
upgrade under another registry, so it sits between the rerender and
registration clusters. Suggested: add adopt-into-iframe-and-back to the
operation list of the merged move property; no new property.

### 11. F5 second bullet uncovered; foreign-first is anchor-only

`sut-analysis.md` F5: a foreign element whose constructor throws yields
`HTMLUnknownElement`, which also counts as registered. No property or
evidence file mentions it (grep for `HTMLUnknownElement`, "constructor
throws": no match). Also, `exported-class-matches-registry` asserts for
the single-copy and duplicate-copy cases; the foreign-definition-first
case (S2) gets only the `Reachable` "registration lost", with no `Always`
that import throws nothing and leaves the foreign element alone. Both are
low risk. Suggested: one added clause, no new property.

### 12. Liveness ratio is about right; the label is slightly generous

The component has no background work, queues, retries or timers of its
own. The only "eventually" behaviors are delivery recovery and page
reveal, and both are covered (`script-delivery-recovers-after-faults`,
`example-page-always-revealed`). Two liveness properties is not
under-representation. Note that both are checked with `Always` against a
deadline or after a quiet period, and `example-page-always-revealed` is
effectively bounded safety. Progress evidence comes from the `Sometimes`
and `Reachable` anchors, which are adequate.
`editing-surface-is-reachable` covers the one missing forward-progress
behavior.

By quoted message (not by keyword) the catalog holds 46 `Always`, 22
`Sometimes`, 13 `Reachable`, 5 `Unreachable`, 4 `AlwaysOrUnreachable`,
90 in all. Six of the `Reachable` messages are in
`lifecycle-outcomes-reached`.

### 13. Re-entrancy is checked only through the observer

"Synchronous re-entrancy" in the analysis (a child moving or removing the
host during `render`) is covered by `one-observer-iff-connected` and by
the `lifecycle-outcomes-reached` anchor for a detached connect. No
property's generator says it includes host-moving children when checking
content (`authored-content-conserved` generates text, comments and
elements). Whether re-entrancy can corrupt content was not established
here. Suggested: include a host-moving child in the content generators.

### 14. Low-value guards

`event-namespace-agreement` (Low) tests base-library behavior by calling
`emit` directly; the component emits no events. It could be a clause in
`exported-class-matches-registry`. `demo-preserves-origin-debug-setting`
(Low, demo only, deterministic) is a candidate for the CI list.
`removed-instances-are-reclaimable` and `editing-surface-is-reachable`
are reasonable to keep as cheap anchors.

### 15. Minor: one property missing from the relationships map

`rendered-markup-html-round-trip` is in no cluster in
`property-relationships.md` (the other 37 slugs all appear).

## Coverage map

"Full" means a property directly checks the item. "Partial" means only
incidentally or only one half.

| Item | Subject | Covering slugs | Coverage |
|---|---|---|---|
| F1 | Authored content not conserved | authored-content-conserved, mid-parse-upgrade-conserves-content, definition-timing-confluence, attribute-connect-order-commutes, slotted-element-round-trip-fidelity | Full |
| F2 | Render not idempotent | reconnect-render-fixed-point, rendered-output-rerender-fixed-point, post-capture-changes-survive-rerender, live-form-state-survives-render, failed-connect-recovery-keeps-current-content, direct-render-is-idempotent | Full (over) |
| F3 | Two meanings of `example` | attribute-value-stays-inert, example-text-matches-attribute | Full |
| F4 | Logger gates rendering | shared-debug-storage-cannot-block-render | Full |
| F5 | Silent registration collisions | exported-class-matches-registry | Partial (finding 11) |
| F6 | FOUCE guard hides page | example-page-always-revealed, script-delivery-recovers-after-faults | Full |
| F7 | Observer lifecycle | one-observer-iff-connected, removed-instances-are-reclaimable | Full |
| F8 | Build and packaging | build-emits-complete-artifact-set, published-types-resolve, package-exports-resolve-and-load, consumer-install-runtime-deps, every-format-defines-element | Full, except the `publicDir` bullet (no property; `_public/_headers` only sets noindex, so negligible) |
| S1 | Double import safe | exported-class-matches-registry | Full |
| S2 | First registration wins silently | exported-class-matches-registry | Partial |
| S3 | Attributes are source of truth | property-write-survives-upgrade, example-text-matches-attribute | Full |
| S4 | Works with property assignment | property-write-survives-upgrade | Full |
| S5 | Authored children captured | authored-content-conserved, definition-timing-confluence, mid-parse-upgrade-conserves-content | Full |
| S6 | Early return is enough | attribute-connect-order-commutes | Full |
| S7 | Update in place | example-text-matches-attribute, live-form-state-survives-render | Partial (finding 9) |
| S8 | Missing handler skipped; still re-renders | none | NONE. Base class behavior, unreachable in md-input (its one reflected attribute has a handler). A doc contradiction, not worth a property |
| S9 | `create` sets both TAGs | event-namespace-agreement | Full |
| S10 | ESM and CJS | every-format-defines-element | Full |
| S11 | ESM with `.d.ts` | published-types-resolve, build-emits-complete-artifact-set | Full |
| S12 | Right format picked, `./min/*` | package-exports-resolve-and-load | Full |
| S13 | Deps installed transitively | consumer-install-runtime-deps | Full |
| S14 | `innerHTML +=` recaptures | rendered-output-rerender-fixed-point | Full |
| L1 | Base class calls `render` | shared-debug-storage-cannot-block-render, renders-under-trusted-types | Full |
| L2 | Timeout reveals page | example-page-always-revealed | Full |
| L3 | No JS reveals page | example-page-always-revealed | Partial: scripting-disabled `<noscript>` path is not exercised (acceptable, browser behavior) |
| L4 | Hidden until defined | script-delivery-recovers-after-faults | Partial: only the "visible after recovery" half (finding 8) |
| L5 | `npm version` releases fully | release-tag-implies-published-version | Partial: checks tag implies package, not that a release can complete; its evidence notes `preversion` currently fails, so the `Sometimes` "published and pushed" cannot fire |
| L6 | Upgrade is asynchronous | none | NONE. A test-authoring rationale in ADR-008, not product behavior. No property needed |

Findings added during property discovery:

| Finding | Covering slug |
|---|---|
| `DEBUG` value stops rendering | shared-debug-storage-cannot-block-render |
| CJS build fails in browser | every-format-defines-element |
| Shadowed property outlives definition | property-write-survives-upgrade |
| Slotted children take effect twice | slotted-child-activates-once |
| Reparse changes inert children | captured-content-reparse-adds-no-active-nodes |
| Quadratic growth | rendered-output-rerender-fixed-point |
| Failed render keeps stale snapshot | failed-connect-recovery-keeps-current-content |
| Markup breaks under `<p>` | rendered-markup-html-round-trip |
| Release pushes before build | release-tag-implies-published-version |
| Test exit code is not evidence | green-test-run-means-assertions-ran, test-suite-rejects-broken-component |

All ten are covered.

## Is 38 too many

Yes, as a workload plan.

| Change | Count |
|---|---|
| Start | 38 |
| reconnect into post-capture (finding 2) | 37 |
| fidelity into captured-reparse (finding 3) | 36 |
| attribute-connect-order into authored-content (finding 4) | 35 |
| instance-isolation into example-text (finding 5) | 34 |
| direct-render into authored-content (finding 5) | 33 |
| slotted-load-order into definition-timing (finding 6) | 32 |
| exports into every-format (finding 7) | 31 |
| Move 7 remaining build/release/tooling entries to a CI list | 24 |

Optional further cuts: `event-namespace-agreement` into
`exported-class-matches-registry`, and
`demo-preserves-origin-debug-setting` to the CI list, giving 22. That is
still above the skill's floor of 15.

## Passes

- Every F1-F8 area and all ten discovery-time findings have a property.
- Every evidence-backed High risk (content loss, self-capture, injection,
  logger gating) has a High property.
- Safety, liveness and reachability are all present; the liveness share
  suits a component with no background work.
- All three host-environment conditions the analysis names that the
  injector cannot create (blocked storage, foreign or duplicate
  definition, Trusted Types) have a property and a topology page.
- The delivery-fault properties map onto the `assets` container, and the
  topology's `eventually_page_revealed` matches the liveness pair.
- Features that do not exist (value, form, toolbar) are not padded with
  vacuous properties; only one reachability goal stands in for them.
- 38 catalog headings, matching the summary count.

## Uncertainties

- The frontmatter commit is the one the task brief specifies. The catalog
  and analysis name `73a30d8`, which is the current `HEAD`.
- The dominance argument in finding 2 is by reading the two invariants
  and the catalog's observed behavior; it was not run.
- Whether re-entrancy can corrupt content (finding 13) was not run.
- Whether merged assertions lose useful triage separation depends on how
  the owner reads reports; merging can keep distinct messages.
- Whether CSS-behavior properties are acceptable under the user's "no
  tests that check CSS" rule (finding 8) needs the owner.
- Priorities assume the scaffold mechanism survives, which the catalog
  marks `(needs human input)`. If it is rewritten, about half the set
  changes value and this balance assessment with it.
