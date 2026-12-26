# A clean install cannot resolve `@substrate-system/debug`

- **Property:** `consumer-install-runtime-deps` -- every runtime import in the shipped files is satisfied by the declared dependencies
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, the main usage line fails for every bundler user
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `consumer-install-runtime-deps`

## Repro

```sh
CHAOS_REPRO='consumer-install-runtime-deps=AXicY2IAAi5GBgQFAAEFABk=' node --test test/chaos/package.test.ts
```

## Hegel blob

`AXicY2IAAi5GBgQFAAEFABk=`

Trace: `.scratch/faults/traces/consumer-install-runtime-deps.hegel.txt`

## Minimal counterexample

```ts
const entry_1 = "esm";
const tool_1 = "esbuild";
```

## Observed

In a project holding the packed tarball and its declared dependencies,
bundling `import '@substrate-system/markdown-input'` with esbuild fails:
`Could not resolve "@substrate-system/debug"`.

## Expected

Every import in the shipped files is met by the declared dependencies.
ADR-001 puts runtime dependencies in `dependencies` so that consumers get
them.

## Cause

`src/index.ts:2` imports `@substrate-system/debug`, and `package.json:50`
lists it under `devDependencies` only. `build-esm` and `build-cjs` leave
it external. None of the declared dependencies brings it along.

## Fault injection

None: no injected fault is needed.

## Notes

With `debug` added by the consumer, all three entries resolve in esbuild,
rolldown and Node (`consumer-install-runtime-deps-with-debug` passes), so
it is the only missing package. `./min/index` bundles its dependencies and
is not affected.

The dependency closure was copied from the repo's `node_modules`, since no
registry may be used. Version selection by a registry was not exercised.
See `consumer-install-runtime-deps--unused.md` for the other direction.
