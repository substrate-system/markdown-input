---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# SUT Analysis: `@substrate-system/markdown-input` (`<md-input>`)

## Summary

The SUT is a single custom element, `<md-input>`, implemented by the
class `MarkdownInput` in `src/index.ts` (111 lines) on top of the
`WebComponent` base class from `@substrate-system/web-component`
0.0.56. The README describes it as "a web component for editing
markdown text" that "builds on markdown-area". The code is still the
template scaffold: it renders a `<p>` and a `<ul>` of the authored
children. It has no value, no form participation, no events, no
toolbar and no markdown handling.

There is no server, no network protocol, no persistence and no threads.
Everything that can go wrong goes wrong in one of four places:

1. **Lifecycle ordering in the browser**: when the element is defined
   relative to HTML parsing, the order of `attributeChangedCallback`
   and `connectedCallback`, and what happens on disconnect, reconnect,
   clone and reparse.
2. **The two write paths for the `example` attribute**: `innerHTML`
   interpolation in `render` and `textContent` in the change handler.
3. **The host environment**: blocked `localStorage`, a tag name that is
   already taken, a second copy of the module, a script that fails to
   load.
4. **Build and packaging**: the chained build stops early, and the
   `exports` map and dependency lists do not match what the build
   produces.

Scope for this analysis is this directory only, including the installed
dependencies in `node_modules/`. The analysis began on a working tree
with uncommitted changes (`src/index.ts`: class renamed from `Example`
to `MarkdownInput`; `package.json`: `@hegeldev/hegel` added). Those
changes were committed during the run, and `src/index.ts` and
`package.json` at the commit named above are identical to what was
analysed.

"Confirmed by experiment" below means the behavior was reproduced in
headless Chromium or Node against a throwaway build of the working
tree. Chromium was used for all of it; later evaluation and gap-fill
runs repeated some cases in WebKit, as their evidence files say. "By reading" means it follows from the
code but was not run.

## Components

| Component | Location | Role |
|---|---|---|
| `MarkdownInput` | `src/index.ts:21-109` | The element. Captures children, renders, reacts to `example`. |
| Registration | `src/index.ts:111` | `MarkdownInput.define()`, an import side effect. |
| `WebComponent` base | `node_modules/@substrate-system/web-component/dist/index.js` | `create()`, `define()`, `connectedCallback` (calls `render`), `attributeChangedCallback` (routes to `handleChange_<name>`), `emit`/`on`/`off`/`dispatch`, `qs`/`qsa`, `match`. |
| Debug logger | `node_modules/@substrate-system/debug` | `debug(...)` calls at `src/index.ts:47,64,73,93`. Reads `localStorage` on every call. |
| Stylesheet | `src/index.css` | `md-input:not(:defined) { display: none }` and a red background. |
| Example page | `example/index.html`, `example/index.ts` | Demo, and the page-level FOUCE guard with its 2000 ms timeout. |
| Build | `package.json` scripts | esbuild (CJS, ESM, bundled min ESM), `tsc` declarations, lightningcss. |
| Test | `test/index.ts` | One tapzero test, bundled by esbuild and run in a browser by `tapout`. |

Declared in `dependencies` but never imported by `src/`:
`@substrate-system/markdown-area`, `microtags`,
`@github/markdown-toolbar-element`.

## Architecture and data flow

The whole request path is: module import -> `define()` -> element
upgrade or creation -> `connectedCallback` -> capture -> `render` ->
observe.

1. **Import** (`src/index.ts:1-3,111`). Importing the module creates
   the debug logger and calls `MarkdownInput.define()`. The base
   `define` (`dist/index.js:152-199`) returns silently when
   `document.createElement('md-input').constructor !==
   window.HTMLElement`, otherwise it installs reflected-attribute
   accessors on the prototype and calls `customElements.define`.
2. **Attribute callback** (`src/index.ts:92-99`). For an element parsed
   with an `example` attribute, the browser calls
   `attributeChangedCallback` before `connectedCallback`. The handler
   looks up `this.qs('p')` and writes `textContent` to the first `<p>`
   it finds.
3. **Capture** (`src/index.ts:52-56`). On connect, if `#slotted` is
   empty, the element children are serialized with `outerHTML` into
   `#slotted`. Only `this.children` are read, so text and comment
   nodes are not captured.
4. **Render** (`src/index.ts:101-108`). `this.innerHTML` is assigned a
   template: `<div><p>${example ?? 'example'}</p><ul>` plus one
   `<li>` per captured string. Both the attribute value and the
   captured strings are interpolated without escaping.
5. **Observe** (`src/index.ts:61-69`). A new `MutationObserver` on
   `childList` is created on every connect. Its callback only logs.
6. **Disconnect** (`src/index.ts:72-76`). The observer is disconnected
   and the field nulled. `#slotted` is kept.

Serialization boundaries: `outerHTML` on capture and `innerHTML` on
render. Every element that crosses them is destroyed and recreated, so
node identity, event listeners and non-attribute state (an input's
typed value) do not survive.

## State

| State | Where | Lifetime | Notes |
|---|---|---|---|
| `#slotted:string[]` | private field | per instance, never reset | Empty means both "not captured yet" and "captured nothing". |
| `#observer` | private field | connect to disconnect | Overwritten without disconnecting if `connectedCallback` re-enters. |
| `example` attribute | DOM attribute | host controlled | Reflected by an accessor that `define()` installs on the prototype. |
| Rendered light DOM | element children | replaced on every connect | The component cannot tell its own output from authored content. |
| Custom element registry | per document, global | page lifetime | First definition of `md-input` wins. |
| `localStorage.DEBUG` | origin storage | persistent | Read on every `debug()` call. `example/index.ts:4-8` writes it. |

There is no persistence layer and nothing survives a page reload except
`localStorage.DEBUG`.

## Concurrency model

Single-threaded browser event loop. There are no locks, workers or
shared memory. The "concurrency" that matters is ordering, and the
orderings below were each confirmed by experiment unless marked.

**Definition versus parsing.**

- Defined after the document is parsed (the shipped module-script
  case): element children are captured and each lands in an `<li>`.
- Defined before the parser reaches the tag: `connectedCallback` runs
  with no children, renders an empty list, and the parser then appends
  the authored children after the rendered `<div>`, outside the list.
- Defined while the children are still arriving (a script between
  children, or the response paused mid-element): only the children
  parsed so far are captured. `#slotted` is then non-empty and never
  recaptured, so the later children stay outside the list for good.
  If the pause falls inside a child, the parser keeps appending into
  the child node that `innerHTML` just detached, and that text is lost
  outright (a `<pre>` split after its first line lost the rest).

Which load forms reach these orderings matters for test design. The
shipped `dist/index.min.js` is an ES module, so a classic `<script>`
cannot load it (it fails with "Unexpected token 'export'"). The
README's `<script type="module">` form is deferred and captured every
child at every delay tried. Early and mid-parse definition are
reachable with the shipped file and no re-bundling: an `async` module
script (external or inline), a dynamic `import()` from a classic
inline script, or an injected module script. Each of those lost
content in experiments. A workload that only uses the README form
passes every parse-order property vacuously.

**Attribute callback before connect.** For
`<md-input example="X"><p>mine</p></md-input>` upgraded after parse,
`handleChange_example` finds the authored `<p>`, overwrites "mine"
with "X", and the overwritten copy is what gets captured. If the
element is defined before parse there is no `<p>` yet and the authored
one survives outside the template. The same markup therefore yields
two different DOMs depending on load order.

**Property set before upgrade.** `el.example = 'early'` on a
not-yet-defined element creates an own data property. After upgrade it
shadows the prototype accessor: the first render shows the value, the
attribute stays null, and later property sets neither write the
attribute nor update the DOM.

**Reconnect, clone, reparse.**

- An instance with no authored element children that is moved in the
  DOM captures its own rendered `<div>` on the second connect, so the
  template nests inside itself once. After that `#slotted` is
  non-empty and the instance is stable.
- `cloneNode(true)` of a rendered element, or reparsing its serialized
  HTML (`innerHTML +=` on an ancestor), creates a fresh instance with
  an empty `#slotted` whose children are rendered output. Each such
  generation nests one level deeper, without bound.
- An instance with authored children that is moved re-renders from the
  strings captured at first connect: children appended later are
  discarded, in-place edits revert, and form state in slotted inputs
  is lost.

**Synchronous re-entrancy.** `render` assigns `innerHTML`, which
upgrades any custom elements inside the captured children
synchronously. A nested element whose own `connectedCallback` moves
the host re-enters the host's `connectedCallback` before the outer
call reaches `src/index.ts:61`. Two observers end up live and one
survives removal. If the nested element removes the host,
`disconnectedCallback` runs before the observer exists and the outer
call then observes a detached element.

**Example page ordering** (`example/index.ts`). The static imports
define the element before the guard at lines 28-35 runs, so
`whenDefined` is already resolved and the 2000 ms branch never decides
anything on the happy path. The timer is created by the same module
that imports the component, so any failure before line 28 (a failed
import, or `localStorage.setItem` throwing at line 5) means the timer
never starts.

## Claimed guarantees

These are claims the repo makes about itself. Each is a claim to test.
The "observed" column records what was seen in this analysis, not a
verdict that the guarantee holds in general.

### Safety claims

| # | Claim | Source | Observed |
|---|---|---|---|
| S1 | "Importing a component twice is safe." | `docs/adr/ADR-002-idempotent-registration.md:27` | No throw. The second copy's class is unregistered, lacks the `example` accessor, and `new` on it throws "Illegal constructor". |
| S2 | "The first registration wins silently." | ADR-002:29 | Consistent. A foreign `md-input` defined first leaves the element empty with no error. |
| S3 | "Attributes are the source of truth." | `docs/adr/ADR-004-attributes-as-state.md:17` | Contradicted by the pre-upgrade property case and by the two write paths for `example`. |
| S4 | "The component works from plain HTML and from a framework that assigns properties." | ADR-004:47 | Contradicted for assignment before upgrade. |
| S5 | "The light DOM children as they were authored, captured before the first render replaces them." | `src/index.ts:38-41` | Text and comment nodes are dropped. Capture is empty or partial when definition precedes or interleaves with parsing. |
| S6 | "there may be nothing to query yet" (the handler's early return is enough). | `src/index.ts:85-87` | Contradicted when an authored `<p>` exists. |
| S7 | "Update the DOM in place rather than re-rendering." | `src/index.ts:81-83` | Consistent for attribute changes. Reconnect re-renders. |
| S8 | "A missing handler is silently skipped, and the component still re-renders." | `docs/GLOSSARY.md:54-55` | First half consistent. Second half contradicted: the base `attributeChangedCallback` never calls `render`. ADR-001 says the opposite. |
| S9 | "`create` sets both" `TAG` fields, so `emit` and `event()` agree. | `src/index.ts:13-19`, ADR-001 | Consistent by reading `create()`. The component emits no events today. |
| S10 | "This exposes ESM and common JS." | `README.md:35` | Both formats throw `document is not defined` when loaded in Node. |
| S11 | The build produces "ESM (`.js`) with `.d.ts` declarations". | `docs/adr/ADR-007-dual-format-distribution.md:17` | Declarations are emitted to `dist/src/index.d.ts`. `package.json` has no `types` entry. |
| S12 | "the right format is picked automatically"; `./min/*` is a subpath export. | ADR-007:20-21 | `./min/*` `require` maps to `./dist/*.min.cjs`, which no script builds. |
| S13 | `@substrate-system/web-component` "sits in `dependencies`, so consumers install it transitively." | ADR-001 | True for that package. `@substrate-system/debug` is imported at runtime and is only in `devDependencies`. |
| S14 | "`innerHTML +=` ... would ... re-capture their own rendered output." | `example/index.ts:10-13` | Consistent, and `test/index.ts:6` uses that pattern. |

### Liveness claims

| # | Claim | Source | Observed |
|---|---|---|---|
| L1 | "The base class calls `render` for us." | `src/index.ts:58`, ADR-001 | Consistent unless `debug('connected')` throws first. |
| L2 | "The `Promise.race` timeout reveals the page after two seconds even if a component never defines." | `docs/adr/ADR-006-fouce-mitigation.md:54`, `README.md`, `example/index.ts:22-23` | Holds only if the module that owns the timer runs to line 28. With a failed import or a throwing `localStorage` the page stayed at `opacity: 0`. |
| L3 | "Without JS the components never define, so reveal the page." | `example/index.html:16` | Covers disabled JS only, not JS that fails. |
| L4 | "The stylesheet hides `md-input` until the browser has defined it." | `README.md` | Consistent. If definition never happens the element stays hidden; there is no timeout at this layer. |
| L5 | "`npm version` alone performs a full release." | ADR-007:38 | Not run. `prepublishOnly` runs `build`, which currently exits non-zero. `postversion` pushes tags before publishing. |
| L6 | "element upgrade is asynchronous", so tests must `waitFor`. | `docs/adr/ADR-008-browser-tests.md` | For an already-defined tag, insertion upgrades synchronously. |

### Documents that disagree with each other

- GLOSSARY "Change Handler" requires `static observedAttributes`; ADR-004
  and `src/index.ts:23-29` say it is derived.
- GLOSSARY says attribute changes re-render; ADR-001 and the code say
  they do not.
- ADR-003 says "the template's constructor" reads children; there is no
  constructor, and `src/index.ts:50-51` argues against one.
- GLOSSARY, ADR-009 and the comment at `src/index.ts:13-18` still name
  the class `Example`. ADR-009 and GLOSSARY describe a `bin/cli.js`
  that is not in this repo.
- ADR-002 says registration goes through `define` from
  `@substrate-system/web-component/util`; `WebComponent.define` uses a
  separate `define` in `dist/index.js:152`.
- ADR-007 says `*.js` is in `.gitignore`; it is not.

## Failure-prone areas

Ordered by how much a real markdown input would suffer from each.

### F1. Authored content is not conserved

- Text and comment children are dropped at capture
  (`src/index.ts:53`). `<md-input># hello</md-input>` renders the
  placeholder and the text is gone. For a markdown input, text is the
  natural payload.
- Children parsed after `connectedCallback` are never captured.
- An authored `<p>` is overwritten by the attribute handler before
  capture (`src/index.ts:95-98`).
- Children with a restricted content model lose structure when wrapped
  in `<li>` and reparsed (`<tr>` loses its row and cells; an authored
  `<li>` becomes an empty `<li>` plus a sibling).

### F2. Rendering is not idempotent across the element's lifecycle

- Self-capture on reconnect, clone and reparse (see "Reconnect, clone,
  reparse").
- User state in slotted form controls is lost on every reconnect.
- Children added after first render are discarded on reconnect. The
  `MutationObserver` sees them and only logs.

### F3. The `example` value has two meanings

`render` treats it as HTML (`src/index.ts:103`); the change handler
treats it as text (`src/index.ts:98`). Confirmed by experiment:

- `example="<img src=x onerror=...>"` present at connect executes the
  handler.
- The same value set on a connected element is inert, and becomes
  executable when the element is later moved.
- A value such as `<div>q</div>` splits the `<p>` at render, and the
  stray nodes survive later updates.

### F4. A logger gates rendering

`debug('connected')` is the first statement of `connectedCallback`
(`src/index.ts:47`) and reads `localStorage`. Where storage access
throws (an iframe sandboxed without `allow-same-origin`), the callback
throws before capture and render. The element matches `:defined` and
is never rendered, so both FOUCE layers reveal a broken component.
"Defined" and "rendered" are different states and nothing in the code
distinguishes them.

### F5. Registration collisions are silent

- A foreign definition of `md-input`, or a second copy of this module,
  makes `define()` return early. The exported class is then not the
  class behind the tag: `instanceof MarkdownInput` is false and
  `new MarkdownInput()` throws.
- `isRegistered` tests `createElement(name).constructor !==
  HTMLElement`. A foreign element whose constructor throws produces an
  `HTMLUnknownElement`, which also counts as registered.

### F6. The page-level FOUCE guard can hide the page permanently

See L2. The timeout cannot fire if the module that creates it fails
first, and `<noscript>` does not apply when JS is enabled but broken.
The component stylesheet has the same shape at element scope: if the
script never defines the element, `:not(:defined)` hides the authored
content for good.

### F7. Observer lifecycle

An observer can outlive the element's connection, and an element can
hold an observer while detached. Two routes were confirmed by
experiment. One is re-entrancy (see "Synchronous re-entrancy"). The
other needs no re-entrancy: `debug('disconnected')` at
`src/index.ts:73` runs before the observer is disconnected at `:74`,
so when the logger throws (blocked storage, or an invalid
`localStorage.DEBUG` pattern) an ordinary `remove()` leaves the
observer attached, and the next connect overwrites `#observer` and
leaks the old one for good.

### F8. Build and packaging

All confirmed by experiment in a throwaway copy.

- `npm run build` stops in `build-esm`: `tsc --emitDeclarationOnly`
  exits with TS5011 under TypeScript 6 (`rootDir` must be set). The
  `&&` chain never reaches `build-esm:min`, `build-css` or
  `build-css:min`. CI (`.github/workflows/nodejs.yml`) runs
  `npm run build` before lint and tests, and `prepublishOnly` runs it
  before publish.
- Declarations that are emitted land in `dist/src/`, and there is no
  `types` field or condition, so a TypeScript consumer gets TS7016.
- `exports["./min/*"].require` targets a `.min.cjs` that is never
  built. `require.resolve` fails.
- `dist/index.js` and `dist/index.cjs` are unbundled and import
  `@substrate-system/debug`, a devDependency. A clean consumer install
  cannot resolve it. `dist/index.min.js` bundles it.
- Loading either format in Node throws `document is not defined` at
  module evaluation of the base class's `util.js`, before the
  `typeof window` guard in `define()` can run.
- `vite.config.js` sets `publicDir: '_public'` relative to
  `root: 'example'`, so the repo's `_public/` files are not copied into
  the demo build.

## Existing tests

`test/index.ts` has one test. It appends `<md-input>` with
`document.body.innerHTML +=` (the pattern `example/index.ts:10-13`
warns against), waits for the selector and asserts the element exists.
It covers no rendering, slotting, attribute, reconnect, event, CSS,
build-output or package-resolution behavior.

Mutation runs against a scratch copy of the test runner (confirmed by
experiment):

| Mutation | Test result |
|---|---|
| none | pass |
| `MarkdownInput.define()` removed | pass |
| `render () {}` | pass |
| `render` throws | fail (page error) |
| an assertion that fails immediately | fail |
| an assertion that fails after 3 seconds | pass, exit 0 |

The last row is a property of the runner: `tapout` declares the run
"auto-finished" after about one second without output, so a failure
that arrives later, including the 5 second timeout of `waitFor`, can be
reported as success. The runner also listens on a fixed port (8123), so
overlapping runs fail with `EADDRINUSE`, and any `console.error` fails
the run.

`npm test` bundles the test with esbuild and pipes it to `tapout`,
which needs a Playwright browser. Tests import from `src`, so nothing
tests the built output, the `exports` map or installation into another
project.

CI (`.github/workflows/nodejs.yml`) runs `npm install`,
`npm run build --if-present`, `npm run lint`,
`npx playwright install --with-deps`, then `xvfb-run npm test`, on
Node 22 with no tracked lockfile. Because the build step currently
exits non-zero, the later steps would not run (inferred from the local
build result; no CI logs were consulted). `gh-pages.yml` is
independent, deploys the example on every push to `main`, and its
`build-example` script passed locally.

Release path checks: `npm run lint` passes. `stylelint src/*.css`
fails (`no-descending-specificity` at `src/index.css:8`), so the
`preversion` hook would stop `npm version`.

`@hegeldev/hegel` (property-based testing) is in `devDependencies`.
Nothing imports it yet. `WIP.md` says a property list is being
generated with it.

## Bug history

The repository has eight commits and none is a bug fix. `CHANGELOG.md`
has no entries, there are no TODO or FIXME comments, and there is no
issue tracker content: `.scratch/` does not exist. There is no fix
history to mine. The only recorded "past mistakes" are comments that
explain a hazard:

- `example/index.ts:10-13`: `innerHTML +=` reparses the body and makes
  components recapture their output. Avoided in the example only. The
  test still does it, and the component has no guard against it.
- `src/index.ts:49-56`: capture children before render. The guard is
  `!this.#slotted.length`, which cannot tell an element authored empty
  from one not yet captured.
- `src/index.ts:12-19`: `static TAG` alone breaks event namespacing.
  `create` is used, so the hazard is avoided. No events exist yet.
- `src/index.ts:50-51`: constructor capture is unreliable. The same
  hazard applies to `connectedCallback` when definition precedes
  parsing.

Each of these is a hazard described by the authors, checked here
against the code, not a reported defect.

## External dependencies and integration points

- **Browser platform**: custom element registry, upgrade order,
  `MutationObserver`, the HTML parser's content-model rules,
  `localStorage`, Trusted Types (an enforced policy would make the
  `innerHTML` assignment in `render` throw; observed once, Chromium).
- **`@substrate-system/web-component` `^0.0.56`**: a caret on a
  `0.0.x` version pins exactly. The component relies on `create()`,
  `define()`'s accessor installation, and `attributeChangedCallback`
  routing.
- **`@substrate-system/debug`**: called on every lifecycle step.
- **The host page**: frameworks that assign properties, code that
  moves or clones elements, other bundles that ship this package, CSP,
  sandboxing.
- **Script and stylesheet delivery**: the JS and CSS are separate
  imports. Either can arrive without the other, late, or not at all.

## Antithesis fit

There is no server to partition and no process to kill, so the
standard network and node faults have one useful target: the delivery
of the script and stylesheet to a browser. Slow, reordered or dropped
responses from a static file server change when the element is defined
relative to parsing and whether the FOUCE guard's module runs at all.
Those are the timing-sensitive cases (F1 partial capture, F4, F6, and
the "same markup, different DOM" ordering).

Most of the remaining weaknesses are deterministic sequence bugs: a
given sequence of DOM operations always produces the same wrong DOM.
They need a workload that generates random operation sequences
(connect, move, clone, reparse, set attribute, set property, append
child, define early or late) and checks invariants after each step.
Antithesis can drive that workload and its random choices, but the
same properties are also in reach of a property-based test in a
browser. The catalog marks which properties depend on fault timing and
which only need sequence exploration.

Faults that map onto the host environment (blocked storage, a foreign
definition of the tag, a duplicate module copy, enforced Trusted
Types) are application-level and would be set up by the workload page,
not by the fault injector.

## Findings added during property discovery

Property discovery ran more experiments than the analysis passes did.
These results are recorded here because they change the picture above.
Each has a full trail in the named evidence file under `properties/`.

- **A logging setting can stop rendering on an ordinary page.** The
  debug logger builds a `RegExp` from `localStorage.DEBUG` without
  error handling. A value such as `(`, or a list with one bad entry
  such as `md-input,(`, makes `debug('connected')` throw, so F4 does
  not need a sandboxed frame
  (`shared-debug-storage-cannot-block-render`).
- **The CommonJS build does not work in a browser either.**
  `dist/index.cjs` bundled for a browser throws
  `(0 , import_debug.default) is not a function` and never defines the
  element. With Node unable to load either format, no `require` path
  was seen to work (`every-format-defines-element`).
- **The shadowed-property case outlives definition.** Elements created
  in a `<template>`, by `DOMParser`, or in an inert document are not
  upgraded until inserted, so a property write on them shadows the
  accessor even after `md-input` is defined
  (`property-write-survives-upgrade`).
- **Slotted children take effect twice.** An image, a custom-element
  child and an iframe inside `<md-input>` each loaded or connected
  twice, against once inside a plain `<div>`
  (`slotted-child-activates-once`).
- **Reparse changes the meaning of inert children.** `style`, comment,
  `xmp`, `noscript`, JSON `script` and `iframe` children built with
  safe DOM APIs came back different after the `outerHTML` then
  `innerHTML` round trip
  (`captured-content-reparse-adds-no-active-nodes`).
- **Growth under reparse is quadratic for lists.** 320 appends with
  `body.innerHTML +=` produced 205,440 elements and 5.3 MB of markup
  (`rendered-output-rerender-fixed-point`).
- **A failed render keeps a stale snapshot.** When `render` throws
  after capture, the next successful connect renders the old children
  and discards the current ones
  (`failed-connect-recovery-keeps-current-content`).
- **The rendered markup does not survive every placement.** Inside a
  `<p>`, the rendered `<div>` splits the paragraph when the page is
  serialized and reparsed (`rendered-markup-html-round-trip`).
- **The release hooks push before they build.** `postversion` runs
  `git push --follow-tags` and then `npm publish`, and the first build
  happens inside publish (`prepublishOnly`). A failing build leaves a
  pushed tag with no package
  (`release-tag-implies-published-version`).
- **The test command's exit code is not evidence.** With the element
  insertion removed, the repo's test exits 0 with no assertion run;
  six of six component mutants survive
  (`green-test-run-means-assertions-ran`,
  `test-suite-rejects-broken-component`).

## Provenance of findings

Six analysis passes covered the twelve SUT discovery focuses, grouped
because the SUT is one 111-line module:

- Architecture, state, product context: components, data flow, state
  table, F1, F2, F8.
- Concurrency: every ordering in "Concurrency model", F7, the example
  page ordering.
- Safety and liveness claims: the claims tables and the list of
  contradicting documents.
- Failure modes, external dependencies, unproven assumptions: F4, F5,
  F6, F8, the dependency list.
- Bug history and test strategy: "Existing tests", "Bug history".
- Wildcard: the "same markup, different DOM" confluence framing, the
  "defined is not rendered" distinction, the tag-versus-class
  divergence, the observation that the only test passes without the
  component.

F1, F2, F3 and the pre-upgrade property case were each found
independently by three or more passes.

## Assumptions

- Chromium was exercised throughout. WebKit was run for a few
  properties during evaluation and gap filling. Firefox was not run and
  may order callbacks or parse fragments differently in edge cases.
- The catalog targets the code as it is today. Properties about a
  toolbar or markdown handling would be vacuous now and are left out.
  An earlier version of this note also left out values and form
  participation. The wildcard evaluation showed those are testable
  today when the workload supplies the editor (a `markdown-area`
  slotted in `md-input`), and `wrapped-editor-matches-bare-twin` was
  added.
- Moving, cloning and reparsing a rendered element are treated as
  things a host page may legitimately do.
- Loading the package in Node (for SSR or tooling) is treated as
  something a consumer may attempt, because the README advertises
  `require`.

## Open Questions

- Should authored text content be preserved, and is it meant to become
  the input's initial markdown value? This decides whether text loss
  (F1) is the central defect or scaffold behavior to be replaced.
- Is the `example` attribute meant to accept HTML or plain text?
- Are definition-before-parse deployments (classic script, script in
  `<head>`, streamed or server-rendered markup) supported?
- Is importing the package in Node a supported target?
- How much of the scaffold lifecycle (capture, render through
  `innerHTML`, `handleChange_*`) is meant to stay? The README
  describes a markdown editor built on markdown-area, the code does
  not implement one, and three declared dependencies are unused, so
  the implementation is expected to change. Nothing in the repo says
  how. The catalog's overview marks each property as applying to the
  scaffold, to any implementation, or to the package, demo or tooling.
  An earlier version of this note said the content, idempotence and
  injection properties were written to stay meaningful after a change;
  the wildcard evaluation (W2) showed several of them name scaffold
  structure, and they were reworded or marked.

Answered during property discovery: a tag collision staying silent is
intended. ADR-002's Consequences section calls it an accepted trade
for import safety, so `exported-class-matches-registry` treats the
collision as a state to reach, not as a violation.
