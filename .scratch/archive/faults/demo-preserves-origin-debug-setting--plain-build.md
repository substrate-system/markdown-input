# A production build of the demo deletes the `DEBUG` setting of the origin

- **Property:** `demo-preserves-origin-debug-setting` -- loading the demo does not overwrite or delete a `DEBUG` value it did not create.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, this build is not the deployed one
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-demo.test.ts`
- **Test id:** `demo-preserves-origin-debug-setting-plain-build`

## Repro

```sh
CHAOS_REPRO='demo-preserves-origin-debug-setting-plain-build=AAIAAAAACgEAAAABBAAAAAA=' node --test test/chaos/host-env-demo.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAABBAAAAAA=`

Trace: `.scratch/faults/traces/demo-preserves-origin-debug-setting-plain-build.hegel.txt`

## Minimal counterexample

```
const DEBUG_1 = "";
```

## Observed

Any `DEBUG` value seeded before the visit is gone afterwards, in the output
of an ordinary `vite build`.

## Expected

The seeded value (catalog entry).

## Cause

`example/index.ts:7` removes the key in production mode, whoever set it.

## Fault injection

None: no injected fault is needed.

## Notes

- The other branch of the same `if` as
  `demo-preserves-origin-debug-setting.md`.
