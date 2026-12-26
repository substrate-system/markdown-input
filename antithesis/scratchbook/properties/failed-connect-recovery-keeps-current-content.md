# failed-connect-recovery-keeps-current-content

## What led here

`connectedCallback` is not atomic. It runs four steps with no rollback and
no record of which step completed (`src/index.ts`):

1. line 47 `debug('connected')` (reads `localStorage`)
2. lines 52-56 capture into `#slotted`, guarded by `!this.#slotted.length`
3. line 59 `super.connectedCallback()` -> `render` (lines 101-108,
   `innerHTML` assignment)
4. lines 61-69 create and attach the `MutationObserver`

A throw at step 3 leaves `#slotted` filled while the authored children are
still live in the DOM. The host can keep editing them. On the next connect
the guard sees a non-empty `#slotted`, skips capture, and `render` replaces
the live children with the old strings.

## Failure scenario

Enforced Trusted Types (or any other exception from the `innerHTML`
setter) makes the first `render` throw. The host edits a child and appends
another. The condition clears and the element is moved or re-appended.
The edit reverts and the appended child is destroyed.

## What was run

Script: `exp-pd-failure-recovery/run.mjs` in the session scratchpad,
headless Chromium, bundled `dist/index.min.js`. The `innerHTML` setter was
patched to throw for `MD-INPUT` only (a stand-in for a Trusted Types
policy). A later run used a real enforced policy, below.

- after the failed upgrade: `:defined` true, DOM still `<p>mine</p>`
- `setAttribute('example', 'v2')` while failed: the change handler wrote
  "v2" into the authored `<p>` (lines 95-98), overwriting "mine"
- host then set that `<p>` to "edited" and appended `<p>added-later</p>`
- after restoring the setter and reconnecting:
  `<p>v2</p><ul><li><p>mine</p></li></ul>`. "edited" and "added-later"
  are gone and "mine" is back.

Real enforced Trusted Types (`exp-oq-b/rt.cjs` in the session
scratchpad, CSP header `require-trusted-types-for 'script'`): the first
connect threw "This document requires 'TrustedHTML' assignment" and left
`<p>mine</p>`. The host set the text to "edited" and appended
`<p>added-later</p>`, then registered a `default` Trusted Types policy
and re-appended the element. The list held only `<p>mine</p>`. A CSP
header cannot be withdrawn from a loaded page, so a late `default` policy
is how the condition clears under real enforcement.

Contrast, blocked storage (throw at step 1, `Storage.prototype.getItem`
patched): nothing had been captured, and reconnect after restoring gave
both current children in the list. So recovery after a step 1 failure
keeps current content; recovery after a step 3 failure does not.

## Current status

Violated for a failure in `render` (ran it). Satisfied for a failure in
`debug('connected')` (ran it).

Related: the existing reconnect behavior (children added after a
successful render are discarded on reconnect) is the same stale-snapshot
mechanism on the success path. The distinct point here is that nothing was
ever rendered, so the host has no reason to think the element has taken a
snapshot.

A throw in `render` also skips step 4. A later successful connect creates
the observer, so that part recovers (read, not run).

## Suggested instrumentation (all MISSING, per existing-assertions.md)

- In the workload: record the child list immediately before the recovering
  reconnect, then `assertAlwaysOrUnreachable` that each appears in the
  rendered list in order.
  Message: "reconnect after a failed connect renders the current children"
- Workload anchor: `assertSometimes(rendered, "md-input rendered on
  reconnect after a failed first connect")`.
- In the component: `assertReachable("md-input render threw after capture")`
  in a `catch` that rethrows, around `super.connectedCallback()`, so the
  search can branch from the partial state.

## Open Questions

- Is enforced Trusted Types (or any host that makes `innerHTML` throw) a
  supported environment? If not, this path is reached only by fault
  setup in the workload and the priority drops. `(needs human input)`
- Is `#slotted` meant to be a one-time snapshot by design (ADR-003)? If
  so, the invariant for a never-rendered element still differs, because no
  render ever consumed the snapshot. A yes to "snapshot at first connect,
  even a failed one" would invalidate the property. `(needs human input)`

## Relation to other properties

`post-capture-changes-survive-rerender` covers the same stale `#slotted`
mechanism after a successful render, and compares `innerHTML` before and
after a move. That check cannot express this case: the element was never
rendered, so the first successful render is expected to change
`innerHTML`. The check here compares the child list instead. The two can
be merged if the comparison is made child by child.

### Investigation Log

#### Is a host that makes `innerHTML` throw a supported environment?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows; searched for CSP and Trusted Types.
- Found: no mention of either. ADR-003 requires rendering by assigning
  `this.innerHTML`, with no `TrustedHTML` path. A run under a real
  enforced policy reproduced the violation (above).
- Not found: a list of supported host environments.
- Conclusion: `(needs human input)`.

#### Is `#slotted` meant to be a one-time snapshot by design?

- Examined: ADR-003, `src/index.ts:38-56`, README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows.
- Found: the comments say the children are captured "before the first
  render replaces them", and ADR-003 gives the reason as not destroying
  the consumer's children. ADR-003 attributes the capture to a
  constructor, which does not exist. The guard is
  `!this.#slotted.length`, so an empty capture is retaken, which means
  the code does not enforce a strict one-time snapshot.
- Not found: any statement about a connect that fails after capture.
- Conclusion: `(needs human input)`.
