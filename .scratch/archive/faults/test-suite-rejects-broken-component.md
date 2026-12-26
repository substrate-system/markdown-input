# The project test passes with a component that is never defined

- **Property:** `test-suite-rejects-broken-component` -- for each component mutant in a fixed list, the project test command exits non-zero
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, no behavior of the component is protected
- **Engines:** chromium: reproduced, webkit: not run (`npm test` only uses chromium)
- **Test file:** `test/chaos/tooling.test.ts`
- **Test id:** `test-suite-rejects-broken-component`

## Repro

```sh
CHAOS_REPRO='test-suite-rejects-broken-component=AAEAAAAACgEAAAAA' node --test test/chaos/tooling.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/test-suite-rejects-broken-component.hegel.txt`

## Minimal counterexample

```ts
const mutant_1 = "never defined";
```

## Observed

With `MarkdownInput.define()` removed from `src/index.ts`, `npm test`
prints `ok 1` and exits 0. All seven silent mutants were run once each,
and all seven pass:

| Mutant | Exit |
|---|---|
| never defined | 0 |
| renders nothing | 0 |
| defined under another name | 0 |
| never renders on connect | 0 |
| authored children are lost | 0 |
| attribute changes are ignored | 0 |
| observer is never disconnected | 0 |
| syntax error | 1 |
| throws while the module loads | 1 |
| throws while it renders | 1 |

## Expected

The test command fails for each mutant. ADR-008 says a suite that passes
wrongly is worse than no suite. The unmutated project passes, and that
control runs before any mutant is judged.

## Cause

`test/index.ts:5-14` inserts an `<md-input>` tag and asserts that
`document.querySelector` finds it, which is true of any unknown element.

## Fault injection

None: no injected fault is needed.

## Notes

This is separate from `green-test-run-means-assertions-ran.md`: here the
assertion runs and passes. Mutants that throw are caught by the runner's
error listener, not by an assertion
(`test-suite-rejects-broken-component-throws` passes).

Which mutants must be caught is an open question in the catalog. The new
suite under `test/chaos/` is not part of `npm test`.
