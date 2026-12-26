# A passing assertion whose message says "Failed" fails the run

- **Property:** `green-test-run-means-assertions-ran` -- if the test command exits 0, every registered test ran to completion, at least one assertion was evaluated and none failed
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, a false alarm, but a confusing one
- **Engines:** chromium: reproduced, webkit: not run (`npm test` only uses chromium)
- **Test file:** `test/chaos/tooling.test.ts`
- **Test id:** `green-test-run-means-assertions-ran-wording`

## Repro

```sh
CHAOS_REPRO='green-test-run-means-assertions-ran-wording=AXicY2IAAi5GBjjFBAABBwAb' node --test test/chaos/tooling.test.ts
```

## Hegel blob

`AXicY2IAAi5GBjjFBAABBwAb`

Trace: `.scratch/faults/traces/green-test-run-means-assertions-ran-wording.hegel.txt`

## Minimal counterexample

```ts
const subject_1 = "saving";
const phrase_1 = "Failed is shown";
```

## Observed

One passing assertion with the message `saving Failed is shown`. The output
has `ok 1` and the plan `1..1`, and `npm test` exits 1 with "Tests
failed".

## Expected

A run whose every assertion passed exits 0. Ordinary expectation of a TAP
consumer; this is the converse of the catalog property.

## Cause

`node_modules/@substrate-system/tapout/dist/index.js` treats any console
line that contains `Failed`, `FAIL` or `Error:` as a failure, `ok` lines
included. The cause is upstream.

## Fault injection

None: no injected fault is needed.

## Notes

A component for editing text will want tests about error states, which is
where such words appear. Any other wording is harmless
(`green-test-run-means-assertions-ran-wording-other` draws arbitrary text
and passes).
