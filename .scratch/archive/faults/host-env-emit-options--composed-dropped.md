# `emit` and `dispatch` ignore `composed`, so events cannot leave a shadow root

- **Property:** `host-env-emit-options` -- an event sent with `emit` or `dispatch` reaches the same listeners as a native `CustomEvent` with the same options.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, an instance inside a shadow root cannot notify its page, and nothing says so
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-base-class.test.ts`
- **Test id:** `host-env-emit-composed`

## Repro

```sh
CHAOS_REPRO='host-env-emit-composed=AXicY2MAAi5GBjjFyMgIYTCBWAADbQAw' node --test test/chaos/host-env-base-class.test.ts
```

## Hegel blob

`AXicY2MAAi5GBjjFyMgIYTCBWAADbQAw`

Trace: `.scratch/faults/traces/host-env-emit-composed.hegel.txt`

## Minimal counterexample

```
const method_1 = "emit";
const depth_1 = 1;
const init_1 = { composed: true };
```

## Observed

With `{ composed: true }` and the element one shadow root deep, the native
event is heard on the element, the shadow host and the document. The one
from `emit` is heard on the element only, and has `composed` false.

## Expected

The same listeners. ADR-005: "Components communicate outward by dispatching
events". The options are otherwise those of `CustomEvent`.

## Cause

`emit` reads only `bubbles`, `cancelable` and `detail` from its options and
`dispatch` copies the same three
(`node_modules/@substrate-system/web-component/dist/index.js`, lines 108-129).

## Fault injection

None: no injected fault is needed.

## Notes

- A reviewer in the swarm raised this. The cause is upstream, in
  `@substrate-system/web-component`, not in `src/`.
- TypeScript rejects the option, JavaScript callers get no hint.
- `bubbles`, `cancelable` and `detail` match the native event
  (`host-env-emit-other-options` passes).
