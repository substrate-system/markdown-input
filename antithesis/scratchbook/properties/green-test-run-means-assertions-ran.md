# green-test-run-means-assertions-ran

## What led here
Every other property assumes that a failing check gets reported. The
project's own runner does not guarantee that. `npm test` pipes the bundle
to `tapout`, whose page marks the run finished after a quiet period:
`autoFinishDelay = max(500, min(5000, timeoutMs * 0.2))`, 1000 ms with the
default 5000 ms timeout
(node_modules/@substrate-system/tapout/dist/test-runner.html:31, 46-55).
`dist/index.js` (from line 136) then fails only if it saw a page error,
console output that looks like a failure (`not ok`, `Error:`, `Failed`,
`FAIL`, or `console.error`), or a timeout. It never checks that a TAP plan or any `ok` line arrived.

`test/index.ts:11` awaits `waitFor('md-input')`, which sat silent past the
1 s cutoff when the element was absent. The only test's own failure path
is therefore cut off.

## Property
If the test command exits 0, every registered test ran to completion, at
least one assertion was evaluated, and none failed.

## Evidence (ran it)
A scratch copy of tapout with only the port and browser path changed
(`exp-pd-wildcard/r` in the session scratchpad), Chromium shell 1255.

| Test bundle | Exit | Output |
|---|---|---|
| repo test, unchanged | 0 | `ok 1`, plan `1..1` |
| repo test, line that inserts the element removed | 0 | no `ok`, no plan |
| same, component import also removed | 0 | no `ok`, no plan |
| failing assertion after 500 ms | 1 | `not ok 1` |
| failing assertion after 900 ms | 1 | `not ok 1` |
| failing assertion after 1200 ms | 0 | no assertion line |
| failing assertion after 3000 ms | 0 | no assertion line |
| three tests, the second never settles, the third fails | 0 | only `ok 1` |

Current state: VIOLATED. In each false pass the log says "Tests
auto-finished (no explicit completion detected)". So does the genuine
pass, so that line alone does not separate them. The missing plan line
(`1..N`) does.

## Explicit `--timeout` does not fix it

Read from `dist/cli.js`, `dist/index.js` and `dist/test-runner.html`, and
the tapout README section on `-t`. `-t` sets `custom=true`, and the
cutoff becomes `max(1000, min(timeout - 250, floor(timeout * 0.8)))`
milliseconds of silence. The runner page has a `noAutoFinish` URL
parameter, but `dist/index.js` never passes it and the CLI has no flag
for it. Setting `window.testsFinished` ends a run early; it does not
require a plan.

The same value is also the outer limit on the whole run, so a run whose
last output comes later than about 20 percent of the timeout ends as
"Tests timed out" unless the test sets `window.testsFinished`.

Ran with a patched copy (port and browser path only):

| Test bundle | `-t` | Exit | Output |
|---|---|---|---|
| failing assertion after 3000 ms | 3000 | 0 | no assertion line |
| failing assertion after 3000 ms | 10000 | 1 | `not ok 1`, then timed out |
| failing assertion after 9000 ms | 10000 | 0 | no assertion line |
| one `ok`, then never settles | none | 0 | `ok 1`, no plan |
| one `ok`, then never settles | 10000 | 0 | `ok 1`, no plan |
| `waitFor` on an absent element | none | 0 | no assertion line |
| `waitFor` on an absent element | 10000 | 1 | `not ok 1`, then timed out |

So a longer timeout widens the window and catches the `waitFor` failure,
but any hang or late failure past the cutoff is still green. The property
applies to every CLI configuration.

## Why timing matters
The verdict flips between 900 ms and 1200 ms of silence. A machine slow
enough to push a failing assertion past the cutoff turns red into green.
CPU throttling was not run; this follows from the measured cutoff.

## Instrumentation (all MISSING, per existing-assertions.md)
- Workload: run the test command, parse TAP, then
  `assertAlways(exit !== 0 || (plan === okCount && okCount > 0),
  'test command exit 0 implies a complete passing TAP plan')`.
- Workload: `assertSometimes(assertionDelayMs > 1000, 'a test assertion
  settled after the runner auto-finish window')`.
- The runner binds port 8123, so runs must be serialized or `listen`
  errors will hide the signal.

## Open Questions

- None

### Investigation Log

#### Is the runner in scope?

- Examined: `package.json` `test` script and `devDependencies`, ADR-008,
  CI workflow, installed `@substrate-system/tapout`.
- Found: `npm test` is the repo's own command and CI depends on its exit
  code. ADR-008 names tapout as the thing that runs the tests and reports
  TAP.
- Conclusion: resolved. The property is stated over `npm test` as this
  repo configures it, so it is about this repo whether or not tapout
  itself is in scope. Where a fix would go is a separate matter.

#### Does passing an explicit `--timeout` help?

- Examined: `dist/cli.js`, `dist/index.js`, `dist/test-runner.html`,
  tapout README "`-t`, `--timeout`" and "`window.testsFinished`"; runs in
  `exp-oq-e/r` in the session scratchpad, Chromium shell 1255.
- Found: it moves the cutoff to about 80 percent of the value. No CLI
  option disables auto-finish or requires a plan. See the table above.
- Conclusion: resolved, no.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W6: rationale now says the cause is in `tapout`, a separate package.
- Implementability I4: the planned tooling command ran only the repo test and component mutants, which never produce a late or missing assertion. Synthetic test bundles are required or the `Always` passes vacuously and the `Sometimes` never fires.
