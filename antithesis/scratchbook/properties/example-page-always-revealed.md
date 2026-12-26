# example-page-always-revealed

## What led here

`example/index.html:12-14` hides the page with
`html.reduce-fouce { opacity: 0 }`. The only thing that removes the class
is `example/index.ts:28-35`, at the end of the module that also imports
the component and writes `localStorage` (lines 4-8). The 2000 ms timer
lives inside the thing it is supposed to guard against. ADR-006 line 54
claims the timeout reveals the page even if a component never defines.

## Failure scenarios and what was run

Script: `exp-pd-failure-recovery/fouce.mjs` in the session scratchpad,
serving the built example (`public/`) to headless Chromium. That is the
`build-example` output, which takes the `setItem` branch at
`example/index.ts:5` (built and checked); everything is one script asset.

| Condition | 3.5 s | 7.5 s | after reload, fault gone |
|---|---|---|---|
| no fault | visible | -- | -- |
| script connection dropped | hidden | hidden | visible |
| script delayed 6 s | hidden | visible | visible |
| `setItem` throws QuotaExceededError | hidden, component rendered | hidden | hidden (fault persists) |

Points that are easy to miss:

- The deadline is measured from script execution, not from navigation, so
  a slow script adds its whole delay to the blank time.
- `setItem` can throw while `getItem` works (full quota). The component
  then renders correctly and the page stays blank on every reload.
  `removeItem` on the production-mode branch (line 7), which the deployed
  demo does not take, is inside the same module (reading only).
- `<noscript>` does not apply to any of these.
- A blocked-storage document throws at the `localStorage` access on line 5
  too (reading).

## Current status

Violated (ran it) for dropped script, delayed script and throwing
`setItem`.

## Suggested instrumentation (all MISSING, per existing-assertions.md)

- Workload: at a fixed bound (for example 2000 ms plus slack; whether it
  counts from navigation or from script start is open, see below), read
  computed `opacity` of `html`;
  `assertAlways(opacity === '1', "example page is revealed within its
  deadline")`. No quiet period needed: the guard's claim is precisely that
  faults on component loading do not keep the page hidden. The HTML itself
  must have arrived; skip the check when navigation fails.
- Anchor: `assertSometimes(scriptFailedToLoad, "example page loaded while
  its script failed")` so the check is not vacuous.
- A browser-side `assertReachable` cannot live in `example/index.ts` for
  the failure case, because the failing path is the one where that module
  does not run. Observe from the driver.

## Open Questions

- Is the example page in scope as SUT, or only a demo? If demo only,
  priority drops to Low. `(partial: README and ADR-006 tell consumers to
  adopt this pattern; no statement about testing priority)`
- What deadline is intended, from navigation or from script start? From
  script start, the delayed-script row is not a violation and the check
  needs an in-page timestamp. The dropped-script and throwing-`setItem`
  rows violate the claim either way. `(needs human input)`

### Investigation Log

#### Is the example page in scope as SUT, or only a demo?

- Examined: ADR-006, README "Avoid a flash of undefined content", `example/index.ts` comments, `gh-pages.yml`.
- Found: ADR-006 says the page-level layer is demonstrated in `example/` and that the README has to tell consumers to adopt it; the README does, with the same code. The page is also deployed as the live demo.
- Not found: A statement of how much the example matters as a test target.
- Conclusion: Partly answered: it is the reference implementation of a documented consumer pattern. Priority is a human call.

#### Is the deadline stated relative to navigation or to script start?

- Examined: ADR-006 (Decision, safeguards paragraph, Consequences), README snippet and prose, `example/index.ts:19-35`, `example/index.html`.
- Found: Neither. ADR-006 says the `Promise.race` timeout "reveals the page after two seconds even if a component never defines"; the README comment says "reveal anyway after two seconds". Both show a timer created inside the script, so as written code it counts from script execution. The stated purpose is that the page is not left blank.
- Not found: Any mention of navigation, first paint or load as the reference point.
- Conclusion: Needs human input.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I7.5 and I4, fit 4: the oracle is now the removal of the `reduce-fouce` class from `html` (DOM state, `example/index.ts:37`) with a reveal timestamp recorded in the page relative to script start, not computed opacity read at a deadline counted from navigation. It must be checked by a driver command while faults are active; an `eventually_` command only sees recovery.
- Fit 3 and implementability I2: a failed script needs a server error, reset or hold mode. Network faults mostly stall the whole link.
