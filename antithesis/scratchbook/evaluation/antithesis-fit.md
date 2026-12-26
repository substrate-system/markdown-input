---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Evaluation: Antithesis Fit

## Summary

Of 38 properties, I would keep 7 as Antithesis properties, move 23 to
property-based, unit or integration tests, and move 8 to CI. The
genuine Antithesis space in this SUT is small: when the definition
arrives relative to parsing, and what the host does during that window.
The catalog covers the first half and leaves the second almost
untouched.

The larger problems are in whether the fault-timing setup works at all.
The planned server lets the browser cache the script, several
`Sometimes` anchors need server-side failure modes that network faults
do not produce, and two invariants can report false violations while
faults are active.

## Findings, catalog-wide

### C1. Browser caching can take delivery faults out of play

`deployment-topology.md` ("`assets`") specifies a static file server and
says faults on that link change when the script and stylesheet reach the
browser. No artifact mentions cache headers, a fresh browser context per
load, or disabling the cache (grep for `cache|no-store` in the topology
and catalog returns only the "No application server ... cache" line).

Checked in headless Chromium 1255 with a server that sends
`last-modified`, as static servers commonly do: 4 navigations in one
context fetched the script once, and 1 `goto` plus 3 `reload()` calls
also fetched it once. After the first load in a context, no network
fault can delay, reorder or drop that script. This affects
`definition-timing-confluence`, `mid-parse-upgrade-conserves-content`,
`slotted-component-load-order`, `live-form-state-survives-render`,
`example-page-always-revealed`, `script-delivery-recovers-after-faults`
and every parse-order `Sometimes`. A cached script also changes which
orders occur, so the anchors could fire for a narrow set of orders only.

Suggested action: make `Cache-Control: no-store` (or a new context for
every load) a stated requirement of the `assets` container.

### C2. "Needs delivery-fault timing" overstates what the fault injector does

Every timing violation in the evidence files was produced by a server
or a test choosing the delay: two chunks 400 ms apart
(`definition-timing-confluence.md`), a split inside `<pre>` 500 ms apart
(`mid-parse-upgrade-conserves-content.md`), a script delayed 1200 ms
with a dropped stylesheet (`live-form-state-survives-render.md`). The
topology itself says "network faults alone rarely split the parse" and
asks for chunked flushing at a chosen offset. So the control variable is
the server's offset and pause. Network faults add jitter on top.

Two consequences. First, the label should read "needs controlled
delivery timing". Second, the offset, pause and load form must be drawn
from the Antithesis SDK random source so that Antithesis can branch on
them. The topology says "at an offset the workload chooses"; it mentions
SDK randomness only for the rejected single-container variant (line
103).

### C3. Network faults delay and break connections; they do not serve errors

Faults in `faults.md` drop, hold, delay and reorder packets. They do not
return a 404 or 503 for one asset, and they do not produce a clean
truncated 200. A held script request simply waits and then succeeds
when the fault ends. Anchors that require "the script failed" therefore
need a server-side failure mode chosen by the workload:

- `example-page-always-revealed`: `Sometimes` "example page loaded while
  its script failed". The HTML has to arrive and the script, requested a
  moment later, has to fail outright. By faults alone this is very
  unlikely.
- `script-delivery-recovers-after-faults`: `Sometimes` "md-input stayed
  undefined because its script did not arrive intact" (same), and
  "component script arrived truncated" (not producible by packet
  faults; the evidence file itself says "probably needs a custom fault
  or a faulty-server mode").
- `live-form-state-survives-render`: `Sometimes` "user typed into
  md-input while its stylesheet was missing and its script was late"
  (see P1).

The topology's server has one stated requirement, chunked flushing. It
also needs per-asset error, abort and truncation modes, or these
anchors will sit unfired and their `Always` partners will pass without
the failure case.

### C4. `Always` invariants under active faults lack arrival preconditions

- `definition-timing-confluence` compares against a reference DOM. If the
  script fetch failed or is still pending, the DOM differs because
  nothing rendered. Neither catalog nor evidence file says to skip the
  comparison until `md-input` is defined and rendered.
- `mid-parse-upgrade-conserves-content` requires every token in the body
  text "after load". A connection reset during a chunked response leaves
  a partial document, and tokens are missing for a reason unrelated to
  the component. The check needs an end-of-document sentinel.
- `example-page-always-revealed` asserts a deadline while faults are
  active. Measured from navigation, HTML latency, node throttling or a
  hang on `workload` breaks the deadline even for a correct guard. The
  evidence file says to skip when navigation fails, which does not cover
  slow arrival. The catalog types it Liveness but the invariant is a
  bounded safety check.

### C5. Deterministic checks are placed in the test template and spend timelines

`deployment-topology.md` ("Test template") puts
`singleton_driver_packaging` and `singleton_driver_tooling` in the same
`md-input` template as the browser drivers. A singleton driver is the
only driver in the timelines that choose it, so those timelines explore
nothing: the inputs are one built tarball and one fixed mutant list.
Ten entries are labelled "Deterministic check" and several "Operation
sequences only" entries are also a handful of fixed cases (see the
table). The catalog's own open question ("should they move to CI?")
should be answered yes on fit grounds: they are not waiting on any
information about timing.

### C6. Most "operation sequences" properties are property-based tests

20 entries are labelled "Operation sequences only", and the label is
honest about faults adding nothing. The sequence space is real, but it
is single-threaded and synchronous: a failing sequence fails every time.
A property-based test in a browser finds these and shrinks them
(`@hegeldev/hegel` is already in `devDependencies`, per
`package.json`). Whether Antithesis even gets coverage guidance for
JavaScript inside Chromium is an open question in the topology (line
185). Without it, Antithesis explores these sequences guided only by the
bridge assertions.

It is reasonable to keep a few of these oracles as cheap riders on the
timing driver (they cost little per step), but they should not justify
the Antithesis setup or be prioritized within it.

## Findings, underestimated value

### U1. Nothing explores host operations while the document is still loading

This is the largest miss under this lens. The topology separates
`parallel_driver_dom_sequences` (operations on a loaded page) from
`parallel_driver_load_order` (same static markup, compare the settled
DOM). No property or driver moves, writes `example`, types, clones or
removes an element while the HTML is still streaming and the definition
is landing. That is the combinatorial space a deterministic test is
least likely to cover: parser position times definition time times host
operation.

From reading `src/index.ts:52-59`: after a mid-parse definition,
`#slotted` holds a partial snapshot and later children sit outside the
list. A move during or after loading re-renders from the snapshot and
removes them. `definition-timing-confluence.md` ran the after-load move
and saw `b` disappear. A move while a child is still open, or an
attribute or property write between chunks, was not run by any evidence
file that I read.

Affected entries: `post-capture-changes-survive-rerender` (labelled
"Operation sequences only"), `mid-parse-upgrade-conserves-content`
(checks only after load), `property-write-survives-upgrade`.

Suggested action: give the load-order driver random host operations
during streaming, with the token-conservation oracle (excluding tokens
the host itself removed).

### U2. `property-write-survives-upgrade` has a real timing form

The catalog labels it "Operation sequences only" and mentions delaying
the script as widening the window. The realistic failure is a framework
assigning `el.example` while the bundle is still in flight, which is a
race between host code and delivery. It belongs with the timing
properties. The `Sometimes` "example property was assigned before
md-input upgraded" will fire easily.

## Findings, property-specific

### P1. `live-form-state-survives-render`: mislabelled in part, and its anchor can fire for the wrong reason

The move violation needs no faults (evidence "Scenario 2"). Only the
type-before-upgrade case is timing-dependent. For that case the catalog
says "drop or delay the separately served stylesheet". Checked in
Chromium 1255:

- A stalled stylesheet in `<head>` also holds back a deferred module
  script (undefined at 2 s with the script served after 0.3 s), though
  not an `async` one.
- With the stylesheet stalled, nothing had painted (no paint entries),
  yet driver mouse and keyboard input still changed the textarea. A
  human could not have seen the control.

So a driver can satisfy "typed while its stylesheet was missing" through
a stall that no user could act in. Require the stylesheet request to
have failed (a server mode, see C3), or require a first paint before
typing.

### P2. `release-tag-implies-published-version`: both `Sometimes` anchors are unreachable

`package.json` `preversion` is `npm run lint && stylelint src/*.css`,
and `sut-analysis.md` reports stylelint failing, so `npm version` stops
before any tag. Past that, `prepublishOnly` runs a build that exits 2
today. Neither "release attempt failed after the tag was pushed" (unless
the harness works around `preversion`) nor "release attempt published
and pushed" can fire on the current tree. The topology also has no git
remote or registry container (line 199), so there is no link to cut, and
two of its three failure scenarios need no network fault. Move to a
script test or drop.

### P3. `script-delivery-recovers-after-faults` mostly tests the browser

The evidence file records that nothing in the package retries and that
the one hazard (same-URL retry after a truncated 200) "is browser
module-map behavior, not code in this repo". With the property stated
over full reload, the SUT code has no way to make it fail short of not
rendering at all, which every other property checks. One integration
test is enough.

### P4. `example-page-always-revealed`: two fixed outcomes, no interleaving

The violations are "script never arrives", "script arrives after the
bound" and "`setItem` throws" (evidence table). Each is one
deterministic case against a 35-line page script. There is no state
space for Antithesis to search, and see C3 and C4 for the anchor and
deadline problems. Better as an integration test with request
interception.

### P5. Some in-page `Sometimes` conditions are not computable as written

- `definition-timing-confluence`, "md-input defined while its children
  were being parsed": `definition-timing-confluence.md` names a flag
  `definedMidChildren` but gives no condition. The page cannot observe
  whether the parser still has `md-input` open. Derive it in the driver
  from the server's split offset.
- `mid-parse-upgrade-conserves-content`, "md-input rendered while the
  parser may hold an open child": `readyState === 'loading' &&
  lastElementChild !== null` is also true when the split falls between
  children, so it can fire while the dangerous state (split inside a
  child) is never produced. Anchor on the server offset.

### P6. Label "Deterministic check" does not fit `slotted-element-round-trip-fidelity`

The catalog defines the label as "one fixed check per build decides it",
but the angle says "Generate element children". It is a generated input
space, so property-based testing. Same verdict, wrong label.

## Verdict per property

"PBT" means property-based test in a browser. "Label" is whether the
catalog's Antithesis Angle label is right.

| Property | Label | Verdict |
|---|---|---|
| `definition-timing-confluence` | Yes, with C2 | Keep (Antithesis) |
| `mid-parse-upgrade-conserves-content` | Yes, with C2 | Keep (Antithesis); add operations during load |
| `authored-content-conserved` | Yes | PBT |
| `slotted-component-load-order` | Partly: two orders, forceable | Keep as a variant inside the load-order driver |
| `attribute-connect-order-commutes` | Partly: depends on parse order | Unit test (three orders) |
| `lifecycle-outcomes-reached` | Partly: one anchor needs load timing | Keep, as anchors for the others |
| `reconnect-render-fixed-point` | Yes | PBT or unit |
| `rendered-output-rerender-fixed-point` | Yes | PBT |
| `post-capture-changes-survive-rerender` | No: timing form exists (U1) | Keep (Antithesis) if run during load; otherwise PBT |
| `live-form-state-survives-render` | Partly (P1) | Keep the upgrade half; move half is a unit test |
| `failed-connect-recovery-keeps-current-content` | Yes | Integration test with a stubbed throw |
| `direct-render-is-idempotent` | Yes, but fixed cases | Unit test |
| `rendered-markup-html-round-trip` | Yes | Unit test (wrapper matrix) |
| `attribute-value-stays-inert` | Yes | PBT |
| `captured-content-reparse-adds-no-active-nodes` | Yes | PBT or HTML fuzzer |
| `slotted-element-round-trip-fidelity` | No (P6) | PBT |
| `slotted-child-activates-once` | Yes | Integration test |
| `example-text-matches-attribute` | Yes | PBT |
| `property-write-survives-upgrade` | No (U2) | Keep (Antithesis) |
| `instance-update-isolation` | Yes, but few cases | Unit test |
| `shared-debug-storage-cannot-block-render` | Yes | PBT over `DEBUG` strings |
| `renders-under-trusted-types` | Yes | Integration test |
| `example-page-always-revealed` | No (P4) | Integration test |
| `script-delivery-recovers-after-faults` | Partly (C3, P3) | Integration test |
| `demo-preserves-origin-debug-setting` | Yes | Integration test |
| `one-observer-iff-connected` | Yes | PBT |
| `exported-class-matches-registry` | Yes, but three fixed pages | Unit test |
| `build-emits-complete-artifact-set` | Yes | CI |
| `package-exports-resolve-and-load` | Yes | CI |
| `every-format-defines-element` | Yes | CI |
| `consumer-install-runtime-deps` | Yes | CI |
| `published-types-resolve` | Yes | CI |
| `release-tag-implies-published-version` | No (P2) | CI or script test, or drop |
| `green-test-run-means-assertions-ran` | Partly: synthetic delays on the runner | CI (tests `tapout`, not the component) |
| `test-suite-rejects-broken-component` | Yes | CI (mutation script) |
| `event-namespace-agreement` | Yes, but one case | Unit test |
| `removed-instances-are-reclaimable` | Yes | Integration test with forced collection |
| `editing-surface-is-reachable` | Yes | Acceptance test; its `Sometimes` cannot fire today |

## Sometimes and Reachable anchors, can they fire

- Fire readily: the four `definition-timing-confluence` orders and the
  mid-parse anchor (given a chunking server and no cached script),
  "a slotted component was defined before md-input", "example property
  was assigned before md-input upgraded", "a control was edited before
  the element was defined" (by script writes), the operation-only
  anchors in `rendered-output-rerender-fixed-point`,
  `failed-connect-recovery-keeps-current-content`,
  `shared-debug-storage-cannot-block-render`,
  `captured-content-reparse-adds-no-active-nodes`,
  `slotted-child-activates-once` and
  `green-test-run-means-assertions-ran`.
- Fire only if the generator adds a specific piece: "md-input
  connectedCallback ran on a detached element" needs the custom
  "remover" element from `lifecycle-outcomes-reached.md`; "md-input
  defined before its tag was parsed" needs a pause before the tag or a
  parser-blocking script after an inline `import()`.
- Need a server failure mode (C3): the script-failed, truncated and
  stylesheet-missing anchors.
- Cannot fire today: both release anchors (P2), and "keyboard input
  changed the content of an md-input" (expected, no editing surface).

## Passes

- All 8 fault-timing entries depend on delivery or a release link; none
  claims a network partition between components that do not exist.
- The split of assets and browser into two containers is right for
  fault injection, and keeping driver and browser together is right.
- The topology correctly says the deferred module form never varies the
  order and that a workload using only it passes vacuously.
- The 20 "Operation sequences only" entries do not claim fault value.
- Reference-DOM comparison is a good oracle for load-order confluence.
- Using `eventually_` or stop-faults for the reload check is correct.
- Clock jitter is not relied on by any property.

## Uncertainties

- Chromium only. The stylesheet and cache behaviors in C1 and P1 were
  run once each in headless shell 1255 with a hand-written server
  (`/private/tmp/claude-501/s/193664394812/scratchpad/exp-fit/run.cjs`
  and `more.cjs`), not on the planned `assets` image.
- How Antithesis network faults surface to Chromium (stall versus
  connection reset) was reasoned from `faults.md`, not observed.
- Whether `Sometimes` and `Reachable` messages forwarded through the
  `exposeBinding` bridge are registered as expected properties when they
  never fire. If they are not, an unfired anchor is silently absent
  instead of reported, which would hide the problems in C1 and C3.
- Whether Antithesis provides JavaScript coverage inside Chromium (C6).
- The brief gave an older commit for this file's frontmatter. The
  orchestrator restamped it to `73a30d8`, the commit the other artifacts
  record; the only changes between the two are the class rename and the
  scratchbook itself.
