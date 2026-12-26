---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Evaluation: Implementability

## Summary

Most of the 38 properties can be observed from the page by a Playwright
driver. The problems are mainly in the plan around them: the topology and
test template omit pages, server behaviors and driver operations that many
properties need, one workload page as described cannot work at all, and
several oracles would report violations that the component did not cause.
Delivery-fault timing works for parse-order properties (with the chunked
server) but cannot, by itself, produce a failed script or stylesheet load.

Experiments marked "run" used the throwaway build in the scratchpad copy,
headless Chromium shell 1255, script
`/private/tmp/claude-501/s/193664394812/scratchpad/eval-impl/run.mjs`, on an
ephemeral port. All processes were closed by the script.

Verdict counts: 21 ready, 14 need a topology or test template change,
2 need a SUT change, 1 impractical as planned. "Ready" means the check can
be built with the planned containers, pages and commands, possibly after the
oracle fixes noted in the row or adding an ordinary driver step (see I3).

## Catalog-wide findings

### I1. The "blocked storage" page as described never defines the element

`deployment-topology.md` "Workload pages": "The component inside an iframe
sandboxed without `allow-same-origin`". Pages load the bundle as a module
from `assets`. A sandboxed frame has origin `null`, so the module request is
a CORS request. Run: the frame reported "Access to script ... from origin
'null' has been blocked by CORS policy" and `customElements.get('md-input')`
stayed undefined. The earlier discovery run inlined the bundle
(`properties/shared-debug-storage-cannot-block-render.md`, "iframe
`sandbox="allow-scripts"` ... with the bundle inline"), so this was not seen.

Effect: `shared-debug-storage-cannot-block-render` fails for the wrong reason
(never defined, so never rendered), and the "defined but did not render"
anchor in `lifecycle-outcomes-reached` is never reached from this page.

Suggested action: require `Access-Control-Allow-Origin` on the script, or
inline the bundle into that page. Also note that storage cannot be restored
inside a sandboxed frame, so the `Sometimes` "md-input recovered by reconnect
after debug storage fault cleared" needs a patched `Storage.prototype.getItem`
on an ordinary page.

### I2. Network faults delay delivery; they do not make it fail

The server link is HTTP over TCP. Latency, drops and partitions stall a
request. They do not normally produce a failed load, a 503, a truncated 200
or a selectively missing file within a test step. Chromium has no short
timeout for a script or stylesheet. Affected:

- `script-delivery-recovers-after-faults`: the `Sometimes` "md-input stayed
  undefined because its script did not arrive intact" and "component script
  arrived truncated". The evidence file already says truncation "probably
  needs a custom fault or a faulty-server mode"; the topology has none.
- `live-form-state-survives-render`: "user typed into md-input while its
  stylesheet was missing and its script was late". A stylesheet that is only
  slow blocks rendering, so nobody can type. Run: CSS held 20 s, script held
  2.5 s, `click()` on the textarea timed out and the value stayed `default`.
  The case needs a stylesheet that errors or is not linked, which no page in
  the table provides. The evidence file observed it with a dropped
  connection, not a stall.
- `example-page-always-revealed`: a stall past the deadline is enough, but
  it must hit the script and not the HTML on the same link. That is a narrow
  window unless the server can delay the asset on request.

The server requirement in the topology is only "flush an HTML response in
several chunks". Suggested action: add per-request delay, reset, error status
and truncation controls to `assets`, chosen by the driver through the SDK
random source, and add `Cache-Control: no-store`. Without `no-store`, a
second load in the same browser context can be served from cache and see no
fault at all. The topology does not mention caching.

### I3. The test template lacks the operations many properties need

`parallel_driver_dom_sequences` lists: create, connect, move, remove, clone,
reparse, set attribute, set property, append child, nest. Missing:

| Missing step | Properties |
|---|---|
| write `DEBUG`, patch or restore storage | shared-debug-storage-cannot-block-render, one-observer-iff-connected |
| make `innerHTML` throw and clear it | failed-connect-recovery-keeps-current-content |
| define a host-moving or host-removing child | one-observer-iff-connected, lifecycle-outcomes-reached |
| call `render()` | direct-render-is-idempotent |
| `emit` with listeners attached | event-namespace-agreement |
| CDP forced GC | removed-instances-are-reclaimable |
| Tab and type, edit a control | editing-surface-is-reachable, live-form-state-survives-render |
| create through template, `DOMParser`, inert document | property-write-survives-upgrade |
| probe values and raw-text or mutation-shaped children | attribute-value-stays-inert, captured-content-reparse-adds-no-active-nodes |
| `p` wrappers and inert reparse compare | rendered-markup-html-round-trip |

These are easy to add, but the workload skill will build from this table.

### I4. Some properties have no page or command

- `slotted-component-load-order`: needs two independently fetched bundles, a
  synthetic child and a bundled `markdown-area` (its bare imports cannot be
  loaded unbundled). No page and no `assets` file covers them.
- `demo-preserves-origin-debug-setting`: the only command that opens the demo
  is `eventually_page_revealed`, which does not seed `DEBUG`.
- `example-page-always-revealed`: the `Always` must be checked while faults
  are active. `eventually_` runs with faults stopped, so it cannot produce
  the failing condition, and it covers only recovery. No command throws from
  `setItem` on the demo page.
- The demo build references `/markdown-input/assets/...` (checked in
  `sut-copy/public/index.html`, from `--base="/markdown-input"`). The server
  must mount it under that path or the script 404s and the reveal properties
  fail for the wrong reason. The topology says only "the demo build".
- `green-test-run-means-assertions-ran`: `singleton_driver_tooling` runs "the
  unmodified component and a fixed list of mutants". None of that produces a
  late or missing assertion: the repo test inserts the tag itself, and all
  six component mutants exit 0 with a complete plan or through a path the
  evidence file attributes to the test, not the runner. The property needs
  synthetic test bundles (delayed failure, hang, absent element). Without
  them the `Always` passes and the `Sometimes` is never reached.
- `every-format-defines-element` and the packaging browser load: the bundles
  are produced inside `workload`, `assets` serves "a fixed directory", and no
  server is planned in `workload`. Loading them by `setContent` gives
  `about:blank`, where nothing renders. Needs either prebuilt per-format pages
  in `assets` or a local server in `workload`.
- `release-tag-implies-published-version`: no git remote or stub registry
  (the topology says so itself).

### I5. `finally_no_leaks` has nothing to inspect

The command checks "observer counts and DOM size bounds on the pages still
open". Each test command is a separate process, and the entrypoint only waits,
emits `setup_complete` and sleeps. No component keeps a browser or pages alive
after a driver exits, so the command would pass with zero pages. Check these
inside the drivers, or add a long-lived browser server in the entrypoint.

### I6. SUT-side assertions need a second, instrumented build, and may not be cataloged

- The topology says pages use "the shipped file as it is". Any SUT-side call
  site means editing `src/index.ts` and serving a rebuilt bundle. Exact-DOM
  oracles then run against the instrumented build. Say which pages use which.
- The planned bridge forwards page calls to one driver binding. If the driver
  passes the message string through to the SDK, the SDK call site has no
  literal message. Antithesis needs assertions to be declared up front so
  that a `Sometimes` or `Reachable` that never fires is reported; a dynamic
  forwarder risks silently losing exactly that. I could not check the
  JavaScript SDK (no lookup allowed). Suggested action: one literal SDK call
  per message in the driver, keyed by an id sent from the page.
- "needs a has-rendered flag" (`reconnect-render-fixed-point`,
  `attribute-connect-order-commutes`): feasible as a private field. The
  SUT-side `Always` "capture leaves no authored text behind" needs the same
  flag, because `src/index.ts:52` is also taken on an empty reconnect; the
  catalog does not say so.
- "needs a marker" (`rendered-output-rerender-fixed-point`): the marker must
  survive clone and reparse, so it has to be a DOM attribute. That changes
  the serialized output the other oracles compare.
- "captured child survives re-serialization unchanged": the evidence file
  says to keep node clones in instrumentation. See I7, cloning perturbs.

### I7. Oracles that would report false results

1. **Cloning a child as the "before" snapshot.** Run: `cloneNode(true)` of an
   already-failed `img onerror` fired the handler a second time (hits 1, then
   2). A clone made in the live document fetches, runs handlers and upgrades
   custom elements. This would trip the probe counters in
   `captured-content-reparse-adds-no-active-nodes` and
   `attribute-value-stays-inert` and the counts in
   `slotted-child-activates-once`, whether the clone is in the workload
   (`slotted-element-round-trip-fidelity` says "a clone taken before
   connect") or in SUT instrumentation. Use `importNode` into an inert
   document, or compare against a generator-side description.
2. **`isEqualNode`.** Run: a DOM-built `span` with two adjacent text nodes
   `a`, `b` compared unequal after render although its text is identical,
   and equal once the snapshot was `normalize()`d. Any serializing
   implementation merges text nodes, so this is a false violation for a
   DOM-built generator. Run also: two `template` elements with different
   content compared equal, so loss inside `template` is missed. Normalize
   both sides and compare `template.content` separately.
3. **Forced GC.** Run: a removed `md-input` holding an `img` whose request
   never answers stayed alive after three `HeapProfiler.collectGarbage`
   passes; without it, and after typing into a slotted input then removing,
   it was collected. Under network latency faults a pending image, iframe or
   media load keeps the whole instance alive, so
   `removed-instances-are-reclaimable` fails with no component defect. Use
   children with no network loads (or wait for all loads to settle), compare
   with a plain `div` twin, and use a dedicated page with no element handles.
4. **Observer count by wrapping the constructor.** The technique works if
   installed with `addInitScript` before the bundle. But "a connected element
   has exactly one observer" is false for elements that are connected and
   never upgraded: run, an `md-input` in a `DOMParser` document has
   `isConnected` true and no render, so no observer. Scope the check to
   upgraded elements in the window's document, and count per target. An
   element whose connect threw also has zero observers; that is the storage
   or Trusted Types failure reported a second time.
5. **Fixed-deadline opacity under latency.** If the bound is counted from
   navigation, ordinary injected latency on the script violates it, and the
   catalog leaves the reference point open ("Is the deadline from navigation
   or from script start?"). Node hang or throttle on `workload` pauses
   browser and driver together, so on resume the driver can read opacity
   before the overdue timer's continuation runs. Record in the page when the
   class is removed, relative to script start, and compare that; treat the
   never-revealed case with a generous outer bound.
6. **Exact `outerHTML` or `innerHTML` equality.** Sound for
   `reconnect-render-fixed-point` and `post-capture-changes-survive-rerender`
   if the generator avoids self-mutating children. `innerHTML` does not show
   live control state, which is fine because another property owns it. But
   `post-capture-changes-survive-rerender` also fires for an empty-capture
   instance (self-capture), and `rendered-output-rerender-fixed-point` also
   fires when slotted content is not round-trippable (leading newline in
   `pre`). One driver checking all invariants after each step will report one
   cause under several messages; gate each check on its precondition.
7. **"After load" token and tree checks.** A navigation that is cut short or
   still streaming gives a partial document with no page error.
   `mid-parse-upgrade-conserves-content` and `definition-timing-confluence`
   must assert only after a sentinel placed after `</md-input>` is present
   and the response finished.
8. **Twin comparison under faults** (`slotted-child-activates-once`). The two
   copies use unique URLs, so one can be still pending while the other has
   fired. Compare only after every resource has settled.
9. **Property mirror** (`property-write-survives-upgrade`). On the "foreign
   definition" page there is no accessor, so the mirror check must be limited
   to elements whose class is this component.

`rendered-markup-html-round-trip` (serialize, `DOMParser`, serialize, with
neutral children) looks sound.

### I8. Packaging check depends on things the image must hold

The `workload` image lists the tarball and an empty consumer project. The
steps also need the repo, its dev dependencies, `typescript`, `esbuild` and a
dependency closure resolved at build time: the only runtime network path is to
`assets`, so an `npm install` at test time would fail and
`consumer-install-runtime-deps` would report that failure as its violation.
`tapout` declares its own `playwright` range, so the image must hold a browser
revision it can launch (the repo copy here asked for revision 1260). The
type-check step is "a one-line consumer"; `published-types-resolve` asks for a
matrix of resolution modes.

## Per-property table

Columns: WL = observable from the workload alone. SUT = instrumentation
needed. SEQ = `parallel_driver_dom_sequences`, LOAD =
`parallel_driver_load_order`, PKG = `singleton_driver_packaging`, TOOL =
`singleton_driver_tooling`, EV = `eventually_page_revealed`.

| Property | WL | SUT | Topology support (page; command) | Verdict |
|---|---|---|---|---|
| definition-timing-confluence | yes | none (wrap `customElements.define` by init script; sentinel element to tell "children arriving") | streamed, early, late; LOAD | ready; needs completion guard (I7.7) |
| mid-parse-upgrade-conserves-content | yes | optional: `Sometimes` before `super` | streamed; LOAD | ready; same guard |
| authored-content-conserved | yes | optional: capture check, needs has-rendered flag | late; SEQ | ready |
| slotted-component-load-order | yes | none | missing: child bundles and page | needs topology change |
| attribute-connect-order-commutes | yes | optional: `Unreachable`, needs has-rendered flag | late, any; SEQ | ready |
| lifecycle-outcomes-reached | no | required: five `Reachable` (four restate DOM state; detached-connect is internal) | streamed; LOAD, SEQ; remover child and working blocked-storage page missing | needs SUT change (and I1, I3) |
| reconnect-render-fixed-point | yes | optional: `Reachable`, has-rendered flag | late; SEQ | ready |
| rendered-output-rerender-fixed-point | yes | optional: `Unreachable`, needs DOM marker (I6) | late, early; SEQ | ready |
| post-capture-changes-survive-rerender | yes | optional: `Reachable` | late; SEQ | ready |
| live-form-state-survives-render | yes | optional: dirty-state `Reachable` | move case: SEQ. Typed-before-upgrade: no page with failed or absent stylesheet | needs topology change |
| failed-connect-recovery-keeps-current-content | yes | optional: rethrowing `catch` | late, trusted types; SEQ lacks the setter patch or late `default` policy step | ready once step added |
| direct-render-is-idempotent | yes | none | late; SEQ lacks `render()` step | ready once step added |
| rendered-markup-html-round-trip | yes | none | any; SEQ lacks wrapper step | ready once step added |
| attribute-value-stays-inert | yes | optional: end of `render` (use `:scope > div > p`, not first `p`) | late; SEQ | ready; wait for async `onerror` before reading |
| captured-content-reparse-adds-no-active-nodes | yes | optional; node clones perturb (I7.1) | late; SEQ | ready; needs an inert baseline for parsed probes |
| slotted-element-round-trip-fidelity | yes | optional: `li` count | late; SEQ | ready after fixing snapshot and `isEqualNode` (I7.1, I7.2) |
| slotted-child-activates-once | yes | none | late, early; SEQ. Unique child URLs on `assets` with `no-store` not listed | needs topology change |
| example-text-matches-attribute | yes | optional: handler target | late; SEQ | ready |
| property-write-survives-upgrade | yes | optional: own-property `Unreachable` | late, streamed; SEQ | ready once inert-document step added |
| instance-update-isolation | yes | optional | late; SEQ (nest) | ready |
| shared-debug-storage-cannot-block-render | yes | none | blocked storage page broken (I1); SEQ lacks `DEBUG` step | needs topology change |
| renders-under-trusted-types | yes | none | trusted types; SEQ (driver must build with DOM APIs) | ready |
| example-page-always-revealed | yes | none (cannot be in the failing module) | demo; no command checks under faults; asset delay control and base path missing | needs topology change |
| script-delivery-recovers-after-faults | yes | none | demo; EV. No failing-server mode for the anchors | needs topology change |
| demo-preserves-origin-debug-setting | yes | none | demo; command missing; base path | needs topology change |
| one-observer-iff-connected | yes (wrapper) | optional: two `Unreachable` | SEQ lacks storage and host-moving steps; `finally_` sees no pages | ready once steps added; fix oracle (I7.4) |
| exported-class-matches-registry | yes | optional: `Reachable` after `define()` | duplicate copy, foreign definition; SEQ | ready |
| build-emits-complete-artifact-set | yes | none | repo and dev deps in image; PKG | needs topology change (image contents) |
| package-exports-resolve-and-load | yes | none | PKG | ready |
| every-format-defines-element | yes | none | no page per format, no server for PKG bundles | needs topology change |
| consumer-install-runtime-deps | yes | none | PKG; dependency closure must be prebuilt | needs topology change (image contents) |
| published-types-resolve | yes | none | PKG (one consumer only; matrix missing) | needs topology change (minor) |
| release-tag-implies-published-version | yes, with a harness | none | missing: git remote, stub registry, command | impractical as planned |
| green-test-run-means-assertions-ran | yes | none | TOOL lacks synthetic test bundles | needs topology change |
| test-suite-rejects-broken-component | yes | none | TOOL | needs topology change (image contents; control run must tolerate throttling) |
| event-namespace-agreement | yes | none | late; SEQ lacks `emit` step | ready once step added |
| removed-instances-are-reclaimable | yes (CDP) | none | SEQ lacks GC step; no isolated page | needs topology change (dedicated command; I7.3) |
| editing-surface-is-reachable | yes | needs the feature itself | late; SEQ lacks keyboard step | needs SUT change (expected unmet) |

Three rows name a SUT-side assertion whose prerequisite (a has-rendered
flag or a marker) does not exist: `attribute-connect-order-commutes`,
`reconnect-render-fixed-point` and `rendered-output-rerender-fixed-point`.
They are marked "ready" because the workload `Always` stands without it.

## Specific practicality notes

- `release-tag-implies-published-version`: needs two more containers, a copy
  of the repo with git identity and npm config, and a fault that lands between
  `git push` and `npm publish`. Its own evidence shows the build failure needs
  no fault and `preversion` currently stops the release first, so the window
  is unreachable until stylelint passes. As planned it cannot run.
- `test-suite-rejects-broken-component` and
  `green-test-run-means-assertions-ran` run an esbuild and browser pipeline
  per case (several seconds each, plus the fixed port 8123). Feasible as
  `singleton_`, but they buy nothing from fault injection, and CPU throttling
  can turn the control run red.
- `definition-timing-confluence`: achievable. The chunked server plus async
  module reaches before, during and after orders (evidence file runs). "Which
  order happened" needs the sentinel noted above; the topology does not
  mention it.
- Pages are described by their condition only. None says whether it links the
  stylesheet, which `live-form-state-survives-render` and the render-blocking
  behavior depend on.

## Passes

- Two containers with the browser and driver together is the right split;
  faulting the DevTools link would add only harness noise.
- Serving over HTTP and testing "rendered" as the template existing, not
  `:defined`, avoids the main vacuous-pass traps.
- Private fields `#slotted` and `#observer` do not block any workload oracle:
  observer state is visible through a constructor wrapper, capture effects
  through the DOM.
- The bridge idea is workable for delivering hits from the page (subject to
  I6), and SUT-side call sites run inside the class, so private fields are
  readable there.
- Build, export and type properties are plain Node steps with no timing need.
- `rendered-markup-html-round-trip`, `package-exports-resolve-and-load`,
  `renders-under-trusted-types`, `exported-class-matches-registry` have sound,
  cheap oracles.

## Uncertainties

- Whether the Antithesis JavaScript SDK catalogs assertions by scanning call
  sites, and whether a forwarded message is cataloged. Not checked (no web
  access, SDK not installed).
- Exactly which failures Antithesis network faults can surface to Chromium
  (for example a connection reset during a long partition). I assumed stalls
  only, within a test step's time budget.
- Whether Antithesis node hang skews in-page timers against driver reads as
  described in I7.5. Reasoned, not run.
- The GC retention case was run with a request that never answers, standing
  in for injected latency. It does not show how long real faults hold a load.
- Only Chromium shell 1255 was used.
- I did not check `tapout` runs or the packaging steps myself; those rows rely
  on the evidence files.
