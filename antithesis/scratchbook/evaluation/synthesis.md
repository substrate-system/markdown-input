---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Evaluation Synthesis

Four lenses evaluated the 38-property catalog as it stood after
discovery and open-question investigation:

| Lens | File | Headline |
|---|---|---|
| Antithesis fit | `antithesis-fit.md` | Keep 7 in an Antithesis run, move 23 to property-based or unit tests, move 8 to CI |
| Coverage balance | `coverage-balance.md` | Named risks are covered; the set is too large and overlaps (about 8 root causes behind about 30 failures) |
| Implementability | `implementability.md` | 21 ready, 14 need a topology or template change, 2 need a SUT change, 1 impractical |
| Wildcard | `wildcard.md` | The catalog is largely a defect list for scaffold code; the most durable property was missing |

Finding ids below are the lenses' own (F = fit, C = coverage balance,
I = implementability, W = wildcard). Each finding is categorized as a
**Refinement** (applied), a **Gap** (filled by targeted discovery) or a
**Bias** (left for the owner). Biases are at the end and are the part
of this file that needs a human.

## Refinements (applied)

Every refinement is recorded per property in an
`## Evaluation refinements (2026-12-23)` section of the evidence file,
and the catalog entry was changed to match.

### Catalog-wide

| # | Finding | Action taken |
|---|---|---|
| R1 | F2, I2: the label "Needs delivery-fault timing" credits the fault injector for what the server controls. Every timing violation was forced by a chosen split offset or delay; network faults mostly stall. | Label renamed "Needs controlled delivery timing" in all entries and in the topology. The catalog legend says the `assets` server draws offset, pause and failure mode from the SDK random source. |
| R2 | F1: Chromium fetched the script once across four navigations, so delivery variation stops after the first load. | Topology requires `Cache-Control: no-store`. Entries that depend on repeated loads say so. |
| R3 | F3, I2: "script failed", "truncated" and "stylesheet missing" states need server error, reset and truncation modes. | Added to `assets` in the topology; `example-page-always-revealed`, `script-delivery-recovers-after-faults` and `live-form-state-survives-render` name them. |
| R4 | F4, I7.7: `Always` checks after load false-fail when the script never loaded or the document was cut off. | `definition-timing-confluence` and `mid-parse-upgrade-conserves-content` are gated on an end-of-document sentinel, a finished response and a defined element. Topology has an "Oracle guards" section. |
| R5 | I1: the sandboxed blocked-storage page never defined the element (CORS from origin `null`). | Topology requires a CORS header or an inlined bundle; `shared-debug-storage-cannot-block-render` and `lifecycle-outcomes-reached` say so. |
| R6 | I3, I4, I5, I8: missing driver operations, pages, commands and image contents; `finally_no_leaks` had nothing to inspect. | Topology rewritten: operation list extended, pages added (per format, slotted component, stylesheet missing, wrapped editor, reclaim), `finally_no_leaks` replaced by in-driver checks, image contents listed. |
| R7 | I6: SUT-side assertions need an instrumented build, which contradicts "the shipped file as it is"; a dynamic bridge may leave unfired anchors undeclared. | Topology separates shipped and instrumented builds per page and requires one literal SDK call per message. Entries mark SUT-side anchors that need a flag or marker. Whether the JavaScript SDK catalogs by call site stays an open question (no docs available). |
| R8 | I7.1, I7.2: live-document clones re-fire `img onerror`; `isEqualNode` is false for split text nodes and blind to `template` content. | Snapshot oracles in `slotted-element-round-trip-fidelity`, `attribute-value-stays-inert`, `captured-content-reparse-adds-no-active-nodes` and `slotted-child-activates-once` changed to inert-document copies, normalized comparison and settled loads. |
| R9 | I7.6, C2: one defect would report under several exact-HTML messages. | `reconnect-render-fixed-point`, `post-capture-changes-survive-rerender` and `rendered-output-rerender-fixed-point` are each gated on their own precondition. |
| R10 | W6: priorities mixed "severe if supported" with "severe and supported". | One rule stated in the catalog: priority is severity weighed against how narrow the trigger is, assuming the usage is supported. Five rationales that had been lowered for undecided support or scaffold status were reworded to that rule (`attribute-connect-order-commutes`, `slotted-child-activates-once`, `instance-update-isolation`, `renders-under-trusted-types`, `green-test-run-means-assertions-ran`). No priority level was changed; see bias B4. |
| R11 | W1: no entry says whether it describes the product or the scaffold. | Overview table has an "Applies to" column (scaffold, any implementation, package, demo, tooling) and a "Fit lens suggests" column. |
| R12 | W2: the catalog claimed its invariants were phrased to survive a different implementation. | Claim removed. The Assumptions section now says the scaffold-marked properties name present structure. |
| R13 | W9: engine questions that were cheap to close. | `captured-content-reparse-adds-no-active-nodes` now records the WebKit reproduction; for `mid-parse-upgrade-conserves-content` the wildcard run did not reach the risky state in WebKit, and the later gap-fill run (G2) did and reproduced the loss. Both stay partial (Firefox not run). |

### Property-specific

| Property | Finding | Action taken |
|---|---|---|
| `one-observer-iff-connected` | W2, I7.4: "exactly one observer" is not a user concern, and a `DOMParser` element is connected but never upgraded | Restated as "none after disconnect, no growth while connected"; message changed to "md-input observers never outlive or outnumber the connection"; count scoped to upgraded elements, in any document |
| `slotted-element-round-trip-fidelity` | W2, W3, F13 | List-item clause dropped from the property; relabelled "Operation sequences only"; new open question on whether children may be relocated |
| `captured-content-reparse-adds-no-active-nodes` | C3, I7.1 | SUT-side `Always` "captured child survives re-serialization unchanged" withdrawn as a duplicate oracle that also perturbs the page |
| `slotted-child-activates-once` | W3 | New open question: relocation of an active child connects it twice, so must children stay in place? |
| `property-write-survives-upgrade` | F8, I7.9 | Relabelled "Needs controlled delivery timing"; mirror check limited to elements of this class |
| `example-page-always-revealed` | I7.5, I4, F4 | Oracle changed from computed opacity at a deadline from navigation to removal of the `reduce-fouce` class, timed by a reveal timestamp relative to script start; checked by a driver while faults are active |
| `removed-instances-are-reclaimable` | I7.3 | Children make no network requests or loads settle first; `div` twin; dedicated page |
| `release-tag-implies-published-version` | I4, F10, W7 | Marked not runnable in the planned topology; anchors unreachable today; entry states the disagreement with ADR-007 |
| `renders-under-trusted-types` | W7 | Entry states the disagreement with ADR-003 |
| `green-test-run-means-assertions-ran` | I4 | Needs synthetic test bundles; without them the check is vacuous |
| `authored-content-conserved` | I6, W2 | SUT-side check needs a has-rendered flag; new open question on restating over the value if children are consumed |
| `lifecycle-outcomes-reached` | I6, I1 | Anchors need the instrumented build; blocked-storage page fixed |
| `every-format-defines-element`, `consumer-install-runtime-deps`, `slotted-component-load-order`, `demo-preserves-origin-debug-setting`, `test-suite-rejects-broken-component` | I4, I8 | Each entry names the page, fixture or image content it needs |

`property-relationships.md` was corrected: the note that a node-moving
implementation would satisfy all five boundary properties was disproved
by W3; `post-capture-changes-survive-rerender` dominates
`reconnect-render-fixed-point` as a raw check (C2), which is why they
are now gated; `rendered-markup-html-round-trip` had no cluster (C15)
and now sits in a new "Light DOM rendering (ADR-003)" cluster; a
"Conflicts" and a "Merge candidates" section were added.

## Gaps (filled by targeted discovery)

Each gap was given to a targeted discovery agent with the gap
description, the SUT analysis, the topology, the catalog and the
existing-assertions scan. Results were merged into the catalog and the
relationships file.

| # | Gap | Source | Result |
|---|---|---|---|
| G1 | No property concerns the value a user sees and submits; every content property was stated over scaffold DOM | W4, W2 | New property `wrapped-editor-matches-bare-twin` (High, violated). 27 of 60 random sequences diverged in Chromium and in WebKit; 0 of 60 for a `div` against `div` control. A move reverts value and form data; a late definition turns typed text into `defaultValue`; some host edits submit two entries or none |
| G2 | Nothing performs host operations while the HTML containing the element is still streaming | F7 (U1 in the file), called the largest miss | New property `host-operations-during-streaming-conserve-content` (High, violated in Chromium and WebKit). Two losses need an operation during streaming: a move while a child is half received, and one move between children that arms a loss at any later move. 61 of 800 random schedules had a loss only such an operation produced |
| G3 | Browser-restored form state before a late upgrade was never tried | W8 | Folded into `live-form-state-survives-render` with a new `Sometimes` anchor. Restored values were lost after back navigation in WebKit (any module script tried) and Chromium (`async` script). Reload restores nothing, so it cannot exercise this |
| G4 | In-place update after typing only incidentally checked | C9 | Folded into `live-form-state-survives-render`: setting `example` after typing kept values, focus and node identity (satisfied); anchor added |
| G5 | Document adoption appears in no property | C10 | Added to the operation lists of `post-capture-changes-survive-rerender` (an added item is lost on adoption), `reconnect-render-fixed-point` and `one-observer-iff-connected` (satisfied under adoption) |
| G6 | No content check covers a child that moves its host during render | C13 | Added to the generator of `authored-content-conserved` (satisfied for fully parsed or built elements); the lossy streaming variant belongs to G2 |
| G7 | Foreign definition first had only a `Reachable`; a throwing foreign constructor and differing versions on one page were unmodeled | C11, W8 | `exported-class-matches-registry` extended with `Always` "md-input import under a foreign definition is inert" and `Reachable` "md-input older build registered ahead of a newer build". Still satisfied. A 200 ms delay on either file flips which build wins; an older winner silently accepts newer-API writes |

Not filled: C8, that nothing asserts an undefined `md-input` is hidden
(claim L4). That would be a check on CSS, so it is raised as bias B7
and no property was added.

The topology was updated for the pages and fixtures these need
(wrapped editor, restored state, version skew, host operations between
chunks).

## Biases (need the owner)

These are orientation questions the evaluation can describe but not
settle. Nothing was changed on their account.

### B1. Most of the catalog describes code that may be about to go

- Evidence: W1 groups the 22 violated component properties under nine
  code causes, seven of them in `src/index.ts:46-108`. 32 of 38
  properties were "Violated", which W1 reads as selection by symptom.
  An `Always` that fails on the first trivial input gives a search
  nothing to find, and hides other defects behind the same message.
- The repo itself points both ways: the README says the package is a
  markdown editor built on `markdown-area`; the code is a template
  scaffold that imports none of its declared dependencies.
- Judgment needed: is the scaffold kept or replaced? If replaced, the
  eight `scaffold` properties are moot, and the `any implementation`
  ones should be re-read against the new design before any are
  implemented.

### B2. Antithesis may be the wrong tool for most of these

- Evidence: the fit lens keeps 7 of 38 in an Antithesis run. 20 need
  only synchronous, repeatable operation sequences, which
  property-based tests with shrinking handle better; hegel is already
  in `devDependencies` and `WIP.md` mentions generating a property
  list with it. 8 are fixed-input checks for CI. W5 adds that the
  sibling package `markdown-area` already documents a
  `bombadil browser test` run.
- The coverage lens independently finds the set too large: about 31
  after merges, about 24 once build, release and tooling checks leave.
  The proposed merges are listed in `property-relationships.md`.
- Judgment needed: which runner gets which properties, and whether to
  apply the merges. The catalog's "Fit lens suggests" column is the
  lens's proposal, not a decision.

### B3. Four of fifteen High properties are packaging and tooling

- Evidence: C7. `build-emits-complete-artifact-set`,
  `every-format-defines-element`, `consumer-install-runtime-deps` and
  `green-test-run-means-assertions-ran` are High, against three High
  properties that depend on delivery timing. They are High because
  they block every consumer or every CI run today, not because a
  timing-exploring tool helps.
- Judgment needed: are the demo, the test runner, the release process
  and the build machinery in scope at all (W decision 6)?

### B4. Priority and support are entangled

- Evidence: W6. After R10 the catalog uses one rule, but several High
  entries (`live-form-state-survives-render`,
  `definition-timing-confluence`, `reconnect-render-fixed-point`,
  `attribute-value-stays-inert`, `property-write-survives-upgrade`)
  rest on usages whose support is an open question.
- Judgment needed: answer the support questions, or accept a rule such
  as "undecided support caps at Medium".

### B5. Two properties disagree with recorded decisions

- `release-tag-implies-published-version` against ADR-007 (tag and
  push before build is the documented order).
- `renders-under-trusted-types` against ADR-003 (render by assigning
  `innerHTML`).
- Judgment needed: is each ADR's trade-off accepted, in which case the
  property should be dropped, or is the property the wanted behavior?

### B6. An entry that is expected to fail

- `editing-surface-is-reachable` is a `Sometimes` that cannot fire
  until an editing surface exists. It is the only property that
  notices the README's headline claim is unmet.
- Judgment needed: keep it as a standing reminder, or add it when the
  editor lands.

### B7. Checks that read styling

- Evidence: C8. Nothing asserts that an undefined `md-input` is hidden
  (claim L4 in `sut-analysis.md`), and
  `script-delivery-recovers-after-faults` says "visible". Both would
  be checks on CSS. No property was added for L4.
- Judgment needed: whether style-dependent checks are wanted at all.

### The six owner decisions

W reduced 55 of the 60 per-property open questions to six decisions
(slugs per decision are in `wildcard.md`). In the order to ask them:

1. Is the capture, render and `example` scaffold kept, or replaced by
   a wrapper around `markdown-area`?
2. What may go between the tags: markdown text, a fallback textarea,
   arbitrary elements, active components, nested `md-input`?
3. Which host operations and load modes are supported: early or
   mid-parse definition, move, clone and reparse, prerendered markup,
   property writes before upgrade, placement in `<p>`, import in Node?
4. Which hostile environments are supported: Trusted Types, sandboxed
   frames?
5. What is the package contract: which formats, which TypeScript
   modes, and does shipped code contain the debug logger?
6. Is anything other than the component and its package in scope: the
   demo, the test runner, the release process, the build machinery?

## Not acted on

- C12 (liveness is under-represented): the lens itself concludes two
  liveness properties is right for a component with no background
  work.
- C14 (`event-namespace-agreement` and
  `demo-preserves-origin-debug-setting` are low value): recorded as
  merge candidates under B2.
- Disagreement between lenses on connection resets under faults (fit
  treats them as possible, implementability assumes stalls only):
  left as an open question in the topology.

## Second evaluation pass

Not run, and this is a judgment call that the owner may want to
revisit. Gap filling added two properties (G1, G2) and extended six
existing ones (`live-form-state-survives-render`,
`post-capture-changes-survive-rerender`,
`reconnect-render-fixed-point`, `one-observer-iff-connected`,
`authored-content-conserved`, `exported-class-matches-registry`). The
skill exempts additions of one to three properties in existing
categories. G2 sits in an existing category. G1 does not: the catalog
gained a category, "Editing and the submitted value", which also took
`editing-surface-is-reachable` from the guards. A second pass was
still skipped because neither new property introduces a new mechanism;
both combine mechanisms the lenses already examined, and the wildcard
lens itself proposed G1 and its oracle. The two new properties were not assessed by the fit lens,
and the catalog overview marks them "not evaluated" in that column.

After refinements and gap filling the catalog has 40 properties: 17
High, 16 Medium, 7 Low; 34 violated today, 5 satisfied, 1 not reached.
