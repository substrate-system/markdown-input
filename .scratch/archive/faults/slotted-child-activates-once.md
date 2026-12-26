# Slotted images take effect twice at the first render, others when the script is late

- **Property:** `slotted-child-activates-once` -- a child of `<md-input>` causes the same external effects as in an element that is not defined
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, handlers and callbacks run twice
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-effects.test.ts`
- **Test id:** `slotted-child-activates-once`

## Repro

```sh
CHAOS_REPRO='slotted-child-activates-once=AAQAAAABAQAKAQAAAAABAAAKAQAAAAA=' node --test test/chaos/serialization-effects.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAAKAQAAAAA=`

Trace: `.scratch/faults/traces/slotted-child-activates-once.hegel.txt`

## Minimal counterexample

```ts
const kinds_1 = ["image"];
const order_1 = "early";
```

## Observed

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected

  [
    [
+     2
-     1
    ]
  ]
```

Each number counts load, error or `connectedCallback` events for one child.
Measured for each kind alone in Chromium, where the undefined twin always gives 1:

| Child | defined before the children | defined after |
|---|---|---|
| image, loading or broken | 2 | 2 |
| `iframe` | 1 | 2 |
| custom element | 1 | 2 |

## Expected

One effect per child, as in an element with an undefined name.

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
The original has already started loading, and the copy starts again.

## Fault injection

None: no injected fault is needed.

## Notes

The generator mixes a working image, a broken image, an `iframe` and a custom
element, each with its own `no-store` URL. Components defined after `md-input` pass on their
own in `slotted-child-activates-once-component-early`. The counts are page events,
not requests: the catalog evidence counted two `iframe` requests in the first
order as well. Are active children a supported payload?
