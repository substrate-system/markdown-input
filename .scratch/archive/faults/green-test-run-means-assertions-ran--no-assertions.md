# `npm test` exits 0 when no assertion was evaluated at all

- **Property:** `green-test-run-means-assertions-ran` -- if the test command exits 0, every registered test ran to completion, at least one assertion was evaluated and none failed
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, an emptied or skipped test file looks like a pass
- **Engines:** chromium: reproduced, webkit: not run (`npm test` only uses chromium)
- **Test file:** `test/chaos/tooling.test.ts`
- **Test id:** `green-test-run-means-assertions-ran-empty`

## Repro

```sh
CHAOS_REPRO='green-test-run-means-assertions-ran-empty=AAEAAAAACgEAAAAA' node --test test/chaos/tooling.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/green-test-run-means-assertions-ran-empty.hegel.txt`

## Minimal counterexample

```ts
const suite_1 = "no tests registered";
```

## Observed

A test file that registers no test exits 0 after a second of silence. So do
a file whose only test is skipped, and a test that asserts nothing (that
one prints the plan `1..0`). All three were run.

## Expected

A green run evaluated at least one assertion, as the catalog entry says.

## Cause

The same missing check as in `green-test-run-means-assertions-ran.md`:
`node_modules/@substrate-system/tapout/dist/index.js` never asks whether
any assertion was reported.

## Fault injection

None: no injected fault is needed.

## Notes

Reported apart from the late-assertion fault because no timing is involved:
a runner that waited for ever would still have to decide what an empty run
means. For this repo it matters when `test/index.ts` loses its test by
accident, for example in a merge.
