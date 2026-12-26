# exported-class-matches-registry

## What led here

Coordination lens. The per-document custom element registry is the one
piece of global state that independent parties (this module, a second
bundled copy of it, a foreign module) write without agreeing. The loser
is not told. ADR-002 (`docs/adr/ADR-002-idempotent-registration.md:27-29`)
claims importing twice is safe and the first registration wins silently.

## Code

- `src/index.ts:111` calls `MarkdownInput.define()` as an import side
  effect and ignores the outcome.
- `define` in
  `node_modules/@substrate-system/web-component/dist/index.js` returns
  early when `isRegistered(name)`, i.e.
  `document.createElement(name).constructor !== window.HTMLElement`.
  The early return also skips installation of the reflected `example`
  accessor on the losing class's prototype.

## Property

With a single copy of the module, the class it exports is the class
`customElements.get('md-input')` returns. A later copy that loses
registration does not throw, does not change the registered class and does
not change rendered elements.

Scope follows ADR-002 (lines 25-32): the second implementation "is dropped
with no error", "an accepted trade for import safety". So a losing copy's
class differing from the registry is accepted behavior, to be reached, not
flagged. ADR-002's context calls double import something that "happens
easily with mixed ESM/CJS resolution, duplicate versions in a dependency
tree, or hot reload", so multiple copies are a realistic case.

## Observed (run, headless Chromium, built `index.min.js`)

Imported the bundle from two URLs (two module instances). Copy A:
registered, has the `example` accessor. Copy B: `B !== A`,
`customElements.get('md-input') !== B`, `el instanceof B` false,
`new B()` throws "Illegal constructor", `'example' in B.prototype` false.
Neither import threw or logged a page error.

Current code: SATISFIES the property as scoped (single copy agrees; a
second copy has no side effects, see the replay run below). The losing
copy's export does not match the registry, which ADR-002 accepts. The
foreign definition case was not rerun here (sut-analysis.md S2 reports
it).

Consequence: two parts of one application that each bundle the package
disagree about which implementation runs. With differing versions, code
compiled against B drives elements that behave as A.

## Cross-document note (no separate property)

Each window has its own registry. An element adopted into an iframe keeps
its original definition (platform behavior), so one document can hold
`md-input` elements backed by different classes if the iframe loads its
own copy. The iframe-with-own-copy part is by reasoning, not run.

## Instrumentation

All MISSING from the codebase (per existing-assertions.md).

- Workload, single-copy pages:
  `assertAlways(customElements.get('md-input') === mod.MarkdownInput,
  'md-input exported class is the registered definition')`.
- Workload, after a second copy is imported:
  `assertAlways(noError && customElements.get('md-input') === first &&
  el.outerHTML === before, 'md-input duplicate module evaluation has no
  side effects')`.
- SUT side, after `src/index.ts:111`:
  `assertReachable('md-input registration lost to an earlier definition')`
  inside a branch `customElements.get('md-input') !== MarkdownInput`, so
  search can anchor on the losing path.

## Open Questions

- One question was added during gap filling. It is listed in the
  "Additional evidence" section further down, with its log.

## Additional evidence (focus: Protocol Contracts)

Run in headless Chromium against the built `index.min.js`.

- Single copy: `createElement('md-input') instanceof MarkdownInput`,
  `new MarkdownInput() instanceof MarkdownInput` and
  `customElements.get('md-input') === MarkdownInput` were all true.
- Foreign definition first (rerun here): `el instanceof MarkdownInput`
  false, `new MarkdownInput()` throws "Illegal constructor",
  `typeof el.emit` is `undefined`. No page error at import.
- Two copies: an `addEventListener(B.event('z'))` listener still fired
  for `el.emit('z')` on an element backed by copy A. Event names survive
  a copy collision; class identity does not.
- Type contract: `HTMLElementTagNameMap['md-input']`
  (`src/index.ts:5-9`) tells a TypeScript consumer that
  `createElement('md-input')` is a `MarkdownInput`. Under a collision
  that type is false, and `el.emit(...)` type-checks then throws.
- Masked error: `define()` returns `undefined` on both success and skip,
  so `src/index.ts:111` cannot tell them apart without asking the
  registry.

## Additional evidence (focus: Version Compatibility)

Run, headless Chromium, `index.min.js` imported from two URLs:

- `class Sub extends B.MarkdownInput` (B is the losing copy), defined under
  another tag: `el.example = 'v'` leaves the attribute null and the
  rendered text stays `example`. The same with copy A sets the attribute.
  So a losing copy is broken for subclassing too, not only for
  `instanceof` and `new`.
- Both copies here were the same version. With two versions the first to
  evaluate supplies all behavior, so which version runs depends on script
  arrival order (network latency faults can reorder two `async` script
  tags). That version-skew ordering is reasoning, not run.
- Nothing exposes a version at runtime (no static field or attribute), so a
  workload must tag builds itself to tell which copy won.

## Additional evidence (focus: Idempotency and Replay)

Replay framing of the ADR-002 claim "Importing a component twice is
safe". Ran (headless Chromium 1255, built `index.min.js`): re-importing
the same URL returned the cached namespace; importing a second URL
(`?copy=2`) with a rendered element on the page threw nothing, left the
tag's class unchanged and left the element's `outerHTML` unchanged. So
the no-side-effects half is satisfied, and only export identity differs
for the losing copy, which ADR-002 accepts. The assertion for this half is
listed under Instrumentation (MISSING). Not run: a second copy arriving
during parsing.

### Investigation Log

#### Is a silent loss acceptable?

- Examined: `docs/adr/ADR-002-idempotent-registration.md`, `src/index.ts:111`, `docs/adr/INDEX.md`.
- Found: ADR-002 Consequences: "The first registration wins silently. If two different implementations claim the same tag name, the second is dropped with no error ... This is an accepted trade for import safety." (It names the `web-component/util` `define`; the code uses `WebComponent.define`, which behaves the same way.)
- Not found: Any statement about the exported class identity, `instanceof` or subclassing for the losing copy.
- Conclusion: Resolved: yes. Invariant narrowed; the collision is a reachability goal.

#### Are multiple copies or versions on one page realistic?

- Examined: ADR-002 Context.
- Found: "A published component cannot control how many times it is imported"; double import "happens easily" with mixed ESM/CJS, duplicate versions or hot reload.
- Not found: Field data on how often it happens.
- Conclusion: Resolved: the repo treats it as realistic.

## Additional evidence (evaluation gap: foreign definition and version skew)

Sources: `evaluation/coverage-balance.md` finding 11 and
`evaluation/wildcard.md` W8, first bullet. HEAD 73a30d8.

Ran in headless Chromium 159 (shell revision 1255) and Playwright WebKit
27.2 (revision 2388), same results in both, one pass of each case (async
ordering: 3 per direction). Driver and fixtures:
`scratchpad/exp-gap-registry/run.cjs` (session scratch, may be cleared).
Foreign cases used the built `index.min.js`. Skew cases used `v1.js`
(unmodified `src/index.ts`) and `v2.js` (a modified copy adding a `value`
accessor, a `<textarea>` and `class="v2"` on the wrapper), both bundled
with the repo's esbuild. `v2` is synthetic: no newer release exists.

### Foreign definition first, benign

A classic script defined `md-input` with an unrelated class; the bundle was
then imported with `import()`, with and without a parsed
`<md-input example="hi"><span>x</span></md-input>` on the page.

- `import()` fulfilled; no error during import.
- `customElements.get('md-input')` returned the foreign class.
- The foreign constructor ran once during import (`isRegistered` calls
  `createElement`). So import is not free of effects on a foreign class
  whose constructor has side effects.
- Existing elements: same nodes, same markup, zero mutation records.
- `new MarkdownInput()` threw `TypeError`. `createElement('md-input')`
  returned a foreign instance, `instanceof MarkdownInput` false,
  `emit` undefined.
- Nothing of this component rendered. `el.example` was `undefined`: the
  reflected accessor was installed on neither class.

An `Always` is warranted. ADR-002 Decision says `define` "returns without
throwing if the name is taken", and Consequences says "The first
registration wins silently. If two different implementations claim the same
tag name, the second is dropped with no error". Silence and no-throw are
claimed behavior, and no existing `Always` checks them on this path (the
duplicate-copy one covers only a second copy of this module).

### Foreign definition first, hostile

- Constructor throws: `import()` still fulfilled and the registry kept the
  foreign class. On a page with no `md-input`, one uncaught
  `foreign ctor` error was reported on `window` during the import, from the
  `createElement` probe. `createElement('md-input')` returned
  `HTMLUnknownElement` and reported the error again. Parsed elements were
  `HTMLUnknownElement` too (they failed at the foreign upgrade, before the
  import). This confirms sut-analysis.md F5, second bullet: the failed
  probe element still counts as registered, so `define()` returns early.
- `connectedCallback` throws: import fulfilled with no error (the probe
  element is never connected). The page saw the error for each element the
  foreign class connected. The module played no part.

Oracle note: the check must be that `import()` fulfills, not that the page
reports no error. A `window` error or `pageerror` listener sees the foreign
constructor's error during import and would report a false violation.

### Version skew

| Observation | old then new | new then old |
|---|---|---|
| Registry and `whenDefined` give | old | new |
| Errors at either import | none | none |
| Element rendered before the second import | unchanged | unchanged |
| Losing export: `instanceof`, `new` | false, `TypeError` | false, `TypeError` |
| `el.value` on a fresh element | `undefined` | `''` |
| After `el.value = 'typed text'` | reads back `typed text`; no textarea; markup unchanged; own property | textarea holds it |
| Old API (`el.example = 'changed'`) | works | works |

- Old wins: code written for the newer API gets no error at any step. The
  read is `undefined`; the write creates a plain own property that reads
  back correctly, survives a move, and reaches nothing on screen. A
  write-then-read check in the application passes.
- New wins: old-API use worked here because `v2` is additive. A newer
  build that removed or changed something was not modeled.
- The losing export is unusable either way. Its prototype also lacks the
  `example` accessor. Its `value` member exists on the prototype, so
  checking the imported class (`'value' in B.prototype`) says the feature
  is present while the live element lacks it.
- Two `<script type="module" async>` tags: delaying either file by 200 ms
  at the server made the other build win, 3 of 3 in each direction. Which
  version runs follows arrival order. This closes the "reasoning, not run"
  note in the Version Compatibility section above.

The duplicate-copy assertion ("no side effects") held in both orders, so it
needs no change.

ADR-002 Context names "duplicate versions in a dependency tree", and
Consequences covers two different implementations: the second is dropped
silently and this "is harder to debug than a throw". It does not discuss
what the losing version's callers then see: a missing API, and writes that
are accepted and go nowhere.

### Added instrumentation

Both MISSING from the codebase.

- Workload, foreign-first pages (benign or hostile), around `import()`:
  `assertAlways(importFulfilled && customElements.get('md-input') ===
  Foreign && sameNodes && sameMarkup && mutationCount === 0,
  'md-input import under a foreign definition is inert')`. `Always`,
  because every such page must satisfy it. Snapshot by `outerHTML` string
  and node reference, not by cloning (a clone runs the constructor).
- Workload, skew pages, in the branch where the old build was imported
  first and is the registered class:
  `assertReachable('md-input older build registered ahead of a newer
  build')`. `Reachable`, because it states only that the search explored
  this ordering; which build wins is accepted behavior. The existing
  "registration lost" anchor cannot tell skew from a same-version copy.

The skew pages need a second, distinguishable bundle built as a fixture.
deployment-topology.md (as read) has only a same-build duplicate.

## Open Questions

- Should a newer build that loses registration to an older one be
  detectable (version marker, warning or error)? Today its callers'
  writes are silently ignored. If yes, this becomes an `Always` on skew
  pages ("the element has the newer API, or the mismatch is reported"),
  which current code would violate; if no, the `Reachable` is enough.
  `(needs human input)`

### Investigation Log

#### Should a losing newer build be detectable?

- Examined: ADR-002, `src/index.ts`, `define` and `isRegistered` in
  `web-component/dist/index.js`, skew runs above.
- Found: ADR-002 accepts that the second implementation "is dropped with no
  error". No version field, marker or warning exists.
- Not found: any statement about API differences between versions.
- Conclusion: open; an owner decision.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Gap fill (coverage 11, wildcard W8): foreign definition first (benign and throwing) and two differing builds on one page were run in Chromium and WebKit. Two assertions added: `Always` "md-input import under a foreign definition is inert" and `Reachable` "md-input older build registered ahead of a newer build". A foreign constructor that throws reports one uncaught error on `window` during import, so a "no page error" check would be a false violation. See "Additional evidence" above.
