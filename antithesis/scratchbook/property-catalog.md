---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Property Catalog: `<md-input>`

## Summary

40 properties for `@substrate-system/markdown-input`, in 8
categories. The slug in each heading is the property's ID, and its
evidence file is `properties/{slug}.md`.

How to read an entry:

- **Observed today** records what the analysis saw on the current
  code, in headless Chromium or Node against a throwaway build. Most
  properties are violated today. That is a statement about the
  scaffold, and nothing in this catalog fixes it.
- **Priority** is severity weighed against how narrow the trigger is,
  assuming the usage is supported. Whether it is supported is often
  undecided; that is carried by the entry's Open Questions, not by its
  priority.
- **Antithesis Angle** starts with one of three labels. "Needs
  controlled delivery timing" means the outcome depends on when the
  script, stylesheet or HTML chunks reach the browser. The `assets`
  server chooses the split offset, pause and failure mode from the
  SDK's random source; network faults only add jitter. "Operation
  sequences only" means a random sequence of DOM operations finds it
  and delivery timing adds nothing. "Deterministic check" means one
  fixed check per build decides it.
- **Invariant** names each assertion with its type and its exact,
  unique message. No assertion exists in the codebase yet (see
  `existing-assertions.md`), so every one is to be added. An assertion
  marked SUT-side needs an instrumented build.
- **Open Questions** are tagged `(needs human input)` when the repo's
  code and docs do not answer them, and `(partial: ...)` when
  investigation got part of the way. Each tag is backed by an
  Investigation Log or an Evaluation refinements entry in the evidence
  file.

Two overview columns come from the evaluation (`evaluation/`), and are
advice, not decisions:

- **Applies to** says what the property is about: `scaffold` (the
  present capture, render and `example` code), `any implementation`
  (would still be asked of a rewritten component), `package`, `demo`
  or `tooling`.
- **Fit lens suggests** is where the Antithesis-fit evaluation would
  run the check: in an Antithesis run, as a property-based or unit
  test (hegel is already a dev dependency), or as a CI check.

Headings use `--` where the upstream catalog format shows a dash.

## Overview

| Property | Type | Priority | Observed today | Explored by | Applies to | Fit lens suggests | Open questions |
|---|---|---|---|---|---|---|---|
| **Authored content and load timing** | | | | | | | |
| `definition-timing-confluence` | Safety | High | Violated | delivery timing | any implementation | Antithesis | 1 |
| `mid-parse-upgrade-conserves-content` | Safety | High | Violated | delivery timing | any implementation | Antithesis | 1 |
| `host-operations-during-streaming-conserve-content` | Safety | High | Violated | delivery timing | any implementation | not evaluated | 3 |
| `authored-content-conserved` | Safety | High | Violated | sequences | any implementation | property-based test | 3 |
| `slotted-component-load-order` | Safety | Medium | Violated | delivery timing | any implementation | Antithesis | 2 |
| `attribute-connect-order-commutes` | Safety | Medium | Violated | sequences | scaffold | property-based test | 1 |
| `lifecycle-outcomes-reached` | Reachability | Medium | Satisfied | delivery timing | scaffold | Antithesis | 1 |
| **Editing and the submitted value** | | | | | | | |
| `wrapped-editor-matches-bare-twin` | Safety | High | Violated | delivery timing | any implementation | not evaluated | 3 |
| `editing-surface-is-reachable` | Reachability | Medium | Not reached | sequences | any implementation | property-based test | 2 |
| **Re-render and idempotency** | | | | | | | |
| `reconnect-render-fixed-point` | Safety | High | Violated | sequences | any implementation | property-based test | 2 |
| `rendered-output-rerender-fixed-point` | Safety | High | Violated | sequences | any implementation | property-based test | 2 |
| `post-capture-changes-survive-rerender` | Safety | High | Violated | sequences | any implementation | Antithesis | 1 |
| `live-form-state-survives-render` | Safety | High | Violated | delivery timing | any implementation | Antithesis | 1 |
| `failed-connect-recovery-keeps-current-content` | Safety | Medium | Violated | sequences | scaffold | property-based test | 2 |
| `direct-render-is-idempotent` | Safety | Low | Violated | sequences | scaffold | property-based test | 1 |
| `rendered-markup-html-round-trip` | Safety | Medium | Violated | deterministic | any implementation | property-based test | 2 |
| **The serialization boundary and the `example` value** | | | | | | | |
| `attribute-value-stays-inert` | Safety | High | Violated | sequences | scaffold | property-based test | 2 |
| `captured-content-reparse-adds-no-active-nodes` | Safety | High | Violated | sequences | any implementation | property-based test | 2 |
| `slotted-element-round-trip-fidelity` | Safety | Medium | Violated | sequences | any implementation | property-based test | 3 |
| `slotted-child-activates-once` | Safety | Medium | Violated | sequences | any implementation | property-based test | 2 |
| `example-text-matches-attribute` | Safety | Medium | Violated | sequences | scaffold | property-based test | 2 |
| `property-write-survives-upgrade` | Safety | High | Violated | delivery timing | any implementation | Antithesis | 2 |
| `instance-update-isolation` | Safety | Low | Violated | sequences | scaffold | property-based test | 2 |
| **Host environment, reveal and registration** | | | | | | | |
| `shared-debug-storage-cannot-block-render` | Safety | High | Violated | sequences | any implementation | property-based test | 2 |
| `renders-under-trusted-types` | Safety | Medium | Violated | deterministic | any implementation | property-based test | 2 |
| `example-page-always-revealed` | Liveness | Medium | Violated | delivery timing | demo | property-based test | 2 |
| `script-delivery-recovers-after-faults` | Liveness | Medium | Satisfied | delivery timing | any implementation | property-based test | 2 |
| `demo-preserves-origin-debug-setting` | Safety | Low | Violated | deterministic | demo | property-based test | 2 |
| `one-observer-iff-connected` | Safety | Medium | Violated | sequences | scaffold | property-based test | 2 |
| `exported-class-matches-registry` | Safety | Low | Satisfied | sequences | any implementation | property-based test | 1 |
| **Build, package and release** | | | | | | | |
| `build-emits-complete-artifact-set` | Safety | High | Violated | deterministic | package | CI check | 1 |
| `package-exports-resolve-and-load` | Safety | Medium | Violated | deterministic | package | CI check | 0 |
| `every-format-defines-element` | Safety | High | Violated | deterministic | package | CI check | 2 |
| `consumer-install-runtime-deps` | Safety | High | Violated | deterministic | package | CI check | 2 |
| `published-types-resolve` | Safety | Medium | Violated | deterministic | package | CI check | 1 |
| `release-tag-implies-published-version` | Safety | Low | Violated | delivery timing | tooling | CI check | 4 |
| **Test tooling** | | | | | | | |
| `green-test-run-means-assertions-ran` | Safety | High | Violated | sequences | tooling | CI check | 0 |
| `test-suite-rejects-broken-component` | Safety | Medium | Violated | deterministic | tooling | CI check | 2 |
| **Guards for functionality not yet built** | | | | | | | |
| `event-namespace-agreement` | Safety | Low | Satisfied | sequences | any implementation | property-based test | 1 |
| `removed-instances-are-reclaimable` | Safety | Low | Satisfied | sequences | any implementation | property-based test | 1 |

Totals: 17 High, 16 Medium, 7 Low.
36 safety, 2 liveness, 2 reachability.
34 violated today, 5 satisfied, 1 not reached.
11 depend on delivery timing, 20 need only operation
sequences, 9 are deterministic checks.
22 apply to any implementation, 8 to the scaffold,
5 to the package, 2 to the demo, 3 to tooling.
The fit lens would run 7 in Antithesis, 23 as property-based
or unit tests, and 8 in CI. 2 were added after the
evaluation and were not assessed by it.

## Assumptions

- Moving, cloning and reparsing a rendered element, building children
  with DOM APIs, nesting instances, and loading more than one copy of
  the module are treated as things a host page may legitimately do.
  Many open questions ask the owner to confirm or narrow this.
- Chromium was exercised throughout. WebKit was run for a few
  properties, named in their entries. Firefox was not run.
- "Rendered" is always checked as the component's template existing
  inside the element, never as the element matching `:defined`.
- Workload pages are served over HTTP. On `about:blank`, storage
  access throws and the component never renders, which would make
  most properties pass vacuously.
- Assertion types are written SDK-neutrally (`Always`, `Sometimes`,
  `Reachable`, `Unreachable`, `AlwaysOrUnreachable`).
- The properties marked `scaffold` name the present structure (list
  items, a template paragraph, the `example` attribute). They are not
  written to survive a different implementation.

## Open Questions

Catalog-wide questions. Per-property questions are under each entry.
The wildcard evaluation reduced 55 of the 60 per-property questions
that existed at the time to six owner decisions; they are listed in
`evaluation/synthesis.md`. Questions added since then fall under the
same six.

- Is the capture-and-render scaffold (`#slotted`, `innerHTML` render,
  `handleChange_example`) kept, or replaced by a wrapper around
  `markdown-area`? The README describes a markdown editor built on
  markdown-area and the code does not implement one. This one answer
  settles or reshapes about twenty per-property questions.
  `(needs human input)`
- What may go between the tags: markdown text, a fallback textarea,
  arbitrary elements, active components, nested `md-input`?
  `(needs human input)`
- Are the deterministic packaging and tooling properties wanted in an
  Antithesis run, or should they move to CI? They are cheap to check
  either way and gain nothing from timing exploration.
  `(needs human input)`
- Should the operation-sequence properties be written as
  property-based tests instead? They are synchronous and repeatable,
  and shrinking would give smaller counterexamples.
  `(needs human input)`
- Should Firefox be part of the test environment? Several entries
  carry a `(partial: ...)` question about engines.
  `(needs human input)`

## Authored content and load timing

What happens to the content a page author puts inside `<md-input>`, and how that depends on when the element is defined relative to HTML parsing. Capture reads element children once, at whatever moment `connectedCallback` fires (`src/index.ts:52-56`). Here the order in which bytes reach the browser decides the outcome, so this is the category where a tool that explores timing has the most to add.

### definition-timing-confluence -- DOM is independent of definition timing

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- the same markup gives different content depending on script arrival |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | For fixed markup, the DOM under `<md-input>` after load is the same whether the definition ran before the tag was parsed, while its children arrived, or after parsing. |
| **Invariant** | `Always` "md-input DOM is independent of definition timing" (workload, against the deferred-module reference). `Sometimes` (in page, at definition): "md-input was defined while the document was still parsing", "md-input defined before its tag was parsed", "md-input defined while its children were being parsed", "md-input defined after parsing finished". The order anchors are computed from the server split offset and from whether an end sentinel after the closing tag existed at definition. The `Always` is checked only once that sentinel is present, the response has finished and the element is defined. `Always` for confluence; `Sometimes` proves each order was explored. |
| **Antithesis Angle** | Needs controlled delivery timing. Chunked HTML with pauses and delayed scripts, using async module, injected script or `import()`. The deferred form alone never varies the order. Responses must be `no-store`, or later loads come from cache. |
| **Why It Matters** | Children can land outside the list, and a later move of a partly captured element removes them permanently. |

**Open Questions:**

- Is definition before or during parsing a supported deployment? `(needs human input)`

### mid-parse-upgrade-conserves-content -- Upgrade during parsing destroys no content

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- silent, permanent loss reachable with the shipped file |
| **Observed today** | Violated -- ran in headless Chromium and WebKit |
| **Property** | Every authored element child of `<md-input>` in the served HTML, with all its text, is present somewhere in the document after load, however the response was chunked and whenever the definition arrived. |
| **Invariant** | `Always` "no authored md-input text is destroyed by upgrade during parsing" (workload, after load) -- every token placed inside an element child is in the body text (bare text belongs to authored-content-conserved, and no authored `<p>` is combined with `example`); checked only when an end sentinel is present and the response has finished. `Sometimes` "md-input rendered while the parser may hold an open child" (SUT-side, `connectedCallback` before `super`; the workload tightens it with the server split offset, since it is also true for a split between children). `Always` for the loss; `Sometimes` confirms the risky state occurred. |
| **Antithesis Angle** | Needs controlled delivery timing. Flush HTML in chunks at random byte offsets, splitting inside a child, while the definition loads by async module, `import()` or injected script. |
| **Why It Matters** | The rest of a child still being parsed goes into a detached node and vanishes without a page error. |

**Open Questions:**

- Does the same detachment happen in Firefox? `(partial: confirmed in Chromium and WebKit; Firefox not run)`

### host-operations-during-streaming-conserve-content -- Host operations during streaming conserve content

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- silent, permanent loss that neither the after-load operation driver nor the static delivery driver can produce |
| **Observed today** | Violated -- ran in headless Chromium and WebKit; with the definition in place before the tag, a move while a child was half parsed lost the rest of that child |
| **Property** | Every authored element child of an `<md-input>` in the served HTML, with all its text, is still inside that element after the response finishes, whatever host operations ran on the element while it was being parsed. |
| **Invariant** | `Always` "md-input keeps every streamed child through host operations" (workload; tokens inside element children, searched in the original element since a clone hides a loss; sentinel present, response finished, definition not inside an open child, no authored `<p>` combined with `example`). `Sometimes` (workload, from sent offset): "md-input was reconnected while one of its children was half parsed", "md-input host operation ran after upgrade and before its end tag was sent", "a slotted child moved md-input while the parser was inside that child". `Always` for the loss; `Sometimes` proves the interleavings. |
| **Antithesis Angle** | Needs controlled delivery timing. Choose split offsets, definition offset, and moves, re-appends, clones, `example` writes and typing between chunks. Include one move during streaming and another after load, and a slotted child that moves its host. Compare with a never-defined control. |
| **Why It Matters** | A layout script or portal that moves an input on a streamed page truncates its content without an error, or arms a loss that appears at a later, unrelated move. |

**Open Questions:**

- Is defining `md-input` before or during parsing a supported deployment? `(needs human input)`
- Is moving an element before it is fully parsed a supported host operation? `(needs human input)`
- Does Firefox behave the same? `(partial: violated in Chromium and WebKit; Firefox not observed)`

### authored-content-conserved -- Authored content is conserved

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- loses user content with no timing or fault needed |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | After first render of a fully parsed or built element, every authored element and non-whitespace text node is present exactly once, in authored order, with text unchanged. |
| **Invariant** | `Always` "md-input: every authored node appears exactly once after render" (workload, after render) -- tokens. `Always` "md-input: capture leaves no authored text behind" (SUT-side, first capture; needs a has-rendered flag, since the same branch also runs on an empty reconnect) -- no non-blank text child. `Always` fits: every render must conserve content. |
| **Antithesis Angle** | Operation sequences only. Random child lists mixing text, comments and elements, each tagged with a unique token, plus a custom-element child that moves or removes its host once on connect, then parsed, inserted or built detached. |
| **Why It Matters** | Bare text is the natural payload for a markdown input, and it disappears; an authored paragraph can also be overwritten. |

**Open Questions:**

- Is authored text meant to be the initial markdown value? `(needs human input)`
- Should comment nodes count as content? `(needs human input)`
- If children are consumed into a value, as `markdown-area` does with a fallback `<textarea>`, should this be restated over the value? `(needs human input)`

### slotted-component-load-order -- Slotted component output is independent of definition order

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- needs a custom-element child that is not idempotent across upgrades |
| **Observed today** | Violated -- ran in headless Chromium, with a synthetic child and with `markdown-area` 0.0.5 |
| **Property** | The DOM under `<md-input>` with a custom-element child is the same whether the definition of the child or of `md-input` runs first. |
| **Invariant** | `Always` "slotted custom element output is independent of definition order" (workload) -- element tree against a reference. `Sometimes` "a slotted component was defined before md-input" (workload). `Always` for equality; `Sometimes` confirms the risky order was explored. |
| **Antithesis Angle** | Needs controlled delivery timing. Two async script URLs whose arrival order varies, or is forced. Slot `markdown-area` with leading blank lines and also compare `value`. Needs a page with two independently fetched bundles; `markdown-area` has bare imports and must be bundled first. |
| **Why It Matters** | The child is constructed twice: self-rendered nodes can duplicate, and the declared dependency `markdown-area` loses a leading newline from its value. |

**Open Questions:**

- Must the component tolerate children that render into themselves? `(needs human input)`
- Will a rewrite keep the string round trip? `(needs human input)`

### attribute-connect-order-commutes -- Attribute and connect order commute

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- unrecoverable loss, but needs both the `example` attribute and an authored paragraph |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | Setting `example` before the element connects or after it gives the same DOM, and neither order rewrites an authored `<p>`. |
| **Invariant** | `Always` "example attribute ordering does not rewrite authored paragraphs" (workload). `Unreachable` "handleChange_example wrote to an authored paragraph" (SUT-side, in the handler; needs a rendered flag that does not exist). `Always` covers each order; `Unreachable` marks a write that must never happen. |
| **Antithesis Angle** | Operation sequences only. Parse or insert with the attribute, set then append, and append then set, each with an authored `<p>` child. |
| **Why It Matters** | An authored paragraph is overwritten by the attribute value before capture and cannot be recovered. |

**Open Questions:**

- Is an authored `<p>` child legitimate input? `(needs human input)`

### lifecycle-outcomes-reached -- Unusual lifecycle outcomes are reached

| | |
|---|---|
| **Type** | Reachability |
| **Priority** | Medium -- without these anchors other properties can pass untested |
| **Observed today** | Satisfied -- each outcome produced in headless Chromium; no anchor is instrumented |
| **Property** | The run visits each distinct first-connect, early-attribute and failed-render outcome. |
| **Invariant** | `Reachable`, SUT-side: "md-input first connect captured authored children", "md-input first connect captured no children", "md-input connected while the document was loading", "md-input connectedCallback ran on a detached element", "md-input example changed with no paragraph to write". Workload: "workload saw a defined md-input that did not render". The SUT-side anchors need an instrumented build. `Reachable` fits: each only needs to occur once. |
| **Antithesis Angle** | Needs controlled delivery timing. For the loading state; other outcomes need operation sequences, blocked storage, or a preceding custom element that removes the host during one `append`. The sandboxed blocked-storage page must inline the bundle or get a CORS header, or the element never defines. |
| **Why It Matters** | A passing run might otherwise have exercised only defining first and appending an empty element. |

**Open Questions:**

- Will the capture and render scaffold survive a rewrite? `(needs human input)`

## Editing and the submitted value

The value a user sees and a form submits. These are stated over the editor and not over the scaffold's DOM, so they are meant to survive a change of implementation.

### wrapped-editor-matches-bare-twin -- Wrapped editor matches bare twin

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- it checks the text a user sees and submits, and stays valid across a rewrite |
| **Observed today** | Violated -- ran in headless Chromium and WebKit; 27 of 60 random sequences diverged in each, and 0 of 60 for a `div` against `div` control |
| **Property** | After any sequence of host operations and typing, a `markdown-area` inside `<md-input>` has the same `value`, `defaultValue`, submitted entries and reset result as a twin inside a plain `<div>`. |
| **Invariant** | `Always` "wrapped markdown-area value equals its plain twin", "wrapped markdown-area defaultValue equals its plain twin" and "form around md-input submits the same entries as its plain twin" (workload, each settled step). `Sometimes` "a wrapped markdown-area holding unsaved text was moved with its md-input", "md-input was defined after its wrapped markdown-area was edited" and "a wrapped markdown-area and its twin were compared after a form reset" (workload). Guards: `AlwaysOrUnreachable` "md-input with its own name submits exactly one entry for that name" and "md-input upgraded from prerendered editor markup keeps the prerendered value" (workload). `Always` fits: twins must agree at every settled point. |
| **Antithesis Angle** | Needs controlled delivery timing. Define `md-input` late, or inside the editor's text while parsing. Moves, reinserts, `name` changes and pulling the editor out need only operation sequences. Compare after loads settle, never against a clone, and stop at the first difference. |
| **Why It Matters** | Moving the element silently submits old text. A late script makes form reset keep the typed text. Some host edits submit the field twice or not at all. |

**Open Questions:**

- Is slotting a `markdown-area` supported, or will `md-input` render its own editor (twin becomes a bare `markdown-area`)? `(needs human input)`
- What will `md-input` expose as `value` and `defaultValue`, and which element is form-associated? `(partial: markdown-area's API is documented; md-input states none)`
- Must an editor the host removed or took out stay out after a move? `(needs human input)`

### editing-surface-is-reachable -- A user can edit content by keyboard

| | |
|---|---|
| **Type** | Reachability |
| **Priority** | Medium -- tests the headline claim, expected unmet until the editor exists |
| **Observed today** | Not reached -- ran in headless Chromium: Tab did not enter the element and it holds no editable control. |
| **Property** | In at least one explored state, a keyboard user can focus inside a rendered `md-input`, type and change its content. |
| **Invariant** | `Sometimes` "keyboard input changed the content of an md-input" (workload, instance with no authored children) -- a typed random token appears in the component. `Sometimes` fits because one successful state is enough, and reaching `render` alone would pass today. |
| **Antithesis Angle** | Operation sequences only. Press Tab and type a random token as one step of the ordinary driver, reading control values as well as text. |
| **Why It Matters** | The README says this edits markdown, and no other property notices that nothing is editable. |

**Open Questions:**

- Should the catalog carry an entry expected to fail until the editor lands? `(needs human input)`
- What is the public value API? `(partial: markdown-area has value, form association, input/change; md-input API unstated)`

## Re-render and idempotency

What happens when an element is connected more than once, or when a new element is built from an old one's output. Every connect re-renders from strings captured at the first connect, and an empty capture cannot be told from no capture, so the component can capture its own output.

### reconnect-render-fixed-point -- Reconnect leaves the rendered DOM unchanged

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- moving an empty input, the demo default, visibly nests its own output |
| **Observed today** | Violated -- ran in headless Chromium; instances with an empty first capture nest once on the second connect, instances with authored element children serialize unchanged |
| **Property** | Connecting the same instance again, with no host mutation in between, leaves its `outerHTML` as it was after the first connect. |
| **Invariant** | `Always` "md-input reconnect of the same instance leaves its DOM unchanged" (workload, after each move) -- compare with the first snapshot; checked only when the host made no change since the last connect, so it isolates self-capture. `Reachable` "md-input reconnected with an empty capture" (SUT-side, `src/index.ts:52`; needs a has-rendered flag) -- search guidance. `Always` fits because every reconnect must preserve the DOM. |
| **Antithesis Angle** | Operation sequences only. Remove and re-append tracked instances, and adopt them into another document and back, with empty, text-only and element children; reset the snapshot after host mutations. |
| **Why It Matters** | Reordering a list or re-parenting an empty input shows a second placeholder inside a list item. |

**Open Questions:**

- Is moving an element a supported host operation? `(needs human input)`
- Should a reconnect re-render at all? `(needs human input)`

### rendered-output-rerender-fixed-point -- A rebuilt instance renders the same DOM

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- ordinary clone or `innerHTML +=` grows the page without bound |
| **Observed today** | Violated -- ran in headless Chromium; clone, reparse and upgrade of prerendered markup each added a template level or copy per generation |
| **Property** | A fresh instance built from a rendered element by cloning or parsing its serialization renders to the same output. |
| **Invariant** | `Always` "md-input rebuilt from its own output renders the same DOM" (workload). `Sometimes` "md-input was rebuilt from rendered output twice or more" (workload). `Unreachable` "md-input captured its own rendered template as authored content" (SUT-side, `src/index.ts:53`; needs a marker attribute that survives clone and reparse, so instrumented build only). `Always` "md-input subtree size stays bounded by authored content" (workload). Equality is gated on children that round-trip, or a `pre` child reports here too. `Always` fits because every rebuild must hold. |
| **Antithesis Angle** | Operation sequences only. Clone, reparse and ancestor `innerHTML +=` over several generations; upgrading prerendered markup is a further case. |
| **Why It Matters** | Every cycle adds a visible placeholder and a level of lists; repeated ancestor appends grow a list of inputs quadratically. |

**Open Questions:**

- Are clone, reparse and server-rendered upgrade supported? `(needs human input)`
- Exact serialization, or may the component rewrite wrapper markup? `(needs human input)`

### post-capture-changes-survive-rerender -- Changes made after capture survive a re-render

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- silent data loss and return of removed content |
| **Observed today** | Violated -- ran in headless Chromium; edits and additions were lost and a removed item came back after a move; an added item was also lost on adoption into another document (Chromium and WebKit) |
| **Property** | Moving or reconnecting the element leaves its content the same as just before the move. |
| **Invariant** | `Always` "md-input: moving the element does not change its content" (workload) -- `innerHTML` immediately before and after a move; gated on a non-empty first capture, and host edits never touch the component template. `Reachable` "md-input: re-render from a previously captured snapshot" (SUT-side, `connectedCallback` when `#slotted` is non-empty). `Always` fits because no move may alter content. |
| **Antithesis Angle** | Operation sequences only. Add, edit and remove content after the first render, then move the element, including adoption into a `DOMParser`, `createHTMLDocument` or iframe document and back. |
| **Why It Matters** | Host edits revert, and content the user asked to remove reappears after a sort or framework reorder. |

**Open Questions:**

- Is the captured snapshot meant to be authoritative? `(needs human input)`

### live-form-state-survives-render -- Live form state survives render

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- typed text can be silently replaced and submitted stale |
| **Observed today** | Violated -- ran in headless Chromium and WebKit; values reverted at late upgrade and on move, and browser-restored values were lost after back navigation (WebKit with any module script tried, Chromium with an `async` one); setting `example` after typing kept all state |
| **Property** | Each slotted form control keeps its `value`, `checked` and `selectedIndex`, whether typed or restored by the browser, across any component render or `example` change, including upgrade and reconnect. |
| **Invariant** | `Always` "md-input: slotted form control state is unchanged by a render" and "md-input upgrade keeps keyboard focus in slotted content" (workload). `Sometimes` "md-input: a control was edited before the element was defined", "user typed into md-input while its stylesheet was missing and its script was late", "browser-restored form values were present when md-input was defined" and "example was set on an md-input holding an edited form control" (workload). `Reachable` "md-input: connect found dirty form state about to be rendered over" (SUT-side, `connectedCallback`). `Always` fits: state must never be lost. |
| **Antithesis Angle** | Needs controlled delivery timing. Main route: edit controls, navigate away and back, with an `async` script (Chromium needs it), and compare values at definition with settled values. Typing before upgrade also needs a failed or unlinked stylesheet, since a slow one blocks rendering. Also move elements, and set `example`, after typing; those need no timing. |
| **Why It Matters** | A form submit can silently send the old text after the user typed something else. |

**Open Questions:**

- Are interactive controls expected as slotted children? `(needs human input)`

### failed-connect-recovery-keeps-current-content -- Recovery after a failed connect keeps current content

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- loses data, but needs a host where `innerHTML` throws and later recovers |
| **Observed today** | Violated -- ran in headless Chromium, with a patched setter and under enforced Trusted Types; a failure in `debug` before capture recovered correctly |
| **Property** | After a connect that failed in `render`, a later successful connect renders the children present at that time. |
| **Invariant** | `AlwaysOrUnreachable` "reconnect after a failed connect renders the current children" (workload). `Sometimes` "md-input rendered on reconnect after a failed first connect" (workload). `Reachable` "md-input render threw after capture" (SUT-side, rethrowing `catch` around `super.connectedCallback()`). `AlwaysOrUnreachable` fits because the failure path is optional but must be correct when taken. |
| **Antithesis Angle** | Operation sequences only. Make `innerHTML` throw, mutate children, clear the condition (a late `default` Trusted Types policy), then re-append. |
| **Why It Matters** | Children the host edited or added, on an element that never rendered, are replaced by stale copies. |

**Open Questions:**

- Is a host where `innerHTML` throws supported? `(needs human input)`
- Is `#slotted` a one-time snapshot by design, even after a failed connect? `(needs human input)`

### direct-render-is-idempotent -- Direct render calls keep authored content

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- requires calling `render()` directly, which may not be supported |
| **Observed today** | Violated -- ran in headless Chromium; `render()` before first connect destroyed the authored child, repeated calls after connect were stable |
| **Property** | Calling `render()` any number of times at any lifecycle point gives the same DOM as connecting alone and keeps authored element children. |
| **Invariant** | `AlwaysOrUnreachable` "md-input direct render keeps authored elements" (workload, checked once connected) -- the count of tagged authored elements is unchanged. `AlwaysOrUnreachable` fits because the workload may never issue a direct render. |
| **Antithesis Angle** | Operation sequences only. Call `render()` on detached and connected instances. |
| **Why It Matters** | A host or subclass forcing a first paint loses authored content with no error. |

**Open Questions:**

- Is `render()` public contract or an internal hook? `(needs human input)`

### rendered-markup-html-round-trip -- Rendered markup survives an HTML round trip

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- only hosts under a `<p>` ancestor failed, but there the output is split apart |
| **Observed today** | Violated -- ran in headless Chromium; failed under `p`, directly or through inline elements, and passed with 20 other direct parents and `p > button` |
| **Property** | Wherever `<md-input>` can be authored in HTML, serializing the rendered page and parsing it without the component gives the same tree. |
| **Invariant** | `Always` "rendered md-input markup round-trips through HTML parsing" (workload, after render) -- reparsed serialization equals the original for a random wrapper, including `p` ancestors. `Always` fits because every rendered page must survive reparsing. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Vary the wrapper (`div`, `li`, `p`, `p > span`, `li > p`, `p > button`), use neutral slotted children, and parse in an inert document. |
| **Why It Matters** | Saved, prerendered or CMS-stored HTML leaves the host empty and orphans its content outside the paragraph. |

**Open Questions:**

- Is `<md-input>` under a `<p>` ancestor supported? `(needs human input)`
- Will a rewrite keep block elements in the light DOM? `(needs human input)`

## The serialization boundary and the `example` value

Children cross `outerHTML` and `innerHTML`, and the `example` attribute is written as HTML by `render` and as text by its change handler. These properties are the different oracles on those two paths: fidelity, inertness, repeated effects, and agreement between attribute, property and display.

### attribute-value-stays-inert -- The example value never becomes markup

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- a public attribute value can execute script |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | No sequence of connect, move, clone, reparse and attribute writes turns the `example` value into elements in the component. |
| **Invariant** | `Always` "example value renders as text only" (SUT-side, end of `render`) -- the template paragraph (`:scope > div > p`, not the first `p`) shows the value and has no child elements. `Always` "md-input: a probe carried in the example value never executed" (workload, after each operation) -- probe counter stays 0, read after pending error handlers have run; no snapshot is made by cloning in the live document. `Reachable` "re-render with a markup-significant example value" (SUT-side) -- value contains `<`. `Always` fits because no step may activate the value. |
| **Antithesis Angle** | Operation sequences only. Set a probe value on a connected element (inert), then move, clone or reparse it, checking after every step. |
| **Why It Matters** | If the value is meant as text, a host passing untrusted data into `example` gets script execution on a later re-render, although the first write looks safe. |

**Open Questions:**

- Is `example` meant to accept HTML? No doc or comment says text or HTML. `(needs human input)`
- Will `example` survive a rewrite? `(needs human input)`

### captured-content-reparse-adds-no-active-nodes -- Re-serializing children activates nothing

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- inert authored content can execute script, including from parsed markup alone |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | Rendering adds no element or event-handler attribute that was not present in the children before capture, other than the component's own wrapper elements. |
| **Invariant** | `Always` "md-input reparse activates nothing that was inert as authored" (workload) -- probe counter stays 0, against an inert-document baseline showing the probe does not fire as authored. Child equality is owned by slotted-element-round-trip-fidelity. `Sometimes` "captured a child whose serialization is not escaped" (workload) -- generator covers raw-text and comment cases. `Always` fits because no render may activate data. |
| **Antithesis Angle** | Operation sequences only. Generate child trees with raw-text elements, comments, and parsed markup using form nesting, `math`, `svg` and `table` mutation shapes; serve over http and check the probe after render. |
| **Why It Matters** | Content that was harmless as authored, including what a host inserted through safe DOM APIs, can run script once the component re-parses it. |

**Open Questions:**

- Are DOM-built children in scope, or only parsed markup? Affects generator width only. `(needs human input)`
- Do Firefox and WebKit serialize the same way? `(partial: violated in Chromium and WebKit; Firefox not run)`

### slotted-element-round-trip-fidelity -- Slotted elements survive the first render unchanged

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- authored elements are lost or altered, partly only for unusual child types |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | After first render each authored element child is present exactly once, in authored order, and equal to the element as authored. |
| **Invariant** | `Always` "md-input: each slotted element is equal to its authored snapshot" (workload, after first render) -- `isEqualNode` after `normalize()` on both sides, with `template.content` compared separately, against a copy made by `importNode` into an inert document before connect. `Always` "md-input: render yields one list item per captured child" (SUT-side, in `render`; scaffold only) -- list item count equals captured count. `Always` fits because every render must conserve each child. |
| **Antithesis Angle** | Operation sequences only. Generate element children, parsed or DOM-built, including table parts, `li`, leading newlines and nested anchors, then compare after render. |
| **Why It Matters** | Children can silently disappear, split or lose text because they are serialized and re-parsed inside `li`. |

**Open Questions:**

- Which child element types is the component meant to accept? `(needs human input)`
- Will a rewrite move nodes instead of serializing them? `(needs human input)`
- May the component relocate children at all? A child that is already active connects twice when moved into a wrapper, which slotted-child-activates-once forbids. `(needs human input)`

### slotted-child-activates-once -- Slotted children have no repeated external effects

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- duplicate requests and callbacks, with no content lost |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | A child authored inside `<md-input>` causes the same number of external effects as inside a plain `<div>` put through the same host operations. |
| **Invariant** | `Always` "md-input does not repeat the external effects of slotted children" (workload) -- in-page event counts match the `<div>` twin, compared only after every resource has settled. `Sometimes` "a slotted child had taken effect before md-input was defined" (workload) -- the late-definition order is reached. `Always` fits because any extra effect is a violation. |
| **Antithesis Angle** | Operation sequences only. Give each child a unique `no-store` URL, vary definition order and moves, and count element events in the page, since browser retries inflate server counts. |
| **Why It Matters** | An authored embed or tracking image can be fetched twice per view, and a slotted component can connect or post twice. |

**Open Questions:**

- Are active children (embeds, components) a supported payload? `(needs human input)`
- Must children stay where they were authored? Relocating an active custom-element child connects it twice, even with `moveBefore`. `(needs human input)`

### example-text-matches-attribute -- Displayed text matches the example attribute

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- wrong text is shown for ordinary values such as entities |
| **Observed today** | Violated -- ran in headless Chromium |
| **Property** | Whenever the element is connected and rendered, its template paragraph shows exactly the `example` attribute or the default, however and whenever the value arrived. |
| **Invariant** | `Always` "md-input: template paragraph text equals the example attribute" (workload, after each operation). `AlwaysOrUnreachable` "md-input: change handler writes only the template paragraph" (SUT-side, `handleChange_example`). `Always` "md-input setting example to its current value changes nothing" (workload) -- `innerHTML` unchanged on re-set. `Always` fits display equality; the handler path is optional. |
| **Antithesis Angle** | Operation sequences only. Set values with entities, markup and line breaks before and after connect, add host or slotted `<p>` elements, and re-set the same value. |
| **Why It Matters** | The same value displays differently depending on timing, and an update can overwrite a host paragraph instead of the component's own. |

**Open Questions:**

- Is `example` plain text or HTML? No doc or comment says. `(needs human input)`
- Is `example` scaffold that will be removed? `(needs human input)`

### property-write-survives-upgrade -- Property writes before upgrade reach the attribute

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- breaks the documented framework property-assignment contract silently |
| **Observed today** | Violated -- ran in headless Chromium (post-upgrade writes satisfied it) |
| **Property** | A value written to `el.example` at any time ends up as the `example` attribute after upgrade, and property and attribute stay equal through later writes. |
| **Invariant** | `Always` "md-input example property mirrors the attribute" (workload, after each operation on an element whose class is this component). `Sometimes` "example property was assigned before md-input upgraded" (workload). `Unreachable` "md-input upgraded with a shadowing own example property" (SUT-side, top of `connectedCallback`). `Always` fits because the mirror must hold at every check. |
| **Antithesis Angle** | Needs controlled delivery timing. An assignment made while the bundle is still in flight is the race: hold the script response and write `el.example` from an inline script or the driver. Elements from a template clone, `DOMParser` or inert document reach the same state with no timing. |
| **Why It Matters** | A framework binding or data loader can leave the element with a stale property, after which later writes change nothing and a move can revert the displayed text. |

**Open Questions:**

- Will `example` survive a rewrite? `(needs human input)`
- Is assignment before upgrade a supported usage? ADR-004 claims framework assignment works, without mentioning timing. `(needs human input)`

### instance-update-isolation -- One instance never writes into another

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- needs nested `md-input` elements, a narrow arrangement |
| **Observed today** | Violated -- ran in headless Chromium with detached composition and with nested markup upgraded after parse |
| **Property** | Changing `example` on one instance never changes the DOM belonging to another instance, including one nested inside it. |
| **Invariant** | Workload: `Always` "md-input example update never alters another instance" (other instances' paragraphs unchanged after a write). Optional SUT-side in `handleChange_example`: `AlwaysOrUnreachable` "md-input example handler writes only into its own subtree". `Always` fits an isolation rule; `AlwaysOrUnreachable` allows runs where the lookup finds nothing. |
| **Antithesis Angle** | Operation sequences only. Nest instances, attach and detach them, define early or late, and write `example` before the outer one renders. |
| **Why It Matters** | One instance can overwrite another's text, including authored content that is then lost. |

**Open Questions:**

- Is nesting `md-input` inside `md-input` supported? `(needs human input)`
- Will a rewrite keep a descendant-selector lookup? `(needs human input)`

## Host environment, reveal and registration

How the component behaves in hosts it does not control: storage that throws or holds an unexpected `DEBUG` value, an enforced Trusted Types policy, a script that arrives late or never, a tag name already taken. Includes the page-level reveal guard that ADR-006 tells consumers to copy.

### shared-debug-storage-cannot-block-render -- Debug storage cannot block rendering

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- another script on the origin can stop rendering on an ordinary page |
| **Observed today** | Violated -- ran in headless Chromium with an invalid `DEBUG` pattern and with storage access denied |
| **Property** | A connected `md-input` renders the same DOM whatever the debug storage state, including denied access or any `DEBUG` string. |
| **Invariant** | Workload: `Always` "md-input renders regardless of debug storage state"; `Always` "md-input output does not depend on the DEBUG setting"; `Sometimes` "md-input recovered by reconnect after debug storage fault cleared"; `Sometimes` "connected md-input with hostile debug storage" (hostile state was exercised). `Always` fits because no storage state may change output; `Sometimes` proves the fault and recovery paths are reached. |
| **Antithesis Angle** | Operation sequences only. The workload denies storage or writes `DEBUG` values with regex metacharacters before and between connects and attribute changes. A sandboxed frame needs the bundle inline or a CORS header; the recovery case patches `Storage.prototype.getItem` on an ordinary page, since a sandboxed frame cannot regain storage. |
| **Why It Matters** | `localStorage.DEBUG` is shared by all code on the origin, so a value meant for another library can leave the component unrendered. |

**Open Questions:**

- Guard in `md-input` call sites or in `@substrate-system/debug`? `(needs human input)`
- Is sandboxed embedding a supported host? `(needs human input)`

### renders-under-trusted-types -- Renders under Trusted Types

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- total failure, but only on hosts that enforce Trusted Types |
| **Observed today** | Violated -- ran in headless Chromium with a `require-trusted-types-for` response header |
| **Property** | On a page enforcing Trusted Types, a connected `md-input` renders its template, throws nothing and causes no CSP violation. |
| **Invariant** | Workload, on the enforcing page: `Always` "md-input renders under enforced Trusted Types" (rendered and zero violations); `Reachable` "workload connected md-input on a Trusted Types page". `Always` fits because every connect on such a page must succeed; `Reachable` shows the enforcing branch actually ran. |
| **Antithesis Angle** | Deterministic check, no fault dimension. The workload page sends the enforcing header and listens for `securitypolicyviolation` and `error`. |
| **Why It Matters** | On an enforcing host the element is defined, so the stylesheet shows it, but it never renders and an uncaught `TypeError` is raised. ADR-003 prescribes rendering through `innerHTML`, the sink that enforcement blocks, so satisfying this needs a policy or a change to that ADR. |

**Open Questions:**

- Are Trusted Types hosts a supported target? `(needs human input)`
- May the fix be a named policy the host must allow-list? `(needs human input)`

### example-page-always-revealed -- Example page is always revealed

| | |
|---|---|
| **Type** | Liveness |
| **Priority** | Medium -- the page can stay blank, and consumers are told to copy this pattern |
| **Observed today** | Violated -- ran in headless Chromium with a dropped script and a throwing `setItem`; a delayed script also exceeds a navigation-based deadline |
| **Property** | The example page is revealed within a bounded time even when the component never defines. |
| **Invariant** | Workload, from the driver: `Always` "example page is revealed within its deadline" (the `reduce-fouce` class is gone from `html`, timed by a reveal timestamp the page records relative to script start, with a generous outer bound for never revealed; checked by a driver while faults are active); `Sometimes` "example page loaded while its script failed". `Always` with a bound fits the claimed timeout; `Sometimes` keeps the check from passing without any script failure. |
| **Antithesis Angle** | Needs controlled delivery timing. The server fails, resets or holds the script after the HTML has arrived (a network fault alone mostly stalls both), and separately `setItem` throws. |
| **Why It Matters** | A failed or broken script leaves the whole page invisible, which is the outcome ADR-006 says the timeout prevents. |

**Open Questions:**

- Is the example in scope as SUT, and at what priority? `(partial: README and ADR-006 tell consumers to adopt the pattern)`
- Is the deadline from navigation or from script start? `(needs human input)`

### script-delivery-recovers-after-faults -- Script delivery recovers after faults

| | |
|---|---|
| **Type** | Liveness |
| **Priority** | Medium -- a lost script hides authored content, though reload has recovered so far |
| **Observed today** | Satisfied -- ran in headless Chromium: reload and retry after a transport error recover; same-URL retry after a truncated 200 does not |
| **Property** | Once delivery faults stop, reloading the page leaves `md-input` defined, rendered and visible. |
| **Invariant** | Workload, after faults stop: `Always` "md-input is rendered after reload once delivery faults stop"; `Sometimes` "md-input stayed undefined because its script did not arrive intact"; optional `Sometimes` "component script arrived truncated". `Always` fits the quiet-period check because every such reload must recover; `Sometimes` confirms a fault really broke a load. |
| **Antithesis Angle** | Needs controlled delivery timing. The server fails, resets or truncates the component script (network faults alone mostly stall), then faults stop, the page reloads and rendering is checked. Responses are `no-store`. |
| **Why It Matters** | The stylesheet hides an undefined `md-input`, so if reload did not recover, authored content would stay invisible. |

**Open Questions:**

- Is in-page retry expected of consumers? `(needs human input)`
- Do Firefox and WebKit allow same-URL retry? `(partial: Chromium allows it; Firefox and WebKit not run)`

### demo-preserves-origin-debug-setting -- Demo preserves the origin debug setting

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- demo page only; rises if other pages on the origin rely on `DEBUG` |
| **Observed today** | Violated -- built and ran in headless Chromium; the `build-example` output overwrites a seeded value and a plain `vite build` deletes it |
| **Property** | Loading the demo does not overwrite or delete a `DEBUG` value it did not create. |
| **Invariant** | Workload: `Always` "demo page leaves the existing DEBUG setting intact" (seeded sentinel survives page load); on a consumer page with no `DEBUG`, `Always` "md-input logs nothing while DEBUG is unset". `Always` fits because neither may happen on any load. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Seed `DEBUG` with a sentinel, then load the built demo from the test server, mounted under `/markdown-input/`, its build base path. |
| **Why It Matters** | The key is per origin, so visiting the demo can change logging for other pages there and make this component log attribute values and added nodes. |

**Open Questions:**

- Is debug logging on the public demo intended? `(needs human input)`
- Do other apps on that origin use `DEBUG`? `(needs human input)`

### one-observer-iff-connected -- Observers are bounded by the connection

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- reachable by ordinary removal during a logger fault, though the observer only logs today |
| **Observed today** | Violated -- ran in headless Chromium with a host-moving child, and with plain append and remove while storage throws or `DEBUG` is invalid |
| **Property** | After any DOM operation settles, a detached `md-input` has no live MutationObserver, and the number observing a connected, upgraded one does not grow across operations. |
| **Invariant** | Workload: `Always` "md-input observers never outlive or outnumber the connection" (counted per target by a constructor wrapper installed before the bundle; only upgraded elements, in any document, whose connect did not throw). SUT-side before `src/index.ts:61`: `Unreachable` "md-input replaced a live MutationObserver" and `Unreachable` "md-input observed itself while detached". `Always` fits a state rule checked after each operation; `Unreachable` marks the two states that create the leak. |
| **Antithesis Angle** | Operation sequences only. Append, move, adopt and remove elements, toggle storage access or `DEBUG` between operations, and slot children that move or remove the host. |
| **Why It Matters** | Leaked observers cannot be disconnected. Today that means retained work and duplicate logs; it would matter more if the callback updated state. |

**Open Questions:**

- Will the observer survive a rewrite and do real work? `(needs human input)`
- Are host-moving children in scope? `(needs human input)`

### exported-class-matches-registry -- Exported class matches the registry

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- holds today and ADR-002 accepts silent first-wins |
| **Observed today** | Satisfied -- ran in headless Chromium and WebKit: single copy agrees; a second copy, other-version build or foreign definition causes no registry or element change; losing exports are unusable, as accepted |
| **Property** | A single module copy exports the registered `md-input` class; when an earlier definition exists, importing the module still succeeds and changes neither the registry nor existing elements. |
| **Invariant** | Workload: `Always` "md-input exported class is the registered definition" (single copy); `Always` "md-input duplicate module evaluation has no side effects" (second copy); `Always` "md-input import under a foreign definition is inert" (`import()` fulfills; registry, nodes, markup unchanged); `Reachable` "md-input older build registered ahead of a newer build". SUT-side after `src/index.ts:111`: `Reachable` "md-input registration lost to an earlier definition". `Always` for unbreakable guarantees; `Reachable` for accepted paths. |
| **Antithesis Angle** | Operation sequences only. Vary per page: single copy, two copies, two differing builds in either order (needs a second bundle fixture), or a foreign definition first (benign, throwing constructor, throwing `connectedCallback`). Do not treat foreign `window` errors as failures. |
| **Why It Matters** | Duplicates must not break working pages. With version skew, an older winner silently accepts newer-API writes such as `el.value` that never reach the screen. |

**Open Questions:**

- Should a newer build that loses to an older one be detectable? `(needs human input)`

## Build, package and release

The path from source to a consumer's project: the chained build, the `exports` map, the module formats, declared dependencies, type declarations and the release hooks. These are deterministic checks. They are in the catalog because the README and ADR-007 claim them and the current tree violates them, not because timing exploration helps find them.

### build-emits-complete-artifact-set -- Build emits every declared artifact

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- the failing build stops CI and publishing |
| **Observed today** | Violated -- ran `npm run build` on a scratch copy with TypeScript 6.0.3: exit 2 (TS5011), partial `dist` that `npm pack --dry-run` still accepted. |
| **Property** | The package build, using the declared toolchain range, succeeds with every declared artifact and leaves no packable partial output on failure. |
| **Invariant** | `Always` "package build exits zero and emits every declared artifact" (workload, build on a repo copy). `Always` "failed package build leaves no partial dist to pack" (workload, same step) -- a failed build leaves `dist` empty. `Always` fits because each build run must satisfy both. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Run the chained build on a copy of the repo and inspect the exit code and `dist`. |
| **Why It Matters** | CI stops before lint and tests, and a half-built `dist` could be packed or linked by hand. |

**Open Questions:**

- Should a failed build leave an empty `dist`? Decides whether the second assertion is wanted. `(needs human input)`

### package-exports-resolve-and-load -- Declared exports resolve to shipped files

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- breaks only the `require` side of minified subpaths |
| **Observed today** | Violated -- ran in Node 26 against a packed throwaway build: `require` of `./min/index` and `./index.min` gave MODULE_NOT_FOUND. |
| **Property** | Every declared `exports` specifier and condition pair names a file that ships. |
| **Invariant** | `Always` "md-input declared export resolves to a shipped file" (workload, Node step after packing) -- each declared pair resolves to an existing file. `Always` fits because every pair evaluated must resolve. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Pack the build, then resolve every declared specifier under both `import` and `require`. Evaluating the resolved files belongs to every-format-defines-element. |
| **Why It Matters** | A consumer following the declared export map gets a module-not-found error. |

**Open Questions:**

- None

### every-format-defines-element -- Every shipped format defines the element

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- the advertised CommonJS build never defines the element |
| **Observed today** | Violated -- ran in headless Chromium: the bundled CJS build threw a TypeError; ESM and minified builds rendered alike. In Node without a DOM, `import` and `require` both threw. |
| **Property** | Every shipped JS format, loaded as a consumer would, evaluates, registers `md-input`, exports `MarkdownInput` and renders the same DOM. |
| **Invariant** | `Always` "every shipped module format defines md-input with identical behavior" (workload, one page per format). `Always` "md-input import and require complete in Node without throwing" (workload, Node step). No SUT-side check: the failing format dies before component code. `Always` fits because every load must succeed. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Load each format from a prebuilt consumer bundle, compare DOM and export names, and load the package in Node. Needs one served page per format; `setContent` pages are `about:blank` and never render. |
| **Why It Matters** | A consumer whose bundler picks the `require` condition gets a page error and no element. |

**Open Questions:**

- Is CJS meant to work in a browser bundle? `(partial: README and ADR-007 advertise require; neither names a browser bundle using it)`
- Must loading in Node without a DOM succeed? `(partial: ADR-007 names Node require() as a consumer; DOM presence unstated)`

### consumer-install-runtime-deps -- Clean consumer install resolves every import

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- the main usage line fails from a clean install |
| **Observed today** | Violated -- ran esbuild and Node against the packed tarball plus a hand-copied dependency closure: `@substrate-system/debug` could not be resolved. |
| **Property** | Every runtime import in the shipped files is satisfied by the declared dependencies. |
| **Invariant** | `Always` "md-input consumer bundle resolves every runtime import from declared dependencies" (workload, Node step) -- each JS export bundles in an isolated consumer project. `Always` fits because every bundle attempt must succeed. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Install the packed tarball into an empty project with no access to the repo `node_modules`, then bundle each JS export. The dependency closure is baked into the image; an install at test time has no network path and would read as a violation. |
| **Why It Matters** | Bundler users without `debug` get a build failure; those who have it get an unpinned, untested version. |

**Open Questions:**

- Is there registry access at image build time? `(needs human input)`
- Make debug a runtime dependency, or remove it from shipped code? Either satisfies the property. `(needs human input)`

### published-types-resolve -- Published types compile for consumers

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- blocks strict TypeScript users, no runtime effect |
| **Observed today** | Violated -- ran TypeScript against a consumer fixture: TS7016 under bundler, nodenext and node16 resolution. |
| **Property** | A strict TypeScript consumer of the packed package compiles with the published types. |
| **Invariant** | `Always` "md-input published types compile in a strict consumer" (workload, Node step) -- compiling a fixture against the packed tarball yields no diagnostics. `Always` fits because every compile in the matrix must be clean. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Compile consumer fixtures across resolution modes. A `node16` CommonJS fixture also needs CommonJS declarations, not only a `types` condition. |
| **Why It Matters** | TypeScript users cannot import the class or use the `md-input` element type, despite the README types badge. |

**Open Questions:**

- Which `moduleResolution` modes and consumer module kinds are supported? `(partial: the repo compiles itself with Bundler; no doc states consumer modes)`

### release-tag-implies-published-version -- Pushed release tags have published versions

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- developer tooling, and its test scope is undecided |
| **Observed today** | Violated -- by hook order, from reading; the rejected-branch, accepted-tag push was reproduced in scratch git. No release command was run, and a release today stops earlier, at the `preversion` stylelint step. |
| **Property** | After a release attempt, any pushed tag has a published version built from the tagged commit on the release branch. |
| **Invariant** | All workload, release harness: `Always` "every pushed release tag has a published version" -- checked after each attempt. `Sometimes` "release attempt failed after the tag was pushed" and `Sometimes` "release attempt published and pushed" -- both outcomes occur. `Always` fits the invariant; `Sometimes` shows it is not vacuous. |
| **Antithesis Angle** | Needs controlled delivery timing. Cut the network between push and publish to a throwaway git remote and stub registry, and add a concurrent remote commit. Build failure needs no faults. Not runnable in the planned topology, and both `Sometimes` anchors are unreachable today because the `preversion` stylelint step fails before any tag is created. |
| **Why It Matters** | A public tag with no package, and a rerun of `npm version` skips that version. ADR-007 records the order lint, document, tag, push, build, publish, so this property disagrees with a recorded decision. |

**Open Questions:**

- Is releasing in scope for Antithesis testing? `(needs human input)`
- Is a tag without a package acceptable and repaired by hand? `(needs human input)`
- Is the first publish meant to be public? `(partial: README says npm i, so public is intended; npm config outside the repo unknown)`
- Should a release require tests? `(needs human input)`

## Test tooling

Whether a passing run of the repo's own test command is evidence of anything. Every other property is only as useful as the tests that eventually encode it.

### green-test-run-means-assertions-ran -- A passing test run means assertions ran

| | |
|---|---|
| **Type** | Safety |
| **Priority** | High -- failing checks can be reported as passing; the cause is in the `tapout` runner, a separate package |
| **Observed today** | Violated -- ran a patched copy of the runner in headless Chromium: absent elements, hangs and late failures exited 0. |
| **Property** | If the test command exits 0, every registered test ran to completion, at least one assertion was evaluated and none failed. |
| **Invariant** | `Always` "test command exit 0 implies a complete passing TAP plan" (workload, parses TAP) -- exit 0 comes with a plan matching a nonzero ok count. `Sometimes` "a test assertion settled after the runner auto-finish window" (workload) -- late assertions are exercised. `Always` fits the verdict rule; `Sometimes` confirms the risky timing occurs. |
| **Antithesis Angle** | Operation sequences only. Vary test delays, hangs and missing elements around the runner silence cutoff; runs must be serialized on the fixed port. Needs synthetic test bundles (late failure, hang, absent element); the repo test and its mutants never produce a late assertion. CPU throttling could move delays past the cutoff (not run). |
| **Why It Matters** | CI can pass while the component is broken, which also hides regressions in the other properties. |

**Open Questions:**

- None

### test-suite-rejects-broken-component -- Tests reject a broken component

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Medium -- measures whether regressions would be noticed |
| **Observed today** | Violated -- ran a patched copy of the runner in headless Chromium: all six component mutants exited 0. |
| **Property** | For each component mutant in a fixed list, the project test command exits non-zero. |
| **Invariant** | `Always` "project tests reject a broken md-input" (workload, one mutant of a scratch source tree per run) -- the test command fails; the unmutated control must also be run and pass. `Always` fits because every mutant run must be rejected. |
| **Antithesis Angle** | Deterministic check, no fault dimension. Apply each mutant to a scratch tree and run the test command; a plain CI mutation script would serve as well. CPU throttling can turn the control run red, so a failing control is inconclusive. |
| **Why It Matters** | The only test passes without the element being defined, so it protects no behavior. |

**Open Questions:**

- Which mutants must be killed? `(needs human input)`
- Will hegel tests (WIP.md mentions them) replace the current test? `(needs human input)`

## Guards for functionality not yet built

Properties whose value lies in the editor the README describes and not in the present scaffold. Both hold today and would catch a regression.

### event-namespace-agreement -- Emit and listeners agree on event names

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- holds today and the component emits no events |
| **Observed today** | Satisfied -- ran in headless Chromium against the minified build, calling `emit` directly. |
| **Property** | Listeners added with `on` and with `event()` both receive each emitted event exactly once. |
| **Invariant** | `Always` "md-input on and event() listeners both receive each emitted event once" (workload, attaches both listener styles) -- one delivery to each per `emit`. `Always` fits because every emission must reach both. |
| **Antithesis Angle** | Operation sequences only. Call `emit` with random types across moves and reconnects. Mainly a regression guard for when real events exist. |
| **Why It Matters** | A namespace mismatch means listeners silently never fire. |

**Open Questions:**

- Which events will the component emit? `(needs human input)`

### removed-instances-are-reclaimable -- Removed instances can be garbage collected

| | |
|---|---|
| **Type** | Safety |
| **Priority** | Low -- holds today; a guard for the editor the README describes |
| **Observed today** | Satisfied -- ran in headless Chromium with forced collection; the leaked-observer re-entrant case was not run. |
| **Property** | Once an `md-input` is removed and the host drops its references, the instance is garbage collected. |
| **Invariant** | `Always` "removed md-input instances are garbage collected" (workload, after forced collection over CDP) -- no removed instance stays alive. `Always` fits because every check must find none retained. |
| **Antithesis Angle** | Operation sequences only. Create, mutate, move and remove instances while holding only weak references, then force collection. Children must make no network requests, or all loads must have settled (a pending image keeps the instance alive); compare with a plain `div` twin on a dedicated page with no element handles. Repeat with debug logging off if it fails. |
| **Why It Matters** | A single page app that remounts the editor would accumulate subtrees for the life of the tab. |

**Open Questions:**

- Will a rewrite register anything outside the element? `(partial: markdown-area, which the README says this builds on, adds a document selectionchange listener; md-input use of it is unstated)`
