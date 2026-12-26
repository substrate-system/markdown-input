# Fault index: chaos testing `<md-input>`

127 faults, one report each, found by a Hegel property-based
test suite in `test/chaos/` on 2026-12-23 against branch `wip` at
`dd8a245`. Nothing was fixed. This work changed no tracked file: it only
added `test/chaos/` and `.scratch/faults/`. Nothing ran on the
Antithesis platform, and all traffic stayed on localhost.

Every report names its property, test file and test id, gives the exact
repro command and the Hegel `reproduceFailure` blob (or the Bombadil
trace), and points at its trace in `traces/`. Every chaos fault also
has a standalone script in `inject/` that injects the fault without
Hegel and exits 1 when it reproduces.

## At a glance

| | |
|---|---|
| Fault reports | 127 |
| Severity | 42 High, 51 Medium, 34 Low |
| Kind | 82 logic, 45 chaos (fault injected into the environment) |
| Against the catalog | 86 under one of the 40 catalog properties, 41 not in the catalog |
| Engines | 98 reproduced in both Chromium and WebKit; the rest are Chromium only or involve no browser |
| Fresh run of the suite | 268 tests on Chromium: 150 fail, 118 pass |
| Fresh run on WebKit | 219 tests in the browser-driven files: 119 fail, 98 pass, 2 skipped |
| Catalog properties | 35 violated, 4 satisfied, 1 not reached (see "Catalog coverage") |

Verification, done after the last report was written:

- Every repro command in every report was run again and fails under
  the report's own test id.
- Every script in `inject/` was run again and exits 1.
- The whole suite was run fresh with default settings. Every reported
  test fails in that run, and for every report with a blob the fresh
  run produced the same blob. `tooling.test.ts` was run again on its
  own, because another process on the machine held port 8123 during
  the parallel run.
- Every failing test either has its own report or is named in the
  Notes of the report that explains it.
- The browser-driven files were run fresh on WebKit. Every report that
  claims WebKit fails there, and no test that passes on Chromium fails
  on WebKit. Two tests fail on Chromium and pass on WebKit; both have
  reports that say so
  ([`wild-dom-nested-instances-scale`](wild-dom-nested-instances-scale.md),
  [`live-form-state-survives-render--move-before`](live-form-state-survives-render--move-before.md)).

## What to look at first

1. **Markup that is inert on the page runs script once the component
   renders it.** Authored children and the `example` value both pass
   through `innerHTML`.
   [`captured-content-reparse-adds-no-active-nodes--parsed-markup`](captured-content-reparse-adds-no-active-nodes--parsed-markup.md)
   needs nothing but page markup;
   [`attribute-value-stays-inert`](attribute-value-stays-inert.md) is
   the `example` route.
2. **Form values are silently changed or dropped.** A render resets
   every control inside the element
   ([`live-form-state-survives-render--first-connect`](live-form-state-survives-render--first-connect.md),
   [`--reconnect`](live-form-state-survives-render--reconnect.md)) and
   can uncheck a radio button the user picked outside it
   ([`--outside-radio`](live-form-state-survives-render--outside-radio.md)).
   Moving the element throws away text typed into a wrapped
   `markdown-area`
   ([`wrapped-editor-matches-bare-twin--text-lost-on-move`](wrapped-editor-matches-bare-twin--text-lost-on-move.md)).
3. **Authored content is lost depending on when the script arrives.**
   Bare text is deleted on first render with no timing involved
   ([`authored-content-conserved`](authored-content-conserved.md)). An
   upgrade while a child is half parsed destroys the rest of that child
   ([`mid-parse-upgrade-conserves-content`](mid-parse-upgrade-conserves-content.md)).
4. **Another script on the origin can stop all rendering.** A `DEBUG`
   value that is not a valid pattern, or storage that may not be read,
   leaves every instance unrendered
   ([`shared-debug-storage-cannot-block-render--invalid-pattern`](shared-debug-storage-cannot-block-render--invalid-pattern.md),
   [`shared-debug-storage-cannot-block-render`](shared-debug-storage-cannot-block-render.md)),
   and a value with many wildcards freezes the page
   ([`--slow-pattern`](shared-debug-storage-cannot-block-render--slow-pattern.md)).
5. **The package cannot be built, installed or released as it
   stands.** The build exits 2
   ([`build-emits-complete-artifact-set`](build-emits-complete-artifact-set.md)),
   a clean install cannot resolve an import
   ([`consumer-install-runtime-deps`](consumer-install-runtime-deps.md)),
   the CommonJS build throws
   ([`every-format-defines-element--cjs-interop`](every-format-defines-element--cjs-interop.md))
   and `npm version` stops at the stylelint step
   ([`release-tag-implies-published-version--stylelint`](release-tag-implies-published-version--stylelint.md)).
6. **A green `npm test` proves nothing.** A failing assertion after one
   second of silence exits 0
   ([`green-test-run-means-assertions-ran`](green-test-run-means-assertions-ran.md)),
   a slow CPU turns a red test green
   ([`--cpu-throttle`](green-test-run-means-assertions-ran--cpu-throttle.md)),
   and the one existing test passes with the component never defined
   ([`test-suite-rejects-broken-component`](test-suite-rejects-broken-component.md)).
7. **One catalog entry recorded as satisfied is violated.**
   `exported-class-matches-registry`: the import throws when certain
   definitions already hold the tag name, where ADR-002 says `define`
   returns without throwing
   ([`exported-class-matches-registry--taken-name-throws`](exported-class-matches-registry--taken-name-throws.md)).
8. **The most serious faults outside the catalog.** A host that holds
   references to its children loses control of them after the first
   render
   ([`authored-content-conserved--host-held-references`](authored-content-conserved--host-held-references.md)),
   a child's shadow root and its content are lost
   ([`wild-dom-child-shadow-root-survives`](wild-dom-child-shadow-root-survives.md)),
   and a frame that had loaded goes blank if its server fails before
   the script arrives
   ([`wild-env-outage-keeps-loaded-children`](wild-env-outage-keeps-loaded-children.md)).

## Root causes

Every report is listed under exactly one cause, grouped from the Cause section of each report. The first cause alone accounts for 64 of the 127 reports.

### Children are captured as HTML strings and parsed back (64)

Where: `src/index.ts:52-56` and `src/index.ts:101-108`.

**Nodes are replaced by copies, so everything the browser or the host tied to the old nodes is lost (form values, focus, listeners, shadow roots, loaded frames, held references)** (28):

- [`authored-content-conserved--host-held-references`](authored-content-conserved--host-held-references.md) (High)
- [`live-form-state-survives-render--back-navigation`](live-form-state-survives-render--back-navigation.md) (High)
- [`live-form-state-survives-render--beyond-value`](live-form-state-survives-render--beyond-value.md) (High)
- [`live-form-state-survives-render--first-connect`](live-form-state-survives-render--first-connect.md) (High)
- [`live-form-state-survives-render--late-script`](live-form-state-survives-render--late-script.md) (High)
- [`live-form-state-survives-render--outside-radio`](live-form-state-survives-render--outside-radio.md) (High)
- [`live-form-state-survives-render--reconnect`](live-form-state-survives-render--reconnect.md) (High)
- [`wild-dom-child-live-state-survives`](wild-dom-child-live-state-survives.md) (High)
- [`wild-dom-child-shadow-root-survives`](wild-dom-child-shadow-root-survives.md) (High)
- [`wild-env-outage-keeps-loaded-children`](wild-env-outage-keeps-loaded-children.md) (High)
- [`wrapped-editor-matches-bare-twin--text-lost-on-move`](wrapped-editor-matches-bare-twin--text-lost-on-move.md) (High)
- [`live-form-state-survives-render--move-before`](live-form-state-survives-render--move-before.md) (Medium)
- [`live-form-state-survives-render--upgrade-focus`](live-form-state-survives-render--upgrade-focus.md) (Medium)
- [`slotted-child-activates-once`](slotted-child-activates-once.md) (Medium)
- [`slotted-child-activates-once--repeats-on-move`](slotted-child-activates-once--repeats-on-move.md) (Medium)
- [`slotted-component-load-order`](slotted-component-load-order.md) (Medium)
- [`slotted-component-load-order--markdown-area-newline`](slotted-component-load-order--markdown-area-newline.md) (Medium)
- [`wild-dom-child-top-layer-survives`](wild-dom-child-top-layer-survives.md) (Medium)
- [`wild-dom-csp-nonce-style-child`](wild-dom-csp-nonce-style-child.md) (Medium)
- [`wild-dom-csp-styled-child`](wild-dom-csp-styled-child.md) (Medium)
- [`wild-dom-move-before-keeps-state`](wild-dom-move-before-keeps-state.md) (Medium)
- [`wild-env-deep-link-target`](wild-env-deep-link-target.md) (Medium)
- [`wild-env-embed-script-order`](wild-env-embed-script-order.md) (Medium)
- [`wild-env-outage-keeps-loaded-sheet`](wild-env-outage-keeps-loaded-sheet.md) (Medium)
- [`wild-env-revoked-blob-image`](wild-env-revoked-blob-image.md) (Medium)
- [`wrapped-editor-matches-bare-twin--late-script`](wrapped-editor-matches-bare-twin--late-script.md) (Medium)
- [`wild-env-click-straddles-definition`](wild-env-click-straddles-definition.md) (Low)
- [`wild-env-text-selection`](wild-env-text-selection.md) (Low)

**The round trip changes the tree (the HTML parser does not give back what the serializer was given)** (14):

- [`rendered-markup-html-round-trip`](rendered-markup-html-round-trip.md) (Medium)
- [`slotted-element-round-trip-fidelity--leading-newline`](slotted-element-round-trip-fidelity--leading-newline.md) (Medium)
- [`slotted-element-round-trip-fidelity--list-item`](slotted-element-round-trip-fidelity--list-item.md) (Medium)
- [`slotted-element-round-trip-fidelity--carriage-return`](slotted-element-round-trip-fidelity--carriage-return.md) (Low)
- [`slotted-element-round-trip-fidelity--context-elements`](slotted-element-round-trip-fidelity--context-elements.md) (Low)
- [`slotted-element-round-trip-fidelity--dom-only-nesting`](slotted-element-round-trip-fidelity--dom-only-nesting.md) (Low)
- [`slotted-element-round-trip-fidelity--foreign-namespace`](slotted-element-round-trip-fidelity--foreign-namespace.md) (Low)
- [`slotted-element-round-trip-fidelity--plaintext`](slotted-element-round-trip-fidelity--plaintext.md) (Low)
- [`wild-dom-child-characters-survive`](wild-dom-child-characters-survive.md) (Low)
- [`wild-dom-deep-child-keeps-depth`](wild-dom-deep-child-keeps-depth.md) (Low)
- [`wild-dom-nested-instances-scale`](wild-dom-nested-instances-scale.md) (Low)
- [`wild-dom-placement-independent`](wild-dom-placement-independent.md) (Low)
- [`wild-dom-xml-adoption`](wild-dom-xml-adoption.md) (Low)
- [`wild-dom-xml-first-connect`](wild-dom-xml-first-connect.md) (Low)

**Content that was inert as authored becomes live markup and can run script** (3):

- [`captured-content-reparse-adds-no-active-nodes--comment`](captured-content-reparse-adds-no-active-nodes--comment.md) (High)
- [`captured-content-reparse-adds-no-active-nodes--parsed-markup`](captured-content-reparse-adds-no-active-nodes--parsed-markup.md) (High)
- [`captured-content-reparse-adds-no-active-nodes--raw-text`](captured-content-reparse-adds-no-active-nodes--raw-text.md) (High)

**The snapshot is taken at whatever moment the element connects, so it depends on when the script arrives** (7):

- [`definition-timing-confluence`](definition-timing-confluence.md) (High)
- [`definition-timing-confluence--partial-capture`](definition-timing-confluence--partial-capture.md) (High)
- [`host-operations-during-streaming-conserve-content`](host-operations-during-streaming-conserve-content.md) (High)
- [`host-operations-during-streaming-conserve-content--armed-by-move`](host-operations-during-streaming-conserve-content--armed-by-move.md) (High)
- [`mid-parse-upgrade-conserves-content`](mid-parse-upgrade-conserves-content.md) (High)
- [`wrapped-editor-matches-bare-twin--mid-parse`](wrapped-editor-matches-bare-twin--mid-parse.md) (High)
- [`host-operations-during-streaming-conserve-content--self-moving-child`](host-operations-during-streaming-conserve-content--self-moving-child.md) (Medium)

**An empty snapshot cannot be told from no snapshot, and a snapshot is never refreshed, so the component captures its own output or restores stale children** (11):

- [`bombadil-reconnect-render-fixed-point`](bombadil-reconnect-render-fixed-point.md) (High)
- [`bombadil-rendered-output-rerender-fixed-point`](bombadil-rendered-output-rerender-fixed-point.md) (High)
- [`post-capture-changes-survive-rerender`](post-capture-changes-survive-rerender.md) (High)
- [`post-capture-changes-survive-rerender--removed`](post-capture-changes-survive-rerender--removed.md) (High)
- [`reconnect-render-fixed-point`](reconnect-render-fixed-point.md) (High)
- [`rendered-output-rerender-fixed-point`](rendered-output-rerender-fixed-point.md) (High)
- [`wrapped-editor-matches-bare-twin--extracted-editor-returns`](wrapped-editor-matches-bare-twin--extracted-editor-returns.md) (High)
- [`failed-connect-recovery-keeps-current-content`](failed-connect-recovery-keeps-current-content.md) (Medium)
- [`rendered-output-rerender-fixed-point--growth`](rendered-output-rerender-fixed-point--growth.md) (Medium)
- [`direct-render-is-idempotent`](direct-render-is-idempotent.md) (Low)
- [`direct-render-is-idempotent--authored`](direct-render-is-idempotent--authored.md) (Low)

**Bare text is not captured at all** (1):

- [`authored-content-conserved`](authored-content-conserved.md) (High)

### The `example` value is written into the template as HTML (6)

Where: `src/index.ts:103`.

- [`attribute-value-stays-inert`](attribute-value-stays-inert.md) (High)
- [`authored-content-conserved--example-markup`](authored-content-conserved--example-markup.md) (High)
- [`bombadil-attribute-value-stays-inert`](bombadil-attribute-value-stays-inert.md) (High)
- [`example-text-matches-attribute`](example-text-matches-attribute.md) (Medium)
- [`example-text-matches-attribute--carriage-return`](example-text-matches-attribute--carriage-return.md) (Low)
- [`wild-dom-xhtml-page`](wild-dom-xhtml-page.md) (Low)

### The `example` change handler writes to the first `<p>` it finds (7)

Where: `src/index.ts:95-98`.

- [`authored-content-conserved--paragraph`](authored-content-conserved--paragraph.md) (High)
- [`attribute-connect-order-commutes`](attribute-connect-order-commutes.md) (Medium)
- [`example-text-matches-attribute--host-paragraph-overwritten`](example-text-matches-attribute--host-paragraph-overwritten.md) (Medium)
- [`renders-under-trusted-types--authored-paragraph-overwritten`](renders-under-trusted-types--authored-paragraph-overwritten.md) (Medium)
- [`wild-dom-equal-write-mutates-nothing`](wild-dom-equal-write-mutates-nothing.md) (Medium)
- [`instance-update-isolation--prepended-instance`](instance-update-isolation--prepended-instance.md) (Low)
- [`instance-update-isolation--unrendered-outer`](instance-update-isolation--unrendered-outer.md) (Low)

### Debug logging runs unguarded before the work it logs (6)

Where: `src/index.ts:47`, `:73`, `:93` and `@substrate-system/debug`.

- [`bombadil-hostile-debug-uncaught-error`](bombadil-hostile-debug-uncaught-error.md) (High)
- [`shared-debug-storage-cannot-block-render`](shared-debug-storage-cannot-block-render.md) (High)
- [`shared-debug-storage-cannot-block-render--invalid-pattern`](shared-debug-storage-cannot-block-render--invalid-pattern.md) (High)
- [`one-observer-iff-connected--storage-fault`](one-observer-iff-connected--storage-fault.md) (Medium)
- [`shared-debug-storage-cannot-block-render--slow-pattern`](shared-debug-storage-cannot-block-render--slow-pattern.md) (Medium)
- [`shared-debug-storage-cannot-block-render--stale-example`](shared-debug-storage-cannot-block-render--stale-example.md) (Medium)

### Render goes through `innerHTML`, and the observer is replaced without being disconnected (2)

Where: `src/index.ts:102` and `src/index.ts:59-69`.

- [`renders-under-trusted-types`](renders-under-trusted-types.md) (Medium)
- [`one-observer-iff-connected`](one-observer-iff-connected.md) (Low)

### Upstream: the `@substrate-system/web-component` base class (13)

Where: `node_modules/@substrate-system/web-component`.

- [`property-write-survives-upgrade`](property-write-survives-upgrade.md) (High)
- [`property-write-survives-upgrade--held-script`](property-write-survives-upgrade--held-script.md) (High)
- [`every-format-defines-element--node-load`](every-format-defines-element--node-load.md) (Medium)
- [`host-env-emit-options--composed-dropped`](host-env-emit-options--composed-dropped.md) (Medium)
- [`published-types-resolve--query-helpers`](published-types-resolve--query-helpers.md) (Medium)
- [`wild-dom-named-element-clobbering`](wild-dom-named-element-clobbering.md) (Medium)
- [`wild-dom-wrapped-globals`](wild-dom-wrapped-globals.md) (Medium)
- [`example-text-matches-attribute--namespaced-attribute`](example-text-matches-attribute--namespaced-attribute.md) (Low)
- [`exported-class-matches-registry--taken-name-throws`](exported-class-matches-registry--taken-name-throws.md) (Low)
- [`host-env-emit-options--null-options`](host-env-emit-options--null-options.md) (Low)
- [`host-env-match-returns-element-or-null`](host-env-match-returns-element-or-null.md) (Low)
- [`host-env-on-emit-agree`](host-env-on-emit-agree.md) (Low)
- [`wild-dom-polluted-prototype`](wild-dom-polluted-prototype.md) (Low)

### The demo page and the stylesheet's hiding rule (7)

Where: `example/index.ts`, `example/index.html`, `src/index.css:4-6`.

- [`bombadil-example-page-revealed-lost-script`](bombadil-example-page-revealed-lost-script.md) (Medium)
- [`example-page-always-revealed`](example-page-always-revealed.md) (Medium)
- [`example-page-always-revealed--guard-waits-for-component`](example-page-always-revealed--guard-waits-for-component.md) (Medium)
- [`example-page-always-revealed--module-throws`](example-page-always-revealed--module-throws.md) (Medium)
- [`wild-env-content-reachable-without-script`](wild-env-content-reachable-without-script.md) (Medium)
- [`demo-preserves-origin-debug-setting`](demo-preserves-origin-debug-setting.md) (Low)
- [`demo-preserves-origin-debug-setting--plain-build`](demo-preserves-origin-debug-setting--plain-build.md) (Low)

### Package, build and release configuration (14)

Where: `package.json`.

- [`build-emits-complete-artifact-set`](build-emits-complete-artifact-set.md) (High)
- [`consumer-install-runtime-deps`](consumer-install-runtime-deps.md) (High)
- [`every-format-defines-element--cjs-interop`](every-format-defines-element--cjs-interop.md) (High)
- [`package-exports-resolve-and-load`](package-exports-resolve-and-load.md) (Medium)
- [`published-types-resolve`](published-types-resolve.md) (Medium)
- [`published-types-resolve--css`](published-types-resolve--css.md) (Medium)
- [`release-tag-implies-published-version--branch`](release-tag-implies-published-version--branch.md) (Medium)
- [`release-tag-implies-published-version--build`](release-tag-implies-published-version--build.md) (Medium)
- [`release-tag-implies-published-version--stylelint`](release-tag-implies-published-version--stylelint.md) (Medium)
- [`build-emits-complete-artifact-set--partial-dist`](build-emits-complete-artifact-set--partial-dist.md) (Low)
- [`consumer-install-runtime-deps--unused`](consumer-install-runtime-deps--unused.md) (Low)
- [`package-exports-resolve-and-load--manifest`](package-exports-resolve-and-load--manifest.md) (Low)
- [`published-types-resolve--node16-cjs`](published-types-resolve--node16-cjs.md) (Low)
- [`release-tag-implies-published-version--registry`](release-tag-implies-published-version--registry.md) (Low)

### Upstream: the `tapout` test runner, and the one existing test (6)

Where: `node_modules/@substrate-system/tapout`, `test/index.ts`.

- [`green-test-run-means-assertions-ran`](green-test-run-means-assertions-ran.md) (High)
- [`green-test-run-means-assertions-ran--cpu-throttle`](green-test-run-means-assertions-ran--cpu-throttle.md) (High)
- [`green-test-run-means-assertions-ran--console`](green-test-run-means-assertions-ran--console.md) (Medium)
- [`green-test-run-means-assertions-ran--no-assertions`](green-test-run-means-assertions-ran--no-assertions.md) (Medium)
- [`test-suite-rejects-broken-component`](test-suite-rejects-broken-component.md) (Medium)
- [`green-test-run-means-assertions-ran--wording`](green-test-run-means-assertions-ran--wording.md) (Low)

### There is no editor yet (2)

Where: `src/index.ts:101-108`.

- [`bombadil-editing-surface-is-reachable`](bombadil-editing-surface-is-reachable.md) (Medium)
- [`editing-surface-is-reachable`](editing-surface-is-reachable.md) (Medium)

## Catalog coverage

One row per catalog entry. "Catalog" is what the catalog recorded as observed, "This run" is what the fresh run of the suite found. Tests are counted by id, on Chromium. Reports include the Bombadil report for the same property where there is one; Bombadil tests are not counted in the two test columns.

| Property | Catalog | This run | Reports | Tests failing | Tests passing |
|---|---|---|---|---|---|
| **Authored content and load timing** | | | | | |
| `definition-timing-confluence` | Violated | Violated | 2 | 3 | 1 |
| `mid-parse-upgrade-conserves-content` | Violated | Violated | 1 | 1 | 1 |
| `host-operations-during-streaming-conserve-content` | Violated | Violated | 3 | 4 | 3 |
| `authored-content-conserved` | Violated | Violated | 4 | 9 | 3 |
| `slotted-component-load-order` | Violated | Violated | 2 | 2 | 2 |
| `attribute-connect-order-commutes` | Violated | Violated | 1 | 1 | 2 |
| `lifecycle-outcomes-reached` | Satisfied | Satisfied | 0 | 0 | 2 |
| **Editing and the submitted value** | | | | | |
| `wrapped-editor-matches-bare-twin` | Violated | Violated | 4 | 6 | 4 |
| `editing-surface-is-reachable` | Not reached | Not reached | 2 | 1 | 2 |
| **Re-render and idempotency** | | | | | |
| `reconnect-render-fixed-point` | Violated | Violated | 2 | 1 | 1 |
| `rendered-output-rerender-fixed-point` | Violated | Violated | 3 | 2 | 1 |
| `post-capture-changes-survive-rerender` | Violated | Violated | 2 | 2 | 1 |
| `live-form-state-survives-render` | Violated | Violated | 8 | 10 | 4 |
| `failed-connect-recovery-keeps-current-content` | Violated | Violated | 1 | 1 | 2 |
| `direct-render-is-idempotent` | Violated | Violated | 2 | 2 | 1 |
| `rendered-markup-html-round-trip` | Violated | Violated | 1 | 1 | 1 |
| **The serialization boundary and the `example` value** | | | | | |
| `attribute-value-stays-inert` | Violated | Violated | 2 | 2 | 1 |
| `captured-content-reparse-adds-no-active-nodes` | Violated | Violated | 3 | 3 | 1 |
| `slotted-element-round-trip-fidelity` | Violated | Violated | 7 | 8 | 1 |
| `slotted-child-activates-once` | Violated | Violated | 2 | 2 | 1 |
| `example-text-matches-attribute` | Violated | Violated | 4 | 5 | 2 |
| `property-write-survives-upgrade` | Violated | Violated | 2 | 2 | 3 |
| `instance-update-isolation` | Violated | Violated | 2 | 4 | 1 |
| **Host environment, reveal and registration** | | | | | |
| `shared-debug-storage-cannot-block-render` | Violated | Violated | 5 | 4 | 2 |
| `renders-under-trusted-types` | Violated | Violated | 2 | 2 | 1 |
| `example-page-always-revealed` | Violated | Violated | 4 | 4 | 2 |
| `script-delivery-recovers-after-faults` | Satisfied | Satisfied | 0 | 0 | 2 |
| `demo-preserves-origin-debug-setting` | Violated | Violated | 2 | 2 | 1 |
| `one-observer-iff-connected` | Violated | Violated | 2 | 3 | 1 |
| `exported-class-matches-registry` | Satisfied | Violated (differs) | 1 | 1 | 1 |
| **Build, package and release** | | | | | |
| `build-emits-complete-artifact-set` | Violated | Violated | 2 | 2 | 1 |
| `package-exports-resolve-and-load` | Violated | Violated | 2 | 2 | 1 |
| `every-format-defines-element` | Violated | Violated | 2 | 2 | 2 |
| `consumer-install-runtime-deps` | Violated | Violated | 2 | 2 | 1 |
| `published-types-resolve` | Violated | Violated | 4 | 4 | 1 |
| `release-tag-implies-published-version` | Violated | Violated | 4 | 4 | 0 |
| **Test tooling** | | | | | |
| `green-test-run-means-assertions-ran` | Violated | Violated | 5 | 5 | 3 |
| `test-suite-rejects-broken-component` | Violated | Violated | 1 | 1 | 1 |
| **Guards for functionality not yet built** | | | | | |
| `event-namespace-agreement` | Satisfied | Satisfied | 0 | 0 | 1 |
| `removed-instances-are-reclaimable` | Satisfied | Satisfied | 0 | 0 | 2 |

## All faults

Kind `chaos` means the fault needs something injected into the environment, and the report carries a standalone script in `inject/`. "New" marks a fault that is not in the catalog.

### Authored content and load timing (13)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`authored-content-conserved`](authored-content-conserved.md) | High | logic | Chromium and WebKit |  | Text written directly inside the element is deleted on first render |
| [`authored-content-conserved--example-markup`](authored-content-conserved--example-markup.md) | High | logic | Chromium and WebKit |  | Markup in the example value can swallow every authored child |
| [`authored-content-conserved--host-held-references`](authored-content-conserved--host-held-references.md) | High | logic | Chromium and WebKit | new | A host loses control of its children after the first render |
| [`authored-content-conserved--paragraph`](authored-content-conserved--paragraph.md) | High | logic | Chromium and WebKit |  | The example attribute overwrites an authored paragraph before first render |
| [`definition-timing-confluence`](definition-timing-confluence.md) | High | chaos | Chromium and WebKit |  | A definition that arrives before the tag leaves every child outside the list |
| [`definition-timing-confluence--partial-capture`](definition-timing-confluence--partial-capture.md) | High | chaos | Chromium and WebKit |  | A definition between two children lists only the children parsed so far |
| [`host-operations-during-streaming-conserve-content`](host-operations-during-streaming-conserve-content.md) | High | chaos | Chromium and WebKit |  | Reconnecting the element while a child is half parsed truncates that child |
| [`host-operations-during-streaming-conserve-content--armed-by-move`](host-operations-during-streaming-conserve-content--armed-by-move.md) | High | chaos | Chromium and WebKit |  | One move while the page streams makes a later move delete the children that followed |
| [`mid-parse-upgrade-conserves-content`](mid-parse-upgrade-conserves-content.md) | High | chaos | Chromium and WebKit |  | An upgrade while a child is still being parsed destroys the rest of that child |
| [`attribute-connect-order-commutes`](attribute-connect-order-commutes.md) | Medium | logic | Chromium and WebKit |  | Setting example before connect rewrites an authored paragraph, setting it after does not |
| [`host-operations-during-streaming-conserve-content--self-moving-child`](host-operations-during-streaming-conserve-content--self-moving-child.md) | Medium | chaos | Chromium and WebKit |  | A slotted child that moves its host when it connects loses its own content |
| [`slotted-component-load-order`](slotted-component-load-order.md) | Medium | chaos | Chromium and WebKit |  | A child that renders into itself renders twice when it is defined first |
| [`slotted-component-load-order--markdown-area-newline`](slotted-component-load-order--markdown-area-newline.md) | Medium | chaos | Chromium and WebKit |  | A slotted `markdown-area` loses a leading newline when it is defined first |

### Editing and the submitted value (5)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`wrapped-editor-matches-bare-twin--extracted-editor-returns`](wrapped-editor-matches-bare-twin--extracted-editor-returns.md) | High | logic | Chromium and WebKit |  | An editor that the host took out of `<md-input>` comes back on the next move and submits twice |
| [`wrapped-editor-matches-bare-twin--mid-parse`](wrapped-editor-matches-bare-twin--mid-parse.md) | High | chaos | Chromium and WebKit |  | An `md-input` script that lands while its editor is half parsed cuts off the rest of the text |
| [`wrapped-editor-matches-bare-twin--text-lost-on-move`](wrapped-editor-matches-bare-twin--text-lost-on-move.md) | High | logic | Chromium and WebKit |  | Moving an `<md-input>` throws away the text typed into its editor |
| [`editing-surface-is-reachable`](editing-surface-is-reachable.md) | Medium | logic | Chromium and WebKit |  | A keyboard user cannot edit anything in an `<md-input>` |
| [`wrapped-editor-matches-bare-twin--late-script`](wrapped-editor-matches-bare-twin--late-script.md) | Medium | chaos | Chromium and WebKit |  | A late `md-input` script turns typed text into the reset default of the editor |

### Re-render and idempotency (17)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`live-form-state-survives-render--back-navigation`](live-form-state-survives-render--back-navigation.md) | High | chaos | Chromium and WebKit |  | Form values that the browser restores on Back are discarded when `<md-input>` upgrades |
| [`live-form-state-survives-render--beyond-value`](live-form-state-survives-render--beyond-value.md) | High | logic | Chromium and WebKit | new | A render drops chosen files, `indeterminate`, custom validity and the caret inside `<md-input>` |
| [`live-form-state-survives-render--first-connect`](live-form-state-survives-render--first-connect.md) | High | logic | Chromium and WebKit |  | Control values set before the first connect are lost when `<md-input>` renders |
| [`live-form-state-survives-render--late-script`](live-form-state-survives-render--late-script.md) | High | chaos | Chromium and WebKit |  | A late script discards what the user typed into the controls inside `<md-input>` |
| [`live-form-state-survives-render--outside-radio`](live-form-state-survives-render--outside-radio.md) | High | logic | Chromium and WebKit | new | A render inside `<md-input>` unchecks the radio the user picked beside it |
| [`live-form-state-survives-render--reconnect`](live-form-state-survives-render--reconnect.md) | High | logic | Chromium and WebKit |  | Moving an `<md-input>` resets every form control inside it |
| [`post-capture-changes-survive-rerender`](post-capture-changes-survive-rerender.md) | High | logic | Chromium and WebKit |  | Content a host added or edited after the first render is lost on a move |
| [`post-capture-changes-survive-rerender--removed`](post-capture-changes-survive-rerender--removed.md) | High | logic | Chromium and WebKit |  | Content a host removed comes back when the element moves |
| [`reconnect-render-fixed-point`](reconnect-render-fixed-point.md) | High | logic | Chromium and WebKit |  | Moving an instance that captured nothing nests its own output |
| [`rendered-output-rerender-fixed-point`](rendered-output-rerender-fixed-point.md) | High | logic | Chromium and WebKit |  | Cloning or reparsing a rendered instance nests the template once more |
| [`failed-connect-recovery-keeps-current-content`](failed-connect-recovery-keeps-current-content.md) | Medium | chaos | Chromium and WebKit |  | After a failed first render, recovery shows stale children |
| [`live-form-state-survives-render--move-before`](live-form-state-survives-render--move-before.md) | Medium | logic | Chromium only |  | `moveBefore` on an `<md-input>` loses focus, which the method exists to keep |
| [`live-form-state-survives-render--upgrade-focus`](live-form-state-survives-render--upgrade-focus.md) | Medium | chaos | Chromium and WebKit |  | The upgrade of `<md-input>` takes keyboard focus away from the control the user is in |
| [`rendered-markup-html-round-trip`](rendered-markup-html-round-trip.md) | Medium | logic | Chromium and WebKit |  | Rendered inside a paragraph, the element does not survive an HTML round trip |
| [`rendered-output-rerender-fixed-point--growth`](rendered-output-rerender-fixed-point--growth.md) | Medium | logic | Chromium and WebKit |  | A list of inputs built with innerHTML += grows with the square of its length |
| [`direct-render-is-idempotent`](direct-render-is-idempotent.md) | Low | logic | Chromium and WebKit |  | Calling render() before connect nests the template |
| [`direct-render-is-idempotent--authored`](direct-render-is-idempotent--authored.md) | Low | logic | Chromium and WebKit |  | Calling render() before connect deletes the authored children |

### The serialization boundary and the `example` value (21)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`attribute-value-stays-inert`](attribute-value-stays-inert.md) | High | logic | Chromium and WebKit |  | A string in the `example` attribute runs as script when the element renders |
| [`captured-content-reparse-adds-no-active-nodes--comment`](captured-content-reparse-adds-no-active-nodes--comment.md) | High | logic | Chromium and WebKit |  | Comment data inside a child becomes live markup |
| [`captured-content-reparse-adds-no-active-nodes--parsed-markup`](captured-content-reparse-adds-no-active-nodes--parsed-markup.md) | High | logic | Chromium and WebKit |  | Markup that is inert on the page runs script once the component renders it |
| [`captured-content-reparse-adds-no-active-nodes--raw-text`](captured-content-reparse-adds-no-active-nodes--raw-text.md) | High | logic | Chromium and WebKit |  | Text inside a `style` or other raw-text child becomes live markup |
| [`property-write-survives-upgrade`](property-write-survives-upgrade.md) | High | logic | Chromium and WebKit |  | A property set on a cloned or parsed element never reaches the attribute |
| [`property-write-survives-upgrade--held-script`](property-write-survives-upgrade--held-script.md) | High | chaos | Chromium and WebKit |  | A property set while the script is loading is lost, and so are later ones |
| [`example-text-matches-attribute`](example-text-matches-attribute.md) | Medium | logic | Chromium and WebKit |  | The paragraph shows a decoded version of the attribute value |
| [`example-text-matches-attribute--host-paragraph-overwritten`](example-text-matches-attribute--host-paragraph-overwritten.md) | Medium | logic | Chromium and WebKit |  | An `example` update overwrites a paragraph that the host added |
| [`slotted-child-activates-once`](slotted-child-activates-once.md) | Medium | logic | Chromium and WebKit |  | Slotted images take effect twice at the first render, others when the script is late |
| [`slotted-child-activates-once--repeats-on-move`](slotted-child-activates-once--repeats-on-move.md) | Medium | logic | Chromium and WebKit |  | Every move of the element repeats the effects of slotted images and components |
| [`slotted-element-round-trip-fidelity--leading-newline`](slotted-element-round-trip-fidelity--leading-newline.md) | Medium | logic | Chromium and WebKit |  | A `pre` or `textarea` child loses its first newline |
| [`slotted-element-round-trip-fidelity--list-item`](slotted-element-round-trip-fidelity--list-item.md) | Medium | logic | Chromium and WebKit |  | An `li` child leaves an empty list item in front of it |
| [`example-text-matches-attribute--carriage-return`](example-text-matches-attribute--carriage-return.md) | Low | logic | Chromium and WebKit |  | A carriage return in `example` becomes a newline when the element renders |
| [`example-text-matches-attribute--namespaced-attribute`](example-text-matches-attribute--namespaced-attribute.md) | Low | logic | Chromium and WebKit |  | An attribute in a namespace changes the displayed text |
| [`instance-update-isolation--prepended-instance`](instance-update-isolation--prepended-instance.md) | Low | logic | Chromium and WebKit |  | A rendered instance writes into an instance placed before its own paragraph |
| [`instance-update-isolation--unrendered-outer`](instance-update-isolation--unrendered-outer.md) | Low | logic | Chromium and WebKit |  | Setting `example` on an unrendered instance rewrites a nested instance |
| [`slotted-element-round-trip-fidelity--carriage-return`](slotted-element-round-trip-fidelity--carriage-return.md) | Low | logic | Chromium and WebKit |  | A carriage return in a child becomes a newline |
| [`slotted-element-round-trip-fidelity--context-elements`](slotted-element-round-trip-fidelity--context-elements.md) | Low | logic | Chromium and WebKit |  | Table parts and similar children lose their element |
| [`slotted-element-round-trip-fidelity--dom-only-nesting`](slotted-element-round-trip-fidelity--dom-only-nesting.md) | Low | logic | Chromium and WebKit |  | Nesting that markup cannot express is split into siblings |
| [`slotted-element-round-trip-fidelity--foreign-namespace`](slotted-element-round-trip-fidelity--foreign-namespace.md) | Low | logic | Chromium and WebKit |  | An SVG or MathML child without its root turns into an HTML element |
| [`slotted-element-round-trip-fidelity--plaintext`](slotted-element-round-trip-fidelity--plaintext.md) | Low | logic | Chromium and WebKit |  | A `plaintext` child swallows everything after it |

### Host environment, reveal and registration (18)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`shared-debug-storage-cannot-block-render`](shared-debug-storage-cannot-block-render.md) | High | chaos | Chromium and WebKit |  | Nothing renders when the document may not read storage |
| [`shared-debug-storage-cannot-block-render--invalid-pattern`](shared-debug-storage-cannot-block-render--invalid-pattern.md) | High | chaos | Chromium and WebKit |  | A `DEBUG` value that is not a valid pattern stops all rendering |
| [`example-page-always-revealed`](example-page-always-revealed.md) | Medium | chaos | Chromium and WebKit |  | The example page stays blank when its script does not arrive |
| [`example-page-always-revealed--guard-waits-for-component`](example-page-always-revealed--guard-waits-for-component.md) | Medium | chaos | Chromium and WebKit | new | The README page guard does nothing while the component script hangs before it |
| [`example-page-always-revealed--module-throws`](example-page-always-revealed--module-throws.md) | Medium | chaos | Chromium and WebKit |  | The example page stays blank when storage rejects a write |
| [`host-env-emit-options--composed-dropped`](host-env-emit-options--composed-dropped.md) | Medium | logic | Chromium and WebKit | new | `emit` and `dispatch` ignore `composed`, so events cannot leave a shadow root |
| [`one-observer-iff-connected--storage-fault`](one-observer-iff-connected--storage-fault.md) | Medium | chaos | Chromium and WebKit |  | Removing an element during a storage fault leaks its MutationObserver |
| [`renders-under-trusted-types`](renders-under-trusted-types.md) | Medium | chaos | Chromium and WebKit |  | Nothing renders on a page that enforces Trusted Types |
| [`renders-under-trusted-types--authored-paragraph-overwritten`](renders-under-trusted-types--authored-paragraph-overwritten.md) | Medium | chaos | Chromium and WebKit | new | After a render blocked by Trusted Types, `example` overwrites authored text |
| [`shared-debug-storage-cannot-block-render--slow-pattern`](shared-debug-storage-cannot-block-render--slow-pattern.md) | Medium | chaos | Chromium and WebKit |  | A `DEBUG` value with many wildcards freezes the page |
| [`shared-debug-storage-cannot-block-render--stale-example`](shared-debug-storage-cannot-block-render--stale-example.md) | Medium | chaos | Chromium and WebKit |  | A changed `example` is not shown while the debug logger fails |
| [`demo-preserves-origin-debug-setting`](demo-preserves-origin-debug-setting.md) | Low | logic | Chromium and WebKit |  | Visiting the demo overwrites the `DEBUG` setting of the origin |
| [`demo-preserves-origin-debug-setting--plain-build`](demo-preserves-origin-debug-setting--plain-build.md) | Low | logic | Chromium and WebKit |  | A production build of the demo deletes the `DEBUG` setting of the origin |
| [`exported-class-matches-registry--taken-name-throws`](exported-class-matches-registry--taken-name-throws.md) | Low | chaos | Chromium and WebKit |  | The import throws when some definitions already hold the tag name |
| [`host-env-emit-options--null-options`](host-env-emit-options--null-options.md) | Low | logic | Chromium and WebKit | new | `emit` and `dispatch` throw when the options are `null` |
| [`host-env-match-returns-element-or-null`](host-env-match-returns-element-or-null.md) | Low | logic | Chromium and WebKit | new | `MarkdownInput.match` throws for `document`, `window` and other event targets |
| [`host-env-on-emit-agree`](host-env-on-emit-agree.md) | Low | logic | Chromium and WebKit | new | `on('*')` is accepted but can never fire |
| [`one-observer-iff-connected`](one-observer-iff-connected.md) | Low | chaos | Chromium and WebKit |  | A child that moves its host on connect leaks a MutationObserver |

### Build, package and release (16)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`build-emits-complete-artifact-set`](build-emits-complete-artifact-set.md) | High | logic | no browser |  | `npm run build` exits 2 and never emits the minified JS or any CSS |
| [`consumer-install-runtime-deps`](consumer-install-runtime-deps.md) | High | logic | no browser |  | A clean install cannot resolve `@substrate-system/debug` |
| [`every-format-defines-element--cjs-interop`](every-format-defines-element--cjs-interop.md) | High | logic | Chromium and WebKit |  | The CommonJS build throws while it loads and never defines `md-input` |
| [`every-format-defines-element--node-load`](every-format-defines-element--node-load.md) | Medium | logic | no browser |  | Loading the package in Node throws `document is not defined` |
| [`package-exports-resolve-and-load`](package-exports-resolve-and-load.md) | Medium | logic | no browser |  | `require` of every minified subpath names a file that is never built |
| [`published-types-resolve`](published-types-resolve.md) | Medium | logic | no browser |  | TypeScript consumers get no types for the package |
| [`published-types-resolve--css`](published-types-resolve--css.md) | Medium | logic | no browser | new | Importing the stylesheet from TypeScript is a compile error |
| [`published-types-resolve--query-helpers`](published-types-resolve--query-helpers.md) | Medium | logic | Chromium and WebKit | new | `qsa` is typed as one element but returns a NodeList |
| [`release-tag-implies-published-version--branch`](release-tag-implies-published-version--branch.md) | Medium | chaos | no browser |  | If someone else pushed first, the tag is accepted and the branch is rejected |
| [`release-tag-implies-published-version--build`](release-tag-implies-published-version--build.md) | Medium | logic | no browser |  | A release pushes its tag first and builds after, so a failing build strands the tag |
| [`release-tag-implies-published-version--stylelint`](release-tag-implies-published-version--stylelint.md) | Medium | logic | no browser | new | No release can start: `npm version` stops at the stylelint step |
| [`build-emits-complete-artifact-set--partial-dist`](build-emits-complete-artifact-set--partial-dist.md) | Low | chaos | no browser |  | A build that fails part way leaves a partial `dist` that `npm pack` accepts |
| [`consumer-install-runtime-deps--unused`](consumer-install-runtime-deps--unused.md) | Low | logic | no browser | new | Three of four runtime dependencies are never imported by shipped code |
| [`package-exports-resolve-and-load--manifest`](package-exports-resolve-and-load--manifest.md) | Low | logic | no browser | new | The package manifest cannot be resolved through the package name |
| [`published-types-resolve--node16-cjs`](published-types-resolve--node16-cjs.md) | Low | logic | no browser |  | Even with a `types` condition, a `node16` CommonJS consumer does not compile |
| [`release-tag-implies-published-version--registry`](release-tag-implies-published-version--registry.md) | Low | chaos | no browser |  | A registry failure after the push strands the tag, and a rerun skips the version |

### Test tooling (6)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`green-test-run-means-assertions-ran`](green-test-run-means-assertions-ran.md) | High | logic | Chromium (`npm test`) |  | `npm test` exits 0 when a failing assertion comes after one second of silence |
| [`green-test-run-means-assertions-ran--cpu-throttle`](green-test-run-means-assertions-ran--cpu-throttle.md) | High | chaos | Chromium (`npm test`) |  | On a slow CPU the same failing test turns from red to green |
| [`green-test-run-means-assertions-ran--console`](green-test-run-means-assertions-ran--console.md) | Medium | logic | Chromium (`npm test`) | new | `console.warn` or `console.group` in tested code crashes the test runner |
| [`green-test-run-means-assertions-ran--no-assertions`](green-test-run-means-assertions-ran--no-assertions.md) | Medium | logic | Chromium (`npm test`) |  | `npm test` exits 0 when no assertion was evaluated at all |
| [`test-suite-rejects-broken-component`](test-suite-rejects-broken-component.md) | Medium | logic | Chromium (`npm test`) |  | The project test passes with a component that is never defined |
| [`green-test-run-means-assertions-ran--wording`](green-test-run-means-assertions-ran--wording.md) | Low | logic | Chromium (`npm test`) | new | A passing assertion whose message says "Failed" fails the run |

### Outside the catalog: documents, the DOM and hostile input (17)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`wild-dom-child-live-state-survives`](wild-dom-child-live-state-survives.md) | High | logic | Chromium and WebKit | new | Children lose listeners, canvas pixels and other live state at upgrade |
| [`wild-dom-child-shadow-root-survives`](wild-dom-child-shadow-root-survives.md) | High | logic | Chromium and WebKit | new | A child with a shadow root loses it, and all content inside it |
| [`wild-dom-child-top-layer-survives`](wild-dom-child-top-layer-survives.md) | Medium | logic | Chromium and WebKit | new | An open modal dialog or popover inside the element closes at upgrade |
| [`wild-dom-csp-nonce-style-child`](wild-dom-csp-nonce-style-child.md) | Medium | chaos | Chromium and WebKit | new | A `<style nonce>` child is blocked after the first render |
| [`wild-dom-csp-styled-child`](wild-dom-csp-styled-child.md) | Medium | chaos | Chromium and WebKit | new | Under a strict `style-src`, a child styled from script loses its styles |
| [`wild-dom-equal-write-mutates-nothing`](wild-dom-equal-write-mutates-nothing.md) | Medium | logic | Chromium and WebKit | new | Writing the current `example` value again replaces the text node |
| [`wild-dom-move-before-keeps-state`](wild-dom-move-before-keeps-state.md) | Medium | logic | Chromium only | new | `moveBefore` resets focus, scroll, popovers and dialogs in the element |
| [`wild-dom-named-element-clobbering`](wild-dom-named-element-clobbering.md) | Medium | logic | Chromium and WebKit | new | An element named `createElement` stops `md-input` from being defined |
| [`wild-dom-wrapped-globals`](wild-dom-wrapped-globals.md) | Medium | chaos | Chromium and WebKit | new | A wrapped `window.HTMLElement` silently stops the definition |
| [`wild-dom-child-characters-survive`](wild-dom-child-characters-survive.md) | Low | logic | Chromium and WebKit | new | NUL characters in children and in `example` are dropped or replaced |
| [`wild-dom-deep-child-keeps-depth`](wild-dom-deep-child-keeps-depth.md) | Low | logic | Chromium and WebKit | new | A child nested deeper than about 509 levels is flattened |
| [`wild-dom-nested-instances-scale`](wild-dom-nested-instances-scale.md) | Low | logic | Chromium only | new | In Chromium, instances nested 44 or more deep do not render |
| [`wild-dom-placement-independent`](wild-dom-placement-independent.md) | Low | logic | Chromium and WebKit | new | A `<form>` child disappears when `<md-input>` is inside a form |
| [`wild-dom-polluted-prototype`](wild-dom-polluted-prototype.md) | Low | chaos | Chromium and WebKit | new | A property named `value` on `Object.prototype` stops the definition |
| [`wild-dom-xhtml-page`](wild-dom-xhtml-page.md) | Low | logic | Chromium and WebKit | new | On an XHTML page, `example="a & b"` stops the element from rendering |
| [`wild-dom-xml-adoption`](wild-dom-xml-adoption.md) | Low | logic | Chromium and WebKit | new | Moving a rendered element into an XML document throws or breaks SVG |
| [`wild-dom-xml-first-connect`](wild-dom-xml-first-connect.md) | Low | logic | Chromium and WebKit | new | Children captured in an XML document gain an `xmlns` attribute |

### Outside the catalog: network and runtime (8)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`wild-env-outage-keeps-loaded-children`](wild-env-outage-keeps-loaded-children.md) | High | chaos | Chromium and WebKit | new | A frame that had loaded goes blank if the server fails before the script arrives |
| [`wild-env-content-reachable-without-script`](wild-env-content-reachable-without-script.md) | Medium | chaos | Chromium and WebKit | new | Authored content stays hidden for good when the script never arrives |
| [`wild-env-deep-link-target`](wild-env-deep-link-target.md) | Medium | chaos | Chromium and WebKit | new | A deep link into `<md-input>` loses its target when the script is late |
| [`wild-env-embed-script-order`](wild-env-embed-script-order.md) | Medium | chaos | Chromium and WebKit | new | The output of an embed script is lost when it runs after definition |
| [`wild-env-outage-keeps-loaded-sheet`](wild-env-outage-keeps-loaded-sheet.md) | Medium | chaos | Chromium and WebKit | new | A slotted stylesheet that had loaded is lost if the server fails before the script arrives |
| [`wild-env-revoked-blob-image`](wild-env-revoked-blob-image.md) | Medium | chaos | Chromium and WebKit | new | An image shown from an object URL breaks when the script arrives |
| [`wild-env-click-straddles-definition`](wild-env-click-straddles-definition.md) | Low | chaos | Chromium and WebKit | new | A click is lost when the script arrives between press and release |
| [`wild-env-text-selection`](wild-env-text-selection.md) | Low | chaos | Chromium and WebKit | new | Text the reader selected inside `<md-input>` is deselected when the script arrives |

### Reached through the user interface with Bombadil (6)

| Report | Severity | Kind | Engines | New | What goes wrong |
|---|---|---|---|---|---|
| [`bombadil-attribute-value-stays-inert`](bombadil-attribute-value-stays-inert.md) | High | logic | Chromium (Bombadil) |  | Text a user types into a field becomes elements at the next move |
| [`bombadil-hostile-debug-uncaught-error`](bombadil-hostile-debug-uncaught-error.md) | High | chaos | Chromium (Bombadil) |  | A bad DEBUG value in storage makes every move throw uncaught errors |
| [`bombadil-reconnect-render-fixed-point`](bombadil-reconnect-render-fixed-point.md) | High | logic | Chromium (Bombadil) |  | One click that moves an empty instance nests its own output |
| [`bombadil-rendered-output-rerender-fixed-point`](bombadil-rendered-output-rerender-fixed-point.md) | High | logic | Chromium (Bombadil) |  | One click that clones an instance makes it larger than its content allows |
| [`bombadil-editing-surface-is-reachable`](bombadil-editing-surface-is-reachable.md) | Medium | logic | Chromium (Bombadil) |  | No keyboard or pointer input ever changes the content of an instance |
| [`bombadil-example-page-revealed-lost-script`](bombadil-example-page-revealed-lost-script.md) | Medium | chaos | Chromium (Bombadil) |  | The example page stays invisible when its script does not arrive |

## Properties that pass

118 tests pass in the fresh run. Most are siblings that step around a reported trigger, so they show where the component does hold. Listed by test id.

**Authored content and load timing** (14): `attribute-connect-order-commutes--after`, `attribute-connect-order-commutes--no-paragraph`, `authored-content-conserved--host-late-children`, `authored-content-conserved--moving-child`, `authored-content-conserved--no-overwrite`, `definition-timing-confluence-after-parse`, `host-operations-during-streaming-conserve-content-inert`, `host-operations-during-streaming-conserve-content-late`, `host-operations-during-streaming-conserve-content-quiet`, `lifecycle-outcomes-reached`, `lifecycle-outcomes-reached-built`, `mid-parse-upgrade-conserves-content-no-open-child`, `slotted-component-load-order-idempotent`, `slotted-component-load-order-markdown-area-solid`

**Editing and the submitted value** (6): `editing-surface-is-reachable-control`, `editing-surface-is-reachable-explore`, `wrapped-editor-matches-bare-twin-anchors`, `wrapped-editor-matches-bare-twin-control`, `wrapped-editor-matches-bare-twin-in-place-no-nul`, `wrapped-editor-matches-bare-twin-late-untouched`

**Re-render and idempotency** (11): `direct-render-is-idempotent--connected`, `failed-connect-recovery-keeps-current-content--empty`, `failed-connect-recovery-keeps-current-content--storage`, `live-form-state-survives-render-anchors`, `live-form-state-survives-render-beyond-value-example-write`, `live-form-state-survives-render-example-write`, `live-form-state-survives-render-outside-radio-example-write`, `post-capture-changes-survive-rerender--attributes`, `reconnect-render-fixed-point--captured`, `rendered-markup-html-round-trip--no-paragraph`, `rendered-output-rerender-fixed-point--authored`

**The serialization boundary and the `example` value** (10): `attribute-value-stays-inert-updates-only`, `captured-content-reparse-adds-no-active-nodes-escaped`, `example-text-matches-attribute-plain`, `example-text-matches-attribute-rewrite`, `instance-update-isolation-own-first`, `property-write-survives-upgrade-attributes`, `property-write-survives-upgrade-held-attributes`, `property-write-survives-upgrade-upgraded`, `slotted-child-activates-once-component-early`, `slotted-element-round-trip-fidelity-safe`

**Host environment, reveal and registration** (12): `demo-preserves-origin-debug-setting-silent`, `example-page-always-revealed-late-script`, `example-page-always-revealed-readme-guard-first`, `exported-class-matches-registry-visible-definition`, `host-env-emit-other-options`, `host-env-match-inside-elements`, `one-observer-iff-connected-ordinary-moves`, `renders-under-trusted-types-default-policy`, `script-delivery-recovers-after-faults`, `script-delivery-recovers-after-faults-same-url-import`, `shared-debug-storage-cannot-block-render-recovery`, `shared-debug-storage-cannot-block-render-valid-setting`

**Build, package and release** (6): `build-emits-complete-artifact-set-past-tsc`, `consumer-install-runtime-deps-with-debug`, `every-format-defines-element-esm`, `every-format-defines-element-node-dom`, `package-exports-resolve-and-load-not-min-cjs`, `published-types-resolve-found-esm`

**Test tooling** (4): `green-test-run-means-assertions-ran-console-other`, `green-test-run-means-assertions-ran-prompt`, `green-test-run-means-assertions-ran-wording-other`, `test-suite-rejects-broken-component-throws`

**Guards for functionality not yet built** (3): `event-namespace-agreement-model`, `removed-instances-are-reclaimable-collected`, `removed-instances-are-reclaimable-control`

**Outside the catalog: documents, the DOM and hostile input** (11): `wild-dom-build-routes-agree`, `wild-dom-characters-survive-no-nul`, `wild-dom-document-write`, `wild-dom-named-element-clobbering-others`, `wild-dom-nested-instances-scale-shallow`, `wild-dom-placement-independent-no-form`, `wild-dom-polluted-prototype-others`, `wild-dom-translated-content-updates`, `wild-dom-wrapped-globals-others`, `wild-dom-xhtml-page-children`, `wild-dom-xml-adoption-html-only`

**Outside the catalog: network and runtime** (11): `wild-env-cut-script-all-or-nothing`, `wild-env-cut-script-all-or-nothing reached both outcomes`, `wild-env-failed-delivery-inert`, `wild-env-history-restore`, `wild-env-history-restore reached the back/forward cache`, `wild-env-load-modes-agree`, `wild-env-render-during-unload`, `wild-env-runtime-pressure`, `wild-env-service-worker-delivery`, `wild-env-settled-page-state`, `wild-env-strict-policy`

**Reached through the user interface with Bombadil** (7): `bombadil-editing-probe-control`, `bombadil-example-page-quiet`, `bombadil-example-page-revealed`, `bombadil-example-page-revealed-late-script`, `bombadil-host-operations-raise-no-error`, `bombadil-moves-stay-bounded`, `bombadil-reconnect-authored-children`

**Reachability anchors and checks of the fault injector** (23): `a gate holds the rest of a document until it is opened`, `a scope can replace the script and count its requests`, `a truncated script is a complete response with a cut body`, `anchor`, `anchor`, `anchor`, `anchor`, `both definition orders were reached`, `every creation route was reached`, `every definition order was visited`, `every lifecycle outcome was visited`, `every risky interleaving was visited`, `hidden content of each kind was reached`, `host-env anchor`, `host-env anchor`, `host-env anchor`, `host-env anchor`, `host-env anchor`, `host-env anchor`, `release anchors were reached`, `runner anchors were reached`, `the child was defined first in some case`, `the shared page defines and renders the component`

## How to run

Tests are TypeScript, run directly by Node 26 with its built-in test
runner. Hegel runs in Node and drives a real browser through
Playwright; a local server in `test/chaos/harness/server.ts` controls
how every byte is delivered.

```sh
# The whole suite on Chromium. 30 to 45 minutes. It exits 1, because
# the failing properties are the findings.
node --test --test-concurrency=3 test/chaos/*.test.ts

# One file
node --test test/chaos/rerender.test.ts

# The same file on WebKit
CHAOS_BROWSER=webkit node --test test/chaos/rerender.test.ts

# Replay one failure from its blob (the command is in each report)
CHAOS_REPRO='<test id>=<blob>' node --test test/chaos/<file>.test.ts

# Show a chaos fault without Hegel. Exits 1 when it reproduces.
node .scratch/faults/inject/<report name>.ts
```

| Variable | Meaning |
|---|---|
| `CHAOS_CASES` | Cases per property when the property sets no count of its own. Default 100. |
| `CHAOS_SEED` | Unset: a fixed seed per property, so a rerun finds the same failure. `random`: fresh entropy. A number: a different repeatable run. |
| `CHAOS_REPRO` | `<test id>=<blob>`: replay that failure and skip every other property. |
| `CHAOS_TRACE_DIR` | A failing property writes its Hegel report to `<dir>/<test id>.hegel.txt`. |
| `CHAOS_BROWSER` | `chromium` (default) or `webkit`. |

Two files use a fixed port and fail if something else holds it:
`tooling.test.ts` needs 8123 (the port `tapout` listens on) and
`bombadil.test.ts` needs 4173. Bombadil repro commands are in the
`bombadil-*` reports and replay a trace with
`bombadil browser test --reproduce`.

## Limits

- **Firefox was not run.** The Firefox build in the local Playwright
  cache does not work with the installed Playwright (1.66.1), and no
  browser was downloaded. Chromium ran as cached headless shell 1255
  and WebKit as cached build 2388, both older than the builds this
  Playwright expects.
- **Not everything runs on WebKit.** Release and tooling properties
  involve no browser or only the one `npm test` uses, Bombadil drives
  Chromium only, forced garbage collection needs Chromium, and this
  WebKit build has no `moveBefore`.
- **The suite is not type-checked.** Node strips the types at run
  time. `tsc -p test/chaos/tsconfig.json` reports missing Node type
  definitions (`@types/node` is not installed) and about 50 real type
  errors in 13 test files, mostly in the typing of code passed to
  `page.evaluate`.
- **A few tests observe layout or visibility**, which is close to the
  house rule against testing CSS. They compare an `<md-input>` with a
  `<div>` twin and assert no style value:
  `wild-env-content-reachable-without-script` (whether the text is
  shown), the two `wild-dom-csp-*` properties (element height) and the
  Bombadil probes (bounding boxes). Drop them if the rule is meant
  more strictly.
- **Case counts are modest where a case costs a navigation or a
  build.** Navigation-heavy properties run 12 to 50 cases, release
  properties 2 to 8. A count set on a property overrides
  `CHAOS_CASES`. The cheap in-page properties were also run at 1000
  or more random cases while hunting.
- **Bombadil exploration cannot be seeded** in version 0.8.1, so a
  fresh Bombadil run explores differently each time. The saved traces
  replay.
- **Not tested:** IME composition, `hidden="until-found"`,
  `designMode`, the Sanitizer API, scoped custom element registries,
  subclasses of the exported class, prerendered pages, browser
  autofill, and a real framework managing the children (plain DOM
  operations stood in for one).
- **One claim is unverified.** The reviewer suggested that a first
  `npm publish` of this scoped package would be rejected for lack of
  `publishConfig.access`. That depends on the registry and could not
  be checked offline; it is recorded in the Notes of
  [`release-tag-implies-published-version--registry`](release-tag-implies-published-version--registry.md).
- **The catalog's evidence is corrected in one place.** For
  `slotted-child-activates-once` the evidence file counted two
  requests for an iframe in both definition orders. Counted by `load`
  events in the page, an iframe repeats only when `md-input` is
  defined after it.

## Decisions for the owner

The reports ask many questions. They reduce to these.

1. **Should authored nodes be moved into the template instead of
   being serialized and parsed back, and should a reconnect render
   again at all?** This is the first root cause above. It decides more
   reports than every other question together, and it is the catalog's
   own first open question (keep the capture-and-render scaffold, or
   replace it with a wrapper around `markdown-area`).
2. **Is `example` text or HTML, and will it survive a rewrite?** The
   reports assume text. The catalog marks eight properties as about
   the scaffold only; 14 reports fall under them.
3. **What may go between the tags?** Bare text as the markdown value,
   an authored `<p>`, form controls, a `markdown-area`, active embeds
   (frames, stylesheets, scripts), table parts and list items, nested
   `md-input`. Most Low and Medium reports are sized by this answer.
4. **Which deployments are supported?** A definition that arrives
   before or during parsing (`async`, `import()`, an injected script),
   a property assigned before upgrade, clone, reparse and prerendered
   markup, an element moved before it is fully parsed, a direct call
   to `render()`.
5. **Which hosts are supported?** Pages that enforce Trusted Types or
   a strict `style-src`, XML documents, sandboxed frames, documents
   that may not read storage.
6. **Where does the storage guard belong**, in this package or in
   `@substrate-system/debug`, and is debug logging on the public demo
   intended? Catching the error alone does not fix the slow pattern.
7. **Should the upstream faults be filed upstream?** 13 reports have
   their cause in `@substrate-system/web-component` and 6 in `tapout`
   or the existing test.
8. **Packaging:** is CommonJS meant to stay supported, must the
   package load in Node without a DOM, should a failed build leave
   `dist` empty, and what must be proven before a release tag is
   pushed (ADR-007 records the current order)?
9. **Should the stylesheet's hiding rule have a way out when the
   script never arrives**, and should the README say the page guard
   must come before the component script? ADR-006 can be read either
   way.
10. **Should the two reachability tests stay in the suite, failing,
    until the editor exists**, which mutants must `npm test` catch,
    and does this suite replace `test/index.ts`?
