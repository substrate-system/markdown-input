# Visiting the demo overwrites the `DEBUG` setting of the origin

- **Property:** `demo-preserves-origin-debug-setting` -- loading the demo does not overwrite or delete a `DEBUG` value it did not create.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, demo page only, but the key is shared by every page on the origin
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-demo.test.ts`
- **Test id:** `demo-preserves-origin-debug-setting`

## Repro

```sh
CHAOS_REPRO='demo-preserves-origin-debug-setting=AAIAAAAACgEAAAABBAAAAAA=' node --test test/chaos/host-env-demo.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAABBAAAAAA=`

Trace: `.scratch/faults/traces/demo-preserves-origin-debug-setting.hegel.txt`

## Minimal counterexample

```
const DEBUG_1 = "";
```

## Observed

Any `DEBUG` value seeded before the visit reads `md-input` afterwards, in the
build that `build-example` makes and GitHub Pages serves.

## Expected

The seeded value (catalog entry).

## Cause

`example/index.ts:5` writes the key unconditionally when the build is not in
production mode. The deployed build uses `--mode staging`.

## Fault injection

None: no injected fault is needed.

## Notes

- A consumer page with `DEBUG` unset logs nothing
  (`demo-preserves-origin-debug-setting-silent` passes).
- Related: `--plain-build` for the other branch.
- Open question: is logging on the public demo intended?
