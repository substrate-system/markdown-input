# `npm test` exits 0 when a failing assertion comes after one second of silence

- **Property:** `green-test-run-means-assertions-ran` -- if the test command exits 0, every registered test ran to completion, at least one assertion was evaluated and none failed
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, a broken component can pass CI
- **Engines:** chromium: reproduced, webkit: not run (`npm test` only uses chromium)
- **Test file:** `test/chaos/tooling.test.ts`
- **Test id:** `green-test-run-means-assertions-ran`

## Repro

```sh
CHAOS_REPRO='green-test-run-means-assertions-ran=AXicY2NgYGBkZOBiZAABMAXkMQGpaUAGVBwACxUAzg==' node --test test/chaos/tooling.test.ts
```

## Hegel blob

`AXicY2NgYGBkZOBiZAABMAXkMQGpaUAGVBwACxUAzg==`

Trace: `.scratch/faults/traces/green-test-run-means-assertions-ran.hegel.txt`

## Minimal counterexample

```ts
const steps_1 = [{ act: "fail", delay: 150 }];
const timeout_1 = null;
```

## Observed

One test waits 1500 ms and then asserts something false. `npm test` exits 0.
The output stops after the test's name: no `ok`, no `not ok`, no plan.

Two more suites were run by hand: a test that never settles, and one that
awaits `waitFor` on an element that never appears. Both exit 0 without a
plan. So does a suite of one pass, one hang and one failure, which prints
only `ok 1`.

## Expected

Exit 0 only if every test ended and at least one assertion passed. ADR-008
says a suite that passes wrongly is worse than no suite.

## Cause

In `tapout`, a separate package.
`node_modules/@substrate-system/tapout/dist/test-runner.html` sets
`window.testsFinished` after `autoFinishDelay` without a log line, 1000 ms
by default or about 80 percent of an explicit `--timeout`.
`dist/index.js` there then fails only on something that looks like a
failure, and never checks that a plan or an `ok` arrived. This repo's
`test` script (`package.json:11`) relies on that exit code.

## Fault injection

None: no injected fault is needed.

## Notes

The shrunk delay, 150, is a percentage of the cutoff. Delays in the test
stay well clear of the cutoff on both sides so that machine load does not
decide a case. Hegel stopped shrinking at its own time limit of 300
seconds; the case is already the simplest one the generator can make.

Suites that never fall silent get the right verdict both ways
(`green-test-run-means-assertions-ran-prompt` passes). The installed
`tapout` 0.0.37 runs unmodified, with a cached Chromium build standing in
for the one its Playwright expects.

Related: `green-test-run-means-assertions-ran--cpu-throttle.md` (same
cause, no timer in the test), and
`green-test-run-means-assertions-ran--no-assertions.md`.
