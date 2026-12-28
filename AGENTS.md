<!-- redeye:start -->
## Agent skills

### Issue tracker

Issues are tracked as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout. See `docs/agents/domain.md`.
<!-- redeye:end -->

## Testing

- `npm test` is `test:types`, `test:ssr`, `test:dist`, `test:browser`,
  `test:generic`, then `test:hydrate`. The last three run in Playwright's
  Chromium.
- `test:dist` and `test:hydrate` each rebuild `dist/`, so do not run
  them at the same time. Build once, then run their second halves in
  parallel.
- `test:ssr` pipes a bundle of `test/ssr.ts` into `node -`. When esbuild
  fails, the pipe still exits 0 with no TAP output, so read the output
  when you run it alone. In `npm test`, `test:types` runs first and
  reports an import that does not resolve.
- `playwright` is pinned to an exact version because there is no
  lockfile. Each Playwright version needs its own browser revision, so a
  floating version fails with "Executable doesn't exist" when npm picks
  up a new release. To move the pin, install its browser first with
  `npx playwright@<version> install chromium-headless-shell`. Keep the
  version inside the range `tapout` asks for, so both share one copy.
- `tapout` listens on a free port for each run, so worktrees can test at
  the same time.
- `npm test -- <args>` passes the arguments to `tapout`, because the
  `test` script ends in `--`. Arguments reach only the last command of a
  script, so keep a `tapout` run last.
- A browser run ends on tapzero's TAP plan. Do not pass `--auto-finish`.
- `npm run test:chaos` is separate from `npm test`. It launches many
  browsers and takes minutes. For one area, run
  `node --test test/chaos/<name>.test.ts`.
- In a chaos page `window.__chaos.rendered(el)` is true when the host
  has one `<md-toolbar>` and one editor as children. Select the toolbar
  by its tag, not by `role="toolbar"`, which any element can have.
- In `test/chaos/rerender/lab.ts`, give the host and its bare twin a
  `lab.lane()` each and run the same steps on both, then compare
  `lab.read()` of the two. `lab.blank()` marks a whitespace-only host,
  the one accepted difference from the twin.
- A move inside one task does not tear a host down. Pass `wait` to
  `lab.move()`, or await `lab.settle()` while the host is out.
- `microtags` rebuilds a host that lost its toolbar or its editor when
  the host is connected again after a lasting removal. A move inside one
  task leaves such a host as it is. In a chaos page, check the result
  with `window.__chaos.rendered(el)`. The bare twin is no oracle for
  such a host, because it has no parts to lose. Compare the host's
  children with what the page left.
- A removal lasts only while the host is in no document. With `wait`, a
  `lab.move()` through another document, an iframe or a shadow root
  keeps the host connected, so it is not torn down.
- Rendered output cannot carry NUL, CR or a newline at the start of the
  value. After a rebuild, only the twin is a safe oracle for those.
- Chromium parses simple markup on a fast path that lets a `<button>`
  nest. Put an unknown element in control markup to avoid it.
- To see a chaos property fail, change `src/` for one run. The harness
  bundles `src/` as it is. Shrinking a failure can take minutes.
- `npm run test:types` checks `test/chaos` too, with its own config. To
  find unused locals there after moving or deleting a helper, run
  `npx tsc --noEmit --noUnusedLocals -p test/chaos`. Do not loop over
  the files with a `--test-name-pattern` that matches nothing: `before`
  hooks still run, and `bombadil.test.ts` takes minutes.
- For delivery timing use `contentMatchesTwin()` or `matchesTwin()` from
  `test/chaos/load-timing/lib.ts`. They run one schedule on `<md-input>`
  and on a bare twin, in two pages at once, and compare the editors.
- `<md-input>` drops whitespace that is all it holds when it is defined,
  and the twin keeps it. Filter such splits out with `blankAt()`.
- The editor restyles in an animation frame, and that detaches a child
  the parser still has open, so the rest of the child's text is lost.
  The bare twin does the same. Wait for the frames before you act on a
  parked page. WebKit runs frames unpredictably there, so
  `timingContext()` replaces them with a timer on WebKit.
- Hegel shrinks a failure for minutes. To see a failure soon, run one
  test id under `timeout`, with a small `CHAOS_CASES`.
- In `test/chaos/editor-forms/` the side pages hold an `<md-input>` and
  its bare twin in two forms. Apply attributes and moves to the host, and
  read from the editor. Only one element has focus, so compare focus one
  side at a time, or in two pages.
- In WebKit a typed space becomes a plain or a no-break space, depending
  on whether the editor has restyled since the last key. Type one key at
  a time and wait for the frames between them.
- Playwright's `click()` waits for animation frames, so it can hang on a
  parked WebKit page. Focus the control and press keys.
- A browser matches the forms of a page it returns to by their action and
  their first named controls. Give each form its own `action`. WebKit
  saves form state only for a document that finished loading.
- An `<md-input>` that renders after the browser restored a form does not
  get its editor's text back, and a bare twin does. `microtags` renders
  through `document.importNode()`, which upgrades the editor before it is
  connected, and browsers restore no such element.
- `test/chaos/tsconfig.json` extends the root config. It sets its own
  empty `exclude`, because it would otherwise inherit the root's exclude
  of `test/chaos` and match no files.
- To check that a chaos test can fail, copy `src`, `test`,
  `package.json` and the `tsconfig*.json` files to a directory in
  `.redeye/`, break the copy and run the test there. `buildSut()`
  bundles the `src` next to the harness it is loaded from. Hegel
  shrinks a failure, so a mutant that hangs the page takes very long:
  stop it at the first failing case.
- `__chaos.errors` holds policy violations too, with the kind `csp`. The
  events are queued as tasks, so wait for a `setTimeout` of 0 before you
  read it.
- Chromium runs no module script in an XML document, and
  `document.execCommand()` throws there. Load the `iife` build with a
  classic script, and type with Playwright's keyboard.
- An XML document drops a host's content when it is only no-break spaces,
  and an HTML document keeps it. microtags tests `innerHTML.trim()`, and
  only HTML writes the character as an entity.
- `MarkdownArea.render()` takes the editor's attributes, `name` included,
  in `attrs`, while `MdInput.render()` takes them as props.
- In WebKit a bare editor from server markup has an empty `defaultValue`
  on an HTML page when it is defined before the parser reaches it.
- `CHAOS_REPRO='none=x' node --test test/chaos/<file>` lists a file's
  properties as skipped. It is a quick check that the file loads.
- Playwright's `page.clock` belongs to the whole context. A clock that
  one test pauses stops the timers of every later page, and a test that
  waits on `setTimeout` in the page then hangs. Pause a clock only in a
  context made for that test.
- `test/chaos/host-env/ssr.ts` runs `npm run start:ssr` in a copy of the
  repo. `copyRepo()` copies the files git knows, so `git add` a new file
  before you run a test that uses it.
- `useEditor()` in `test/chaos/wild-env/kit.ts` makes an editor's text
  bold, by the toolbar on `<md-input>` and by `format()` on a bare twin,
  and returns values to compare.
- The headless shell has no back/forward cache. Launch with
  `channel: 'chromium'` to test it.
- The WebKit build here reports mouse events at a scaled and shifted
  point on any page, so Playwright's `click()` and `hover()` miss. Move
  the mouse with `pointAt()` from the harness, which measures the error
  and takes it out, then call `page.mouse.down()` and `up()`.
- WebKit fires no click when a script moves the pressed text before the
  mouse is released, in plain DOM too. An upgrade moves the host's text
  and a bare twin's stays, so compare such a press with a plain element
  whose text is moved.
- Do not limit the time of a whole `npm test` run in a chaos test. Most of
  it is builds and type checks, and machine load decides it.
- An error in `setup` leaves the rendered markup in place, so a test
  that only compares markup misses it. Compare the length of
  `__chaos.errors` too.
- `test/chaos/tooling.test.ts` runs `npm test` in a copy of the repo and
  takes over ten minutes. To see results sooner, run groups of its tests
  at the same time with `--test-name-pattern`: each process has its own
  copy. The anchor test needs both `green-test-run-means-assertions-ran`
  and its `-prompt` test in the same process.
- `npm run test:chaos` takes 20 to 50 minutes for one engine, and
  `tooling.test.ts` decides that. On a loaded machine one of its runs of
  `npm test` takes a minute, not 15 seconds.
- A property whose case is a whole `npm test` sets `timeoutMs` with
  `timeFor(cases)` in `tooling.test.ts`. The default limit of a property
  is 600 seconds, and 15 such cases take longer under load.
- `node:test` starts the next test when one hits its time limit, and the
  work of the first goes on. `Project.run()` queues its runs for that
  reason: they all write into one copy. Do the same for any state that
  the tests of a file share.
- When a property times out, Hegel's report is cut off and the example
  it prints may come from that overlap. Find the limit before you read
  the example.
- The editor takes over what the parser added in a `MessageChannel` task
  and restyles in a frame. A `setTimeout` does not wait for that task,
  and WebKit can deliver it late under load. Send a message of your own
  after a timer, then wait for a frame, as `settle()` in the
  `wild-dom-document-write` test does.
- To see such a race, deliver every port message late with an init
  script that wraps `MessagePort.prototype.postMessage` in a timer. The
  weak wait then fails every time.
- `test:types` reports TS2307 in `test/chaos/bombadil/` when
  `@antithesishq/bombadil` is not installed. A ticket adds a dev
  dependency in its own worktree, so run `npm install` in the main
  checkout after a merge.
- On both engines the suite skips the `tapout` run with no assertion,
  which is filed upstream. On Chromium that is the only skip. On WebKit
  it also skips the Bombadil runs, the forced collection test,
  `moveBefore` and the back/forward cache anchor, each with a reason.
  WebKit reports two tests fewer, because one skipped test stands for
  the three forced collection tests.
- `Project.runSuite()` in `test/chaos/tooling/lib.ts` puts a suite in the
  last step of `npm test`, because only that step gets the arguments. When
  you add, rename or reorder a step of `npm test`, update `LAST_STEP`,
  `LAST_SUITE` and `EARLIER_SUITES` there.
- The mutants in `tooling.test.ts` name exact source text. When a change
  to `src/` makes one "not apply", update its `from`. A mutant has to
  type-check, or the compiler rejects it before any suite runs. An early
  `return` can break that, since TypeScript does not narrow unreachable
  code.
- On a loaded machine a property can fail with a `page.goto` timeout and
  the note "unconfirmed failure: failed 0 of 10 replays". The error is
  printed only when the whole file ends. Run the file again, and once
  with another `CHAOS_SEED`, before you look for a fault.
- `property()` takes a `skip` reason. `CHAOS_REPRO` still replays a
  skipped property.
- Skip a chaos property only for a fault inside a dependency. The reason
  names the issue file in that package's repo, and an `-others` twin that
  leaves out just the upstream cases keeps running.
- The package suites (`test/chaos/package*.test.ts`) read the exports map
  of the packed copy, so a new subpath is checked without a change there.
  A new condition goes in the `-conditions` test of `package.test.ts`. A
  new entry goes in `MINIFIED` and `ENTRIES` there, with the element
  classes it exports, and in `ENTRIES` of `package-types.test.ts`.
- A new build step goes in the list of failing steps in the `-partial`
  test of `package.test.ts`. Tools in `.bin` are counted per call, so a
  new `esbuild`, `tsc` or `lightningcss` call moves the numbers after
  it. A call number that is too high makes the test fail, but a missing
  one does not. A step that runs no tool is broken with `npmScript`.
- Use `check()` and `inParallel()` from `test/chaos/package/lib.ts` for a
  small fixed set of cases, and `property()` when inputs are drawn.
- `copyRepo()` copies what `git ls-files` lists, `test/chaos` included,
  because `npm test` type-checks it. To run a package suite
  on a broken copy of the repo, run `git init` and `git add -A` in it.
- Resolving in a clean install does not show an undeclared dependency
  that `markdown-area` also has. Compare the imports of the shipped files
  with `dependencies` for that.
- `types` in the root `tsconfig.json` turns off automatic `@types`
  loading for every config that extends it. Name a new ambient types
  package there.
- Keep `node` in that `types` list. Node suites under `test/` and all of
  `test/chaos` need it, but `npm test` stays green without it. After a
  change to the root `tsconfig.json`, run `node --test
  --test-name-pattern 'runs in Node' test/chaos/tooling.test.ts`.
- `test/chaos/bombadil.test.ts` runs its tests one after another. To see
  results sooner, run a few ids at the same time, each in its own process
  with `--test-name-pattern '^<id>:'`.
- Bombadil specs read DOM structure and the editor's value, never layout.
  For a click, use its default `clicks`, which finds the points itself.
  It clicks toolbar buttons too, so the text and the roving `tabindex`
  change between host operations. Compare the state just before an
  operation with the state just after it, as `keeps()` in
  `bombadil/ops.html` does.
- Bombadil's default `inputs` type only into an `<input>` or a
  `<textarea>`. Offer `PressKey` and `TypeText` in a spec to reach the
  editor, and type capitals to tell typing from a format command.
- A Bombadil run ends early when only met `eventually` properties are
  left. A spec with an `always` runs to its time limit.

## Upstream packages

- The rewrite builds on `@substrate-system/markdown-area` 0.0.6 and
  `microtags` 0.1.13. Both have been on npm since 2026-12-24, and they
  hold `format()`, the server, client and hydrate builds, the host
  content fix, and the Trusted Types and XML work. Entries in
  `.scratch/md-input-rewrite/learnings.md` that report a release as
  missing were written before that date.
- A caret range on a `0.0.x` version matches that one version, and
  there is no lockfile. To take a later `markdown-area` release, edit
  its range in `package.json`.

## Build and package suite

- `test:dist` builds, then tests `dist/` by the package's own name in
  fresh Node processes. It hides the build's output, so run
  `npm run build` alone to read an error from `tsc`.
- To check that a test in `test/dist.ts` can fail, change a file in
  `dist/` and run the suite without a build: `npx esbuild test/dist.ts
  --bundle --format=cjs --platform=node | node -`.
- Add a build step to `build:steps`. `build` runs it and removes `dist`
  when a step fails.
- The exports map has a block for each entry, before `./*`. The pattern
  would otherwise resolve `./toolbar` to the client build for everyone.
- A new client or hydrate entry goes in `esmOnly` in
  `scripts/build-cjs.mjs` and in the `build-esm:min` script. A server
  entry goes in neither. In `build-esm:min` a hydrate entry goes in the
  `esbuild` call that has `--conditions=hydrate`, or it bundles the
  client build of `markdown-area`.
- A new toolbar entry is three files, `src/toolbar-<name>.ts` with a
  `-server` and a `-hydrate` one. They only re-export
  `toolbar-define-full.ts`, or `toolbar-define-hydrate.ts` for hydrate,
  after `./engine.js` unless the entry is generic. It also needs a block
  in the exports map, the two build lists above, a row in `ENTRIES`, and
  a row in ADR-020 and in the README.
- Each package entry is one row of `ENTRIES` in `test/dist.ts`, which
  names its three builds and the element classes it exports. The checks
  of conditions, types, CommonJS and minified files run for every row and
  class. A new class also goes in `ELEMENTS` there.
- `src/define-full.ts` and `src/define-hydrate.ts` re-export all of the
  matching `src/toolbar-define-*.ts`, so an export added there is also one
  of the main entries. They import it for its side effect too, first,
  because the lint rule `import/first` forbids an `export` above imports.
- `FormatCommand` of `markdown-area` includes `underline`, which has no
  built-in button. TypeScript accepts `buttonHtml('underline')`, and it
  throws at run time.
- The generic modules load and render in Node with no engine registered.
  A build under `src/generic*.ts` or `src/toolbar-generic*.ts` must never
  import `./engine.js`.
- `test/hydrate.ts` tests the hydrate build in `dist/`, not `src/`.
  `test/build-hydrate.mjs` renders its page with the server build. Keep
  `_server-page.js` imported before the package, so that the parser's
  nodes are recorded before the host upgrades.
- `test/_package.d.ts` declares the package for that suite. Add an
  export there when the suite uses a new one.
- Each piece of server markup on that page is a constant: `define` in
  `test/build-hydrate.mjs` fills it in, and `test/_server-page.ts`
  declares it. Change both.
- To check that a test in `test/hydrate.ts` can fail, change a file in
  `dist/` and run it without a build: `node test/build-hydrate.mjs | npx
  tapout --html test/hydrate.html -t 60000`.
- tapout fails a run on any uncaught error, and Chromium calls window
  listeners in the order they were added, capture or not. To expect an
  error, stop it in an inline script of a page given with `--html`, as
  `test/hydrate.html` does. A listener in the bundle is too late.
- `src/` modules import each other as `./name.js`. Both CommonJS scripts
  rewrite only that form to `.cjs`.
- The types of `microtags` are for ES modules only.
  `scripts/build-cts.mjs` gives its imports a `resolution-mode`, and
  handles only `import { ... }` and side-effect imports of a subpath.
- `dist/css.d.ts` is an ES module declaration, so a CommonJS TypeScript
  file under `node16` cannot import `./css` (TS1479).
- `src/index.css` imports the editor's stylesheet by a relative path into
  `node_modules`, because the `lightningcss` command panics on a package
  name. It imports `src/toolbar.css` too. Every `build-css` script needs
  `--bundle`, or the paths ship in `dist`.
- The toolbar's rules go in `src/toolbar.css`, which also ships alone as
  `./toolbar/css`, so it must not import the editor's stylesheet. A new
  stylesheet needs a plain and a minified build step in `build:steps`,
  and exports placed before `./min/*` and `./*`.
- `npm test` does not run stylelint. After a change to a stylesheet in
  `src/`, run `npx stylelint src/*.css`. It wants `currentcolor` in lower
  case and `@import url("...")`.
- To start the demo without opening a browser, run `npx vite --open false
  --port <port> --strictPort`.

- `example-ssr/` imports the package by name and needs a build:
  `npm run start:ssr` does both, on port 8889 or `PORT`. Node runs its
  TypeScript as it is, so its files import each other as `./name.ts`.
  `rewriteRelativeImportExtensions` in `tsconfig.json` allows that.
- The chaos suite loads both demos. `host-env-demo.test.ts` counts the
  `<md-input>` hosts in `example/`, and `host-env-demo-ssr.test.ts` takes
  the first `<md-input>` and the first `<markdown-area>` of the page in
  `example-ssr/`. Put a bare editor after the `<md-input>` there.
- Importing the package also defines `<markdown-area>` and
  `<md-toolbar>`, so a page with a bare editor needs no other import. To
  render one on a server, import `MarkdownArea` from `markdown-area`.
- A new top-level TypeScript directory goes in `include` in
  `tsconfig.json` and in `exclude` in `tsconfig.build.json`, or the
  build fails on `rootDir`.

## Source and browser suite

- `src/engine.ts` must be the first import of an entry. The editor and
  the element both call `define()` when they load, and that needs a
  registered signal engine.
- Rendered markup holds no block element. A `<div>` in HTML text closes a
  `<p>` around the host and splits it. `<md-toolbar>` does not.
- `ctx.refs.editor` can go stale while the document loads: `src/adopt.ts`
  replaces the rendered editor with the one from server markup, and
  passes it to the callback in `setup()` in `src/element.ts`. Set up a
  new editor there too. A listener on the host looks up the parts for
  each event instead.
- The parser connects an element before it adds the children. An
  `<md-toolbar>` that is parsed after its definition is empty then, so it
  renders nine buttons, and the parser adds the served ones after them.
  `src/adopt.ts` drops such a toolbar inside an `<md-input>` and keeps
  the rendered one. The `stream()` test in
  `test/browser/server-markup.ts` adds nodes in the parser's order.
- `<md-input>` gives its toolbar `disabled` and `for` as attributes, by
  `toolbarAttrs()` in `src/forward.ts`, which render and setup share.
- microtags writes an empty attribute of a host tag without a value, as
  in `<md-toolbar disabled>`. Markup from `render()` with a boolean prop
  is therefore not well-formed XML. In the browser it always goes through
  the HTML parser.
- A bundle can hold one signal engine. A suite on another engine is a
  bundle of its own and imports only types from `src/index.js`, as
  `test/browser/_helpers.ts` does. `test/generic.ts` imports
  `_alien-engine.js` before the element.
- microtags throws "two signal engines" when a second copy of
  `@preact/signals-core` is registered, so `src/engine.ts` reuses a
  Preact engine that another copy of the package registered. It reads
  the record at `Symbol.for('microtags.engine')`; check that shape when
  you update `microtags`.
- microtags does not export its builder or ref types, so TypeScript
  cannot emit declarations for an unannotated `builder` or `MdInput`
  (TS2883). When a ref or prop changes, change the `Refs` type (or the
  props type) and the annotations in `src/element.ts` and
  `src/define-full.ts` with it.
- `test/index.ts` only imports the area modules in `test/browser/`. Put
  shared helpers in `test/browser/_helpers.ts`. `mount()` returns a
  container for the test to remove, and `twin()` puts both elements in
  `host.parentElement`.
- An error thrown while an element connects goes to the window `error`
  event, not to the caller. Listen there to test for it.
- In a browser test, `press()` clicks without moving focus. Call
  `button.focus()` first to test what a user's click does. Only one
  element has focus, so finish the steps on the editor and save its
  state before you put the bare twin through the same steps.
- Drive the editor's undo and redo with a synthetic `keydown` (Ctrl+Z,
  Ctrl+Shift+Z). It keeps its own history, not the browser's.
- A new forwarded attribute goes in `FORWARDED` in `src/forward.ts` and
  in `withProps()` in `src/element.ts`. A boolean one also goes in
  `BOOLEANS`. The `Props` type follows from those lists.
- `reflectProps()` writes each prop back to the host's attribute, since
  microtags reads the attributes again on a reconnect. Do not use the
  `reflect` option of microtags for this: it writes `undefined` as text,
  which turns a boolean attribute on.
- A cloned or parsed editor is a new node, so state about it in a
  `WeakMap` is gone. What has to survive a copy goes in the markup:
  `data-forwarded` on the editor names the attributes the host gave it.
  Render and setup both get it from `editorAttrs()`.
- A bare `<markdown-area>` reflects only its `name` property. To put a
  twin through a property write of another prop, write its attribute.
- `test/chaos/serialization.test.ts` models the host's attribute as well
  as the editor's. Change its `Model` when reflection changes.
- A prop that shares a name with an `HTMLElement` property of another
  type turns the whole host type into `never`. Leave it out of the props
  part of `MdInputElement`, as `spellcheck` is.
- Effects in `setup` also run in the browser right after a render, so
  they hide a render function that leaves something out. Test the first
  markup through `MdInput.render()` parsed into a `<template>`.
- `src/server.ts` and `src/index.ts` have the same contents. The build
  condition picks the matching `markdown-area` build: esbuild's
  `--platform=node` gives the server one. Export new things from
  `src/define-full.ts`, so that both entries have them.
- A page can add keys to `Object.prototype`. Give a record that is
  looked up by attribute name a null prototype, write options out in
  full, and do not pass an `import * as` namespace as a value: esbuild
  builds it with `for...in`, which then throws.
- An element's `name` on the page can hide any member of `document`. Call
  `globalThis.getSelection()` or `new Range()` instead where that works.
- `.setup()` in `src/define-full.ts` upgrades every host on the page, and
  microtags moves their nodes. State tied to those nodes has to be saved
  before that call, as `src/keep-selection.ts` does. In WebKit, set the
  end of a selection range in an editor before its start.
- WebKit cuts off a new selection at the edge of an editable element, but
  keeps one that was there before the element became editable. To select
  across two editors, take `contenteditable` away while you select.
- An error thrown while `src/` loads stops the import but not the
  upgrade, so hosts still render. Check `__chaos.errors`, not only the
  DOM.
- To test how server markup upgrades, parse `MdInput.render()` in a
  `<template>` and look at the host before you append it. Elements in a
  template do not upgrade, but `mount()` upgrades them at once.
- To test one area, bundle its module alone: `npx esbuild
  test/browser/<name>.ts --bundle | npx tapout --html test/index.html
  -t 60000`. The module has to import a value from `src/index.js`, or
  nothing defines the element. `test/browser/md-toolbar.ts` imports
  `src/engine.js` first instead, and then the toolbar's own module.
- `test/index.html` is the page of `test:browser`. It records every
  uncaught error in `window.pageErrors`, and hides only the error of the
  command `no-such-command` from tapout. To expect another error, extend
  the pattern there.
- An error thrown in an event listener goes to the window, and the code
  that dispatched the event goes on. A listener that takes over an event
  calls `preventDefault()` before anything that can throw. To test it,
  count the new entries of `window.pageErrors`.
- A listener for an event that is not in `HTMLElementEventMap` gets `ev`
  as `any`, with no compiler error. Name the event's type in a test, as
  `HTMLElementEventMap['md-toolbar:format']`, to check the declaration.
- `<md-toolbar>` declares no ref on purpose. With an `r.one` ref,
  microtags renders over the content that a page wrote in it.
- A script can dispatch a click on the icon inside a disabled `<button>`,
  and it bubbles to the toolbar. `button.click()` on the disabled button
  does nothing, so it does not test the handler's own `disabled` check.
- A new `<md-toolbar>` prop goes in `ToolbarProps` and in `withProps()` in
  `src/toolbar-element.ts`. When setup writes it on the buttons, the
  render function in `src/toolbar-define-full.ts` has to write it too.
- The toolbar modules (`src/toolbar-*.ts`) import only types from
  `markdown-area`, and never `src/engine.js`. A test that needs a target
  imports `@substrate-system/markdown-area/generic` itself.
- Read a button's tab stop with `getAttribute('tabindex')`. The
  `tabIndex` property is 0 on a button that has no attribute.
- Test whether a button can be used with `matches(':disabled')`. Its
  `disabled` property misses a `<fieldset disabled>` around it.
- `key()` and `isCurrent()` in `test/browser/_helpers.ts` send a key to
  the focused element and check the roving `tabindex`.
- To see which attributes `setup` writes, observe a mounted container,
  append the markup, and read `observer.takeRecords()` at once.
- A built-in button's markup is written in one place, `commandHtml()` in
  `src/toolbar-buttons.ts`. `buttonHtml()` adds no `tabindex`, and
  `builtInButtonsHtml()` does. `children` of `MdToolbar.render()` is
  markup and is written as it is, while `children` of `MdInput.render()`
  is text.
- In a render function `children` is either microtags' placeholder
  template, which stands for the page's own nodes and has to be written
  unescaped, or default value text, which `MarkdownArea.render()`
  escapes. Compare with the whole placeholder string, so that no other
  text is ever written as markup.
- When a new test passes at once, run it against a broken copy of `src`
  (copy `src` and the test module to a directory in `.redeye/` and
  bundle from there). Copies can run at the same time.
- Type into an editor with `typeText()` from `_helpers.ts`. Assigning
  `value` is not a user edit.
- `setup` runs again only after a removal that lasts: remove the host,
  wait on a `setTimeout` of 0, then insert it. A move inside one task
  keeps the first setup, so it does not test teardown.
- To break only the second render of a host in a broken copy, count the
  calls of `setup` on `globalThis`, reset the count before each test, and
  break the function given to `.render()` in `src/define-full.ts` once the
  count is above 0. A copy that breaks every render fails in `mount()`,
  before the assertions that the test is about.
- The typed text of a `<markdown-area>` is in its light DOM, so a clone
  or reparsed copy has it as both `value` and `defaultValue`.
  bundle from there). Copies can run at the same time. The statics on
  `MdInput` are read-only, so a broken copy has to export a wrapper to
  change `render` or `renderParts`.
- Type into an editor with `document.execCommand('insertText')` after
  `select()`. Assigning `value` is not a user edit.
- A default value can be authored in rendered markup: put
  `MdToolbar.render({})` and a `<markdown-area>` with the text between the
  host's tags. Leave the forwarded attributes off that editor, so that
  a test fails when the host does not forward them.

## Docs

- A decision that changes gets a new ADR with the next number. Put a
  `**Status:** Superseded by ...` line under the title of the old one,
  leave the rest of it as it is, and update both rows in
  `docs/adr/INDEX.md`.
- The forwarded attributes are listed in ADR-016 and in the README, and
  the toolbar's commands in ADR-023 and in the README. Change those with
  `FORWARDED` in `src/forward.ts` and `COMMANDS` in
  `src/toolbar-buttons.ts`. The condition order in `package.json` is
  also in ADR-020, and the test scripts in ADR-021.
- The page guard in the README is the one in `example/index.html`.
  Change both.
- Run `npm run toc` after a change to a README heading. It writes
  between the `toc` markers.
