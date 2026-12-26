# `emit` and `dispatch` throw when the options are `null`

- **Property:** `host-env-emit-options` -- `emit` and `dispatch` treat every spelling of "no options" alike.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, only an explicit `null` triggers it
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-base-class.test.ts`
- **Test id:** `host-env-emit-nullish-options`

## Repro

```sh
CHAOS_REPRO='host-env-emit-nullish-options=AXicY2IAAi5GBjjFBAABBwAb' node --test test/chaos/host-env-base-class.test.ts
```

## Hegel blob

`AXicY2IAAi5GBjjFBAABBwAb`

Trace: `.scratch/faults/traces/host-env-emit-nullish-options.hegel.txt`

## Minimal counterexample

```
const method_1 = "emit";
const init_1 = null;
```

## Observed

`emit('probe', null)` and `dispatch('probe', null)` throw a `TypeError` and
no event is sent. `undefined` and `{}` work.

## Expected

The event is sent with the defaults, as `new CustomEvent('probe', null)`
does.

## Cause

The default value `opts = {}` applies to `undefined` only, and the next
statement reads properties of `null`
(`node_modules/@substrate-system/web-component/dist/index.js`, lines 108-124).

## Fault injection

None: no injected fault is needed.

## Notes

- A reviewer in the swarm raised this. The cause is upstream, in
  `@substrate-system/web-component`, not in `src/`.
- The declared type does not allow `null`, so the owner may well call this
  acceptable.
