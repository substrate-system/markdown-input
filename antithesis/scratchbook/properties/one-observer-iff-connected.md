# one-observer-iff-connected

## What led here
`connectedCallback` (`src/index.ts:46-70`) creates the observer after
`super.connectedCallback()`, which runs `innerHTML` and therefore runs
nested custom-element reactions synchronously. If one of them moves or
removes the host, `disconnectedCallback` (72-76) and possibly a nested
`connectedCallback` run before line 61. The outer call then assigns
`#observer` without checking `isConnected` or an existing observer.

## Property
After any DOM operation settles, each `md-input` has exactly one observing
MutationObserver if connected and none if detached.

## Failure scenario
A slotted component relocates the host on connect (portals, dialog or
toolbar libraries). One observer is leaked and can never be disconnected,
or a detached element stays observed.

A second route needs no re-entrancy: `disconnectedCallback` calls
`debug('disconnected')` (`src/index.ts:73`) before `disconnect()` (:74), and
the logger reads `localStorage` and compiles `DEBUG` without a try/catch.
Storage access starts throwing, or other code writes an invalid `DEBUG`
pattern, while an element is connected; the element is then removed. See
"Evidence: storage fault".

## Evidence (ran it)
Same `run.cjs`, with `window.MutationObserver` wrapped before importing the
bundle to count observe and disconnect per target.
- Child moves the host once: 2 live while connected, 1 after removal.
- Child removes the host: 1 live while detached.
- Child moves the host on every connect: recursion through `render` until
  "Maximum call stack size exceeded", 22 levels, 21 observers left after
  removal. The unbounded recursion is induced by the child, so it is not
  counted as a separate md-input property.
- Ordinary append and remove were not part of this run; sut-analysis.md
  reports the problem only under re-entrancy.

Current code: VIOLATES under re-entrancy, and under ordinary append and
remove when the logger throws.

## Evidence: storage fault (ran it)
`exp-oq-d/run.cjs`, built bundle, headless Chromium 1255. Same result for
`getItem` patched to throw and for `DEBUG='('`:
- `remove()` during the fault: detached, 1 live observer.
- Fault cleared, `append` then `remove()`: still 1 live. The reconnect
  overwrote `#observer` without disconnecting the old one, so it is leaked
  for the life of the element.
- A second remove-and-append during a fault adds another: 2 live while
  connected.

## Impact limit
The observer callback only calls `debug`, so today the leak has no visible
effect beyond duplicate log lines and retained work.

## Implementation notes
The re-entrancy route needs operation sequences only; the nested element
must be defined, and the children present, when the host connects. The
storage route needs the workload to toggle storage access or `DEBUG`
between operations.

## Suggested assertions (all MISSING, per existing-assertions.md)
- Workload: `assertAlways(liveCount === (el.isConnected ? 1 : 0),
  'md-input observers never outlive or outnumber the connection')`.
- SUT side: `assertUnreachable('md-input replaced a live MutationObserver')`
  before line 61 when `#observer` is non-null, and a separate
  `assertUnreachable('md-input observed itself while detached')` when
  `!this.isConnected` there.

## Open Questions

- Will the observer survive a rewrite and do real work? If it starts
  updating state, the leak becomes duplicated updates and priority rises.
  `(needs human input)`
- Are host-moving children in scope? If not, the re-entrancy route drops
  out; the storage-fault route still violates the invariant.
  `(needs human input)`

## Additional evidence (focus: Resource Boundaries)

Ran headless Chromium shell 1255 against the built `index.min.js`, with
`MutationObserver` wrapped before import. Playwright creates one observer
of its own on `#document`; it is excluded from these counts.

- One instance, created and then moved between two parents 1000 times:
  1001 `observe` calls, 1 live observer. After `remove()`: 0 live.
  Ordinary move cycles SATISFY the property in this run.
- 320 `document.body.innerHTML += '<md-input></md-input>'` in a row:
  51360 `observe` calls in total, 320 live observers for 320 connected
  hosts. Replaced instances were disconnected.

So without re-entrancy or a logger fault no excess was observed. A
workload should count per target element (not globally) and ignore
observers on other targets, or the harness's own observer is counted.

### Investigation Log

#### Will the observer survive a rewrite and do real work?

- Examined: `src/index.ts:58-76`, README, `docs/`, `WIP.md`; searched for `observer`.
- Found: The callback only calls `debug`. No doc mentions the observer.
- Not found: Any statement of what it is for later.
- Conclusion: Needs human input.

#### Are host-moving children in scope?

- Examined: README, `docs/adr/`, `docs/GLOSSARY.md`; searched for `portal`, `nest`, `observer`.
- Found: No statement about what slotted children may do.
- Not found: Any statement of intent.
- Conclusion: Needs human input. It no longer decides whether the property is violated.

#### Does `remove()` with blocked storage leave the observer attached? (assigned check)

- Examined: `src/index.ts:72-76`; ran `exp-oq-d/run.cjs`.
- Found: Yes, with a throwing `getItem` and with `DEBUG='('`; the observer is then orphaned by the next connect.
- Not found: Nothing further.
- Conclusion: Scope widened: violated under ordinary operations plus a storage fault.

## Additional evidence (evaluation gap: document adoption)

Same run as in `post-capture-changes-survive-rerender.md` (`taskb.cjs`,
section B1, Chromium 1255 and WebKit 2388). For each of three document
kinds: 0 live observers after `adoptNode`, 1 after insertion in the other
document, 0 after adoption back, 1 after insertion, 0 after `remove()`.
SATISFIED under adoption.

Removing an iframe that holds the element leaves it connected to the
iframe's document with 1 live observer, and no disconnect runs. That
agrees with the invariant (`isConnected` is still true). Moving it back
gave 1.

An already upgraded element does render and observe in a document with no
window. The oracle can therefore include upgraded elements in any
document; only never-upgraded ones have to be excluded.

## Additional evidence (evaluation gap: re-entrancy)

`taskb.cjs`, section B2. The host-moving child leak was seen again in both
engines: 2 live after one move, 1 live while detached after a removal, 2
after re-append. A child that moves the host on every connect recursed
until the stack overflowed: 22 live observers in Chromium, about 1400 in
WebKit.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W2: restated from "exactly one observer while connected" to "none after disconnect, no growth while connected". Exactly one is not a user concern; removing the log-only observer, or needing two, would have violated the old wording.
- Implementability I7.4: the workload assertion message changed to "md-input observers never outlive or outnumber the connection" (was "md-input holds one observer exactly while connected"). The count is per target, scoped to upgraded elements (later widened to any document, see the gap-fill note below): an element in a `DOMParser` document is `isConnected` but never upgraded, and one whose connect threw has no observer for a reason another property reports.
- Gap fill (coverage 10 and 13): adoption added to the operations (satisfied under adoption); the count is scoped to upgraded elements in any document. The re-entrancy leak was seen again. See "Additional evidence" above.
