# `on('*')` is accepted but can never fire

- **Property:** `host-env-on-emit-agree` -- a name that `on` accepts is one that `emit` can send.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, a silent mistake for someone who expects a wildcard listener
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-base-class.test.ts`
- **Test id:** `host-env-on-accepts-what-emit-sends`

## Repro

```sh
CHAOS_REPRO='host-env-on-accepts-what-emit-sends=AAIAAAAACgEAAAABAAoBAAAAAA==' node --test test/chaos/host-env-base-class.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAABAAoBAAAAAA==`

Trace: `.scratch/faults/traces/host-env-on-accepts-what-emit-sends.hegel.txt`

## Minimal counterexample

```
const name_1 = "*";
```

## Observed

`emit('*')` throws and `on('*', handler)` returns normally. The handler is
never called. Every other name works on both sides, including the empty
string and names with a colon or a space.

## Expected

Both accept the name or both reject it. `emit` forbids the literal `*`, so
`on` is the only place that could tell the caller.

## Cause

`emit` has the check (`node_modules/@substrate-system/web-component/dist/index.js`,
line 109), `on` (line 130) does not.

## Fault injection

None: no injected fault is needed.

## Notes

- A reviewer in the swarm raised this. The cause is upstream, in
  `@substrate-system/web-component`, not in `src/`.
