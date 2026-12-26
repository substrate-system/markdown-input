---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Deployment Topology

## Summary

Two containers. The SUT is a browser component with no server of its
own, so it runs inside a headless browser in the client container. The
only link worth faulting is the one that delivers HTML, scripts and
stylesheets to that browser, so the file server gets its own container.

Delivery timing and delivery failure are controlled by the file server,
on instructions the driver sends with each request. Network faults add
jitter and stalls on top.

```text
+------------------------------+        +---------------------------+
| workload                     |  HTTP  | assets                    |
| (client)                     | -----> | (dependency)              |
|                              | <----- |                           |
| Node driver + Antithesis SDK |        | file server with          |
| headless Chromium            |        |   per-request delivery    |
|   <md-input> runs in here    |        |   controls                |
| repo copy, tarball and       |        | pages + shipped and       |
|   consumer project           |        |   instrumented bundles    |
+------------------------------+        +---------------------------+
```

Findings from the evaluation files are cited by file and id, for example
"implementability I1" is finding I1 in `evaluation/implementability.md`.
"fit" means `evaluation/antithesis-fit.md`. Two properties were added
to the catalog after the evaluation, to fill gaps it found:
`host-operations-during-streaming-conserve-content` and
`wrapped-editor-matches-bare-twin`.

## Components

### `assets` (dependency)

| | |
|---|---|
| **Image** | New Dockerfile, Node base image, with a small custom HTTP server. A stock static server does not offer the controls below. No existing Dockerfile in the repo. |
| **Runs** | One process on one port. |
| **Serves** | The files in "Served files" and the pages in "Workload pages". |
| **Network** | Accepts connections from `workload` only. |
| **Replicas** | 1 |

Why it exists: Antithesis injects faults at container boundaries. In a
single container the requests for pages, scripts and stylesheets would
never see a network fault. It is a dependency and not a service because
it contains no SUT logic.

#### Served files

All of these are built into the image. Nothing is built at test time.

| Files | Used for |
|---|---|
| `index.min.js`, `index.css`, `index.min.css` from the package build | Shipped bundle and stylesheet |
| Browser bundles of `index.js` and of `index.cjs` (through `require`), made with esbuild | `every-format-defines-element`. `index.js` has bare imports, so it cannot load unbundled |
| An instrumented build of `index.min.js`, under a separate path | SUT-side assertions, see "Shipped and instrumented builds" |
| A second, separately bundled copy of the component; a second, distinguishable build of it (a fixture standing in for another version, for example with a `value` accessor and a different template); scripts that define a foreign `md-input` (benign, throwing constructor, throwing `connectedCallback`) | Duplicate copy, version skew and foreign definition pages, for `exported-class-matches-registry` |
| A synthetic child component that renders into itself, and a browser bundle of `markdown-area` | `slotted-component-load-order`, `wrapped-editor-matches-bare-twin` |
| Child resources with a unique URL per use (image, iframe document) | `slotted-child-activates-once` |
| The `npm run build-example` output, mounted under `/markdown-input/` | Reveal and demo `DEBUG` properties |

The demo must be mounted under `/markdown-input/` because it is built
with that base path. At any other path its script returns 404 and the
reveal properties fail for the wrong reason (implementability I4).

#### Response headers

- **`Cache-Control: no-store` on every response.** Headless Chromium
  fetched the script once across four navigations in one context, and
  once across a load and three reloads (fit C1). After the first load,
  neither the server controls nor a network fault could affect that
  script. A fresh browser context per load also avoids this and
  isolates `localStorage`. Drivers should use a fresh context for each
  scenario, but a reload within a scenario still needs `no-store`.
- **`Access-Control-Allow-Origin: *` on scripts.** See the blocked
  storage page below.
- **`require-trusted-types-for 'script'`** in a CSP header, on the
  trusted types page only.

#### Delivery controls

Each control is chosen by the driver, drawn from the Antithesis SDK
random source so that Antithesis can branch on it, and passed as a query
parameter. The server makes no random choices. Parameter names are
suggestions.

| Parameter | On | Effect |
|---|---|---|
| `body` | page | The authored markup to place in the page, URL-encoded. The driver generates it, so it knows every token. |
| `split`, `pause` | page | One or more byte offsets into `body` at which to flush, and how long to wait at each. A `before` offset pauses ahead of the `<md-input>` tag. |
| `delay` | any asset | Wait this long before responding. |
| `status` | any asset | Respond with an error status, for example 503. |
| `reset` | any asset | Destroy the connection, before or part way through the body. |
| `truncate` | any asset | Send a well-formed 200 whose body stops after N bytes. |
| `run`, `times` | any asset | Apply the failure only to the first `times` requests carrying this unique run id, then serve normally. Lets a reload of the same URL recover. |

A page's own query string does not reach its script and stylesheet
requests. The driver therefore sends asset settings on the page request
(for example `script.delay=1200&css.status=503`), and the server writes
them into the asset URLs of the HTML it returns. It does the same for
the asset URLs in the built demo HTML.

`ANTITHESIS_STOP_FAULTS` and `eventually_` do not switch these controls
off. A recovery check must itself ask for clean delivery, or use
`times`.

#### What network faults do and do not provide

Network faults mostly stall or delay requests and add jitter. They do
not by themselves produce a failed or truncated script or stylesheet:
no error status, no clean truncated 200, no single missing file
(implementability I2, fit C3). They also rarely split the parse of a
small page. Every timing violation in the evidence files was produced by
a server or test that chose the delay (fit C2). Properties described as
needing "delivery-fault timing" need **controlled delivery timing**, and
that is the term used here.

How a long partition surfaces in Chromium, as a stall or a reset, was
reasoned from the fault documentation and not observed by either lens.

### `workload` (client, and where the SUT executes)

| | |
|---|---|
| **Image** | New Dockerfile. Node base image with the contents listed below. |
| **Runs** | An entrypoint that waits for `assets` to answer, emits `setup_complete`, then sleeps. Antithesis runs the test commands. |
| **Network** | Outbound HTTP to `assets`. The driver talks to Chromium over a local pipe or loopback, inside the container. |
| **Replicas** | 1 |

The browser and the driver share a container on purpose. The driver
controls the browser over the DevTools protocol; faulting that link
would only produce harness errors, not SUT behavior.

Node faults on `workload` (hang, throttle) pause the SUT and the driver
together. CPU modulation still changes how parsing and script evaluation
interleave inside the browser.

#### Image contents

The browser drivers need Playwright, a matching Chromium, the Antithesis
JavaScript SDK and the test template. The packaging and tooling commands
need the following as well, all installed at image build time
(implementability I8):

- A copy of the repo with its dev dependencies, including TypeScript and
  esbuild. Commands work on scratch copies of it.
- The packed tarball (`npm pack` output).
- A consumer project outside the repo, with the tarball and its declared
  dependency closure already installed, and no access to the repo's
  `node_modules`.
- A browser revision that `tapout` can launch. It declares its own
  `playwright` range, and the copy used in the analysis asked for
  revision 1260 while the experiments ran on 1255.
- Type-check fixtures for a matrix of resolution modes: `bundler`
  (`.ts`), `nodenext` and `node16` (`.mts`), and `nodenext` and `node16`
  CommonJS (`.cts`). Which modes are supported is an open question on
  `published-types-resolve`.
- The component mutants and the synthetic test bundles listed under
  `singleton_driver_tooling`.

Do not run `npm install` at test time. The only network path is to
`assets`, so it would fail, and `consumer-install-runtime-deps` would
report that as a violation.

## What is deliberately left out

- **No application server, database or cache.** The SUT has none.
- **No second browser container.** One browser can open many pages
  and frames. Cross-document cases (iframes, adopted nodes) happen
  inside one browser.
- **No separate container for packaging checks.** They are
  deterministic Node steps, plus page loads for the format check.
- **No git remote or stub registry.** See "Scope notes".

A single-container variant is possible: serve the files from the driver
process, with the same controls. It shrinks the state space and gives up
network jitter and stalls on delivery. Both lenses that examined the
split judged two containers right (implementability "Passes", fit
"Passes"). Revisit only if runs show that network faults add little over
the server controls.

## Workload pages

Pages must be served over HTTP. A page loaded with `setContent` is
`about:blank`, where `localStorage` throws, the component's first
`debug()` call throws with it, and nothing renders. Properties would
then pass vacuously or fail for the wrong reason.

Every page except the built demo ends with a sentinel element placed
after `</md-input>` (see "Oracle guards").

| Page | Condition | Links the stylesheet |
|---|---|---|
| late definition | `<script type="module">` as the README documents. Deferred, so it runs after parsing. This is the reference DOM. | Yes |
| early definition | The bundle runs before any `<md-input>` is parsed: an `async` module script or an inline `import()`, with a server pause before the tag. | No |
| streamed | HTML sent in several chunks with an `async` module script, so definition can land between or inside `<md-input>` children. | No |
| stylesheet missing | The script is late, and the stylesheet either returns an error or is not linked. The driver picks which. | Requested but fails, or no |
| blocked storage | The component in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`. | No |
| foreign definition | Another script defines `md-input` before the bundle loads. | No |
| duplicate copy | Two separately bundled copies of the component. | No |
| version skew | Two differing builds of the component as two `async` module scripts; a server delay on either file decides which registers first. | No |
| restored state | Native form controls slotted in `md-input` inside a form, with an `async` module script whose URL is unique per load, and a second page to navigate to and back from. The back/forward cache is off. | Yes |
| trusted types | The Trusted Types policy header. | No |
| format: minified ESM | Loads `index.min.js`. | No |
| format: ESM | Loads the browser bundle of `index.js`. | No |
| format: CommonJS | Loads the browser bundle of `index.cjs`. | No |
| slotted component | Two `async` scripts, fetched independently: `md-input` and a child component. The child is the synthetic one or the bundled `markdown-area`. | No |
| wrapped editor | A `markdown-area` slotted in `md-input` inside a form, next to a twin inside a plain `div` in a second form. The `md-input` script can be held back so the editor is edited before `md-input` is defined. | Driver picks. Not linked when typing must come before a late definition, since the stylesheet hides an undefined `md-input` |
| reclaim | An otherwise empty page for the garbage collection check. | No |
| demo | The built `example/` page with the page-level FOUCE guard, at `/markdown-input/`. | Yes, as built |

Notes on individual pages:

- **Load forms.** `index.min.js` is an ES module, so a classic
  `<script>` cannot load it, and the documented deferred form never
  reaches the early or mid-parse orders. An `async` module script, an
  inline `import()` or an injected module script reaches them with the
  shipped file.
- **No stylesheet on load-order pages.** A pending stylesheet also held
  back a deferred module script, though not an `async` one (fit P1).
  Leaving it out keeps one variable per page.
- **Stylesheet missing.** A stylesheet that is only slow does not stand
  in for a missing one. The two lenses saw different driver results
  with a stalled stylesheet: a Playwright `click()` on the textarea
  timed out and the value did not change (implementability I2), while
  mouse and keyboard input did change it although nothing had painted
  (fit P1). In neither case could a user have seen the control. So the
  request must have failed or been absent, and the driver waits for a
  first paint before typing. Used by `live-form-state-survives-render`.
- **Blocked storage.** The frame has origin `null`, so its module
  request is a CORS request. Without `Access-Control-Allow-Origin` on
  the script it was blocked and the element never defined
  (implementability I1). Use that header, or inline the bundle in this
  page. Storage cannot be restored inside a sandboxed frame. The
  recover-after-fault case therefore patches
  `Storage.prototype.getItem` on an ordinary page and later restores it.
- **Slotted component.** Slot `markdown-area` with leading blank lines
  and compare its `value` as well as the element tree. Its published
  files have bare imports, so it must be bundled.
- **Wrapped editor.** For `wrapped-editor-matches-bare-twin`: apply
  the same host operations and typing to both sides, then compare
  `value`, `defaultValue`, the submitted `FormData` entries and the
  result of a form reset, at each settled step, never against a clone,
  and stop at the first difference. Wildcard W4 saw value and form data
  revert after a move inside `md-input` but not inside a `div`; the
  gap-fill run saw 27 of 60 random sequences diverge in Chromium and in
  WebKit, against 0 of 60 for a `div` against `div` control.
- **Restored state.** For `live-form-state-survives-render`: the
  driver edits the controls, navigates to the second page and back, and
  compares the values present when `md-input` is defined with the
  settled values. In the gap-fill run a reload restored nothing in
  either engine, and WebKit reused a cached script despite `no-store`,
  hence the unique script URL.
- **Version skew.** For `exported-class-matches-registry`. In the
  gap-fill run a 200 ms server delay on either file flipped which build
  registered. A foreign constructor that throws reports one uncaught
  error on `window` during import; that error is not a violation.

## Shipped and instrumented builds

SUT-side assertions require editing the source and serving a rebuilt
bundle, so they cannot run against the shipped file. `assets` serves
both, and the driver selects one per page load.

| Build | Used for |
|---|---|
| Shipped | All exact-DOM and packaging checks: every comparison of `outerHTML`, `innerHTML` or element trees, the format pages, and the demo. Default for every page. |
| Instrumented | SUT-side `Always`, `Reachable`, `Unreachable` and `AlwaysOrUnreachable` assertions, on the late, early, streamed, stylesheet missing, slotted component, restored state, foreign definition, duplicate copy and version skew pages. Exact-DOM checks are skipped on these loads. |

The image build applies the instrumentation to a copy of the source. It
does not change the repo.

- A has-rendered flag can be a private field and does not affect output.
  The first-connect anchors in `lifecycle-outcomes-reached`, and the
  SUT-side assertions in `attribute-connect-order-commutes`,
  `reconnect-render-fixed-point` and `authored-content-conserved`, need
  it (implementability I6).
- The `Unreachable` in `rendered-output-rerender-fixed-point` needs a
  marker that survives clone and reparse, so it must be a DOM attribute.
  That changes serialized output, which is one reason exact-DOM checks
  stay on the shipped build.
- Instrumentation must not keep clones made in the live document. See
  "Oracle guards".

## Test template

One template, `/opt/antithesis/test/v1/md-input/`.

| Command | Purpose |
|---|---|
| `parallel_driver_dom_sequences` | Open one of the late definition, stylesheet missing, blocked storage, foreign definition, duplicate copy, trusted types or wrapped editor pages, run a random sequence of the operations below, check invariants after each step. The trusted types page is where `renders-under-trusted-types` and the recovery case of `failed-connect-recovery-keeps-current-content` are checked. |
| `parallel_driver_load_order` | Load the same markup through the late, early, streamed, slotted component, version skew and restored state pages with random delivery controls, while network faults are active. Compare the settled DOM with the reference. On some loads, perform host operations while the HTML is still streaming. On the restored state page, edit, navigate away and back, and compare control values. |
| `parallel_driver_reveal` | While faults are active, open the demo with a delayed, failed, reset or truncated script, or with `setItem` patched to throw. Check the `Always` in `example-page-always-revealed`. |
| `parallel_driver_demo_debug` | Seed `DEBUG` with a sentinel on the demo's origin before the demo's script runs, open the demo, and check that the value survives. On an ordinary page with no `DEBUG`, check that the component logs nothing. For `demo-preserves-origin-debug-setting`. |
| `parallel_driver_reclaim` | On the reclaim page, create, change, move and remove instances, force garbage collection over CDP, and check weak references. For `removed-instances-are-reclaimable`. |
| `singleton_driver_packaging` | Check `exports` resolution, bundle each JS export in the prebuilt consumer project, load each format page and load the package in Node, type-check the fixture matrix, and run the chained `build` on a repo copy. CI candidate. |
| `singleton_driver_tooling` | Run the repo's test command against the unmodified component, the mutants and the synthetic test bundles, and parse the TAP output. CI candidate. |
| `eventually_page_revealed` | With faults stopped, load the demo with a script failure limited by `times=1`, reload, and check that the page is visible and the component rendered. For `script-delivery-recovers-after-faults`. |

Helper modules live in `helper_*` files so Antithesis ignores them.
`setup_complete` is emitted by the container entrypoint, not by a
`first_` command.

There is no `finally_` command. Each command is its own process and
closes its browser, so a later command would find no open pages and pass
(implementability I5). Observer counts and DOM size bounds are checked
inside `parallel_driver_dom_sequences` and `parallel_driver_load_order`,
before they close their pages.

### Operations in `parallel_driver_dom_sequences`

| Operation | Needed by |
|---|---|
| Create, connect, move, remove, clone, reparse, set attribute, set property, append child, nest | Most component properties |
| Write `DEBUG`; patch storage to throw and restore it | `shared-debug-storage-cannot-block-render`, `one-observer-iff-connected` |
| Make `innerHTML` throw, change children, clear the condition, reconnect | `failed-connect-recovery-keeps-current-content` |
| Define a child that moves or removes the host; define a preceding sibling that removes the host during one `append` | `one-observer-iff-connected`, `lifecycle-outcomes-reached` (only the sibling form reached the detached connect) |
| Call `render()` on detached and connected instances | `direct-render-is-idempotent` |
| Attach listeners with `on` and with `event()`, then call `emit` | `event-namespace-agreement` |
| Press Tab and type; edit a control's `value`, `checked` or selection | `editing-surface-is-reachable`, `live-form-state-survives-render`, `wrapped-editor-matches-bare-twin` |
| Create through a template, `DOMParser` or an inert document, write properties, then insert | `property-write-survives-upgrade` |
| Set probe values in `example`; add raw-text, comment and mutation-shaped children | `attribute-value-stays-inert`, `captured-content-reparse-adds-no-active-nodes` |
| Place the host under `p` and other wrappers, serialize, reparse in an inert document, compare | `rendered-markup-html-round-trip` |
| `adoptNode` into a `DOMParser` document, a `createHTMLDocument` document or a same-origin iframe's document, and back | `post-capture-changes-survive-rerender`, `reconnect-render-fixed-point`, `one-observer-iff-connected` (coverage-balance finding 10) |
| On the wrapped editor page, applied to both twins: reset the form; change `name`, `disabled` or `defaultValue` on the editor; move the editor out of its wrapper and the wrapper afterwards; release a held `md-input` script after typing; upgrade prerendered editor markup | `wrapped-editor-matches-bare-twin` |

On the trusted types page the driver builds elements with DOM APIs,
because string sinks throw there.

### Host operations while streaming

For `host-operations-during-streaming-conserve-content`, the
load-order driver acts during a server pause: move, remove or clone
the host, write the `example` attribute or property, or type into a
slotted control. It then lets the document finish and checks that every
authored token is still present in the original element, except tokens
the driver itself removed. An inserted clone hides a loss from a
body-wide token search, so the search is scoped to the original. The
schedule includes one move during streaming followed by another after
load, and a slotted child that moves its host on connect; a
never-defined element is the control. The gap-fill run
(`properties/host-operations-during-streaming-conserve-content.md`)
found two losses that need an operation during streaming, in Chromium
and WebKit. In WebKit a parser-inserted `async` module did not define
the element until the response ended, so use `import()` or an injected
module script there. Fit U1 calls this the largest miss under that lens: parser
position, definition time and host operation vary together, and no
evidence file explored that combination.

### The reveal check

The `Always` is a driver check because `eventually_` runs with network
faults stopped and covers only recovery (implementability I4). A script
installed before page load records when the page's module starts (the
`customElements.define` call) and when the `reduce-fouce` class is
removed. The check then depends on what happened:

- **The module started:** compare the two in-page times with the 2000 ms
  timeout plus slack.
- **The script request failed:** the page must be visible by a generous
  outer bound, counted from the end of the HTML response.
- **The script is still pending at the outer bound:** record it, but do
  not assert until the owner says whether the deadline counts from
  navigation or from script start.
- **The HTML did not arrive in full:** skip the check.

Reading opacity at a fixed time after navigation would report ordinary
latency, or a hang of `workload`, as a violation (implementability I7.5,
fit C4).

### Tooling inputs

The mutants alone never produce a late or missing assertion, so
`green-test-run-means-assertions-ran` cannot trigger on them
(implementability I4). Add synthetic test bundles, based on the cases in
that property's evidence file:

- an assertion that fails after the runner's roughly 1000 ms silence
  cutoff (1200 ms and 3000 ms were used), and one that fails before it;
- a test that never settles, after another test has passed;
- a wait for an element that is never inserted.

Runs must not overlap, because the runner uses fixed port 8123. CPU
throttling can turn the unmutated control run red, so do not judge
mutants from an attempt whose control failed.

## Oracle guards

These are requirements on the harness. Without them it can report
violations the component did not cause.

- **Completion.** Assert "after load" checks only when the
  end-of-document sentinel is present and the HTML response finished. A
  DOM comparison also needs the element to be defined and rendered; a
  script that failed or is pending is not a confluence violation.
  Applies to `definition-timing-confluence` and
  `mid-parse-upgrade-conserves-content` (implementability I7.7, fit C4).
- **Rendered.** Check that the component's template exists, never that
  the element matches `:defined`.
- **Mid-parse state.** The page cannot tell whether the parser still has
  a child open. Derive it in the driver from the `split` offset and from
  which tokens and whether the sentinel were present at definition (fit
  P5).
- **One defect, one message.** Gate each exact-HTML check on its
  precondition. For example, skip
  `post-capture-changes-survive-rerender` for an instance with an empty
  capture, and skip `rendered-output-rerender-fixed-point` when the
  slotted content does not itself survive a round trip
  (implementability I7.6).
- **Snapshots.** Take "before" snapshots with `importNode` into an inert
  document, or use the generator's own description. Never clone in the
  live document: a clone of an already failed `img onerror` fired the
  handler again (implementability I7.1). Normalize both sides before
  `isEqualNode`, and compare `template.content` separately (I7.2).
- **Twins.** Compare a component with its `div` twin only after every
  resource on both sides has settled (I7.8). Count events in the page.
- **Observers.** Wrap the `MutationObserver` constructor before the
  bundle loads and count per target. Check only upgraded elements, in
  whatever document they are (an element in a `DOMParser` document is
  connected but never upgraded, I7.4; an adopted one is upgraded and
  counts), and not elements whose connect threw.
- **Property mirror.** Limit the `property-write-survives-upgrade` check
  to elements of this component's class. The foreign definition page has
  no accessor (I7.9).
- **Garbage collection.** Hold no element handles, use children that
  make no network requests, and compare with a `div` twin. A pending
  image request kept a removed instance alive (I7.3).

## SDK selection

**Workload**: the Antithesis JavaScript SDK in the Node driver.
Workload-side assertions are evaluated in the driver from state read out
of the page.

**SUT-side assertions**: the component runs in a browser, where a Node
SDK is assumed not to load. The driver exposes a function into the page
(for example with Playwright's `exposeBinding`). Instrumented call sites
call it if it is present and are no-ops otherwise. Each property that
wants SUT-side instrumentation names the call site in its evidence file.

The page sends an assertion id, a condition and details, not a message.
The driver holds **one literal SDK call per assertion message**, selected
by that id. A single forwarder that passes the message through as a
variable risks leaving `Sometimes` and `Reachable` assertions that never
fire undeclared, and so silently missing from the report
(implementability I6). An unknown id is a harness error.

Unverified: whether the JavaScript SDK catalogs assertions by call site.
No SDK documentation was available and `snouty` is not installed here.

## Fault requirements

| Condition | Source | Needed for | Availability |
|---|---|---|---|
| HTML split and pause, script and stylesheet delay | `assets` controls | Controlled delivery timing: load order, partial capture, operations while streaming | Always, built into the harness |
| Error status, reset, truncated body | `assets` controls | Script never usable, stylesheet missing, reveal and recovery | Always, built into the harness |
| Network latency, congestion, drops between `workload` and `assets` | Fault injector | Jitter on top of the controlled timing | On by default |
| Partition or bad node on `assets` | Fault injector | Long stalls of any request. Not a substitute for a failed script | On by default |
| CPU modulation | Fault injector | Parse versus script-evaluation interleaving inside the browser | Usually on |
| Node termination of `assets` | Fault injector | Nothing that `status` and `reset` do not cover | Off by default; not required |
| Clock jitter | Fault injector | The FOUCE guard's 2000 ms timer | Off by default; see Open Questions |

Recovery is checked in `eventually_` commands or after a call to
`ANTITHESIS_STOP_FAULTS`, with clean delivery requested from `assets`.
The bounded reveal check runs while faults are active.

## Scope notes

- **Packaging and tooling.** `singleton_driver_packaging` and
  `singleton_driver_tooling` gain nothing from fault injection, and a
  singleton driver takes up the timelines that choose it (fit C5). They
  are candidates to run in CI instead. The owner decides; until then
  they stay in the template table, marked as CI candidates. In CI the
  format pages would need a local HTTP server.
- **Release.** `release-tag-implies-published-version` cannot run in
  this topology, which has no git remote or stub registry, and it is not
  planned. No command covers it.
- **Property-based tests.** `@hegeldev/hegel` is already in this repo's
  `devDependencies`. The fit lens judged 23 properties better suited to
  property-based, unit or integration tests than to Antithesis, and 8 to
  CI, leaving 7. Their checks can still ride along in the drivers.
- **Option, not a decision: bombadil.** The sibling package
  `markdown-area` (`node_modules/@substrate-system/markdown-area`) lists
  `@antithesishq/bombadil` in `devDependencies` and documents a
  `bombadil browser test` command in its README. It may suit the
  operation-sequence properties in place of a hand-built driver
  (wildcard W5). It was not evaluated and is not installed here.

## Assumptions

- The file server described above and a headless Chromium are enough to
  exercise every current code path. The analysis used Chromium; the
  wildcard lens and the three gap-fill runs also ran their cases in
  WebKit, with the same results except where a page note says
  otherwise. Firefox was not run.
- The package is built once at image build time. Because the chained
  `npm run build` currently stops early (see `sut-analysis.md`, F8),
  the image build would run the individual build scripts it needs, and
  the packaging command would separately assert that the chained
  `build` succeeds.
- Request interception is not used in the main layout. Delivery timing
  and failure are owned by `assets`, and jitter by the fault injector.
- The server controls are a design. The evaluation experiments used
  hand-written servers with similar behavior, not this image.

## Open Questions

- Which Antithesis JavaScript SDK package and version applies, does it
  catalog assertions by call site, and can any part of it run in a
  browser page? The bridge design assumes it cannot.
- Does Antithesis offer coverage instrumentation for JavaScript
  running inside Chromium? If not, search guidance comes only from
  `Sometimes` and `Reachable` assertions reported through the bridge,
  which makes those reachability properties more important.
- Does clock jitter affect `setTimeout` inside Chromium? Timers use a
  monotonic clock in the browser, so the 2000 ms FOUCE timeout may be
  immune, in which case clock faults add nothing here.
- Do long partitions reach Chromium as stalls only, or also as
  connection resets?
- Should the packaging and tooling commands move to CI?
- Is the reveal deadline counted from navigation or from script start?
  This decides whether a script that is still pending is a violation.
- Is there registry access at image build time? The repo's dev
  dependencies and the consumer project's closure both need it, or a
  vendored copy.
- Should the SUT-side assertions stay a patch applied in the image
  build, or be committed to `src/index.ts`?
- Should Firefox or WebKit be added to the client image? Parser and
  upgrade ordering are specified, but edge cases differ.
- Will the package gain a server-rendering or hydration build? Both
  module formats currently throw when loaded in Node. If server
  rendering becomes a target, a third container that server-renders
  pages would become part of the topology.
