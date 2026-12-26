# `console.warn` or `console.group` in tested code crashes the test runner

- **Property:** `green-test-run-means-assertions-ran` -- if the test command exits 0, every registered test ran to completion, at least one assertion was evaluated and none failed
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, one harmless warning ends the run before any result
- **Engines:** chromium: reproduced, webkit: not run (`npm test` only uses chromium)
- **Test file:** `test/chaos/tooling.test.ts`
- **Test id:** `green-test-run-means-assertions-ran-console`

## Repro

```sh
CHAOS_REPRO='green-test-run-means-assertions-ran-console=AAEAAAAACgEAAAAD' node --test test/chaos/tooling.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAD`

Trace: `.scratch/faults/traces/green-test-run-means-assertions-ran-console.hegel.txt`

## Minimal counterexample

```ts
const call_1 = "warn('x')";
```

## Observed

A test calls `console.warn('x')` and then passes an assertion. The runner
process dies with `TypeError: console[msg.type(...)] is not a function`
and exits 1, before any result is printed. `console.group` and
`console.groupCollapsed` do the same.

## Expected

The warning is printed and the run passes. `console.error` is a failure by
the runner's design and is not part of this property.

## Cause

`node_modules/@substrate-system/tapout/dist/index.js` calls
`console[msg.type()](text)`. Playwright names these types `warning`,
`startGroup` and `startGroupCollapsed`, and Node's `console` has no such
methods. The cause is upstream.

## Fault injection

None: no injected fault is needed.

## Notes

The run is red, so nothing is hidden, but the output does not point at the
warning. A dependency that starts to warn is enough to trigger it. The
other console methods tried are harmless
(`green-test-run-means-assertions-ran-console-other` passes): `log`,
`info`, `debug`, `dir`, `table`, `count`, `assert`, `trace` and `clear`.
