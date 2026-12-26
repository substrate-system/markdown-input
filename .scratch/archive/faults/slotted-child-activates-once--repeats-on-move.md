# Every move of the element repeats the effects of slotted images and components

- **Property:** `slotted-child-activates-once` -- a child of `<md-input>` causes the same external effects as in an element that is not defined
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, handlers and callbacks run again on every move
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-effects.test.ts`
- **Test id:** `slotted-child-activates-once-moves`

## Repro

```sh
CHAOS_REPRO='slotted-child-activates-once-moves=AXicY2dgYGBkZOBiZAAxGGAMhAgAA5oALw==' node --test test/chaos/serialization-effects.test.ts
```

## Hegel blob

`AXicY2dgYGBkZOBiZAAxGGAMhAgAA5oALw==`

Trace: `.scratch/faults/traces/slotted-child-activates-once-moves.hegel.txt`

## Minimal counterexample

```ts
const kinds_1 = ["image"];
const order_1 = "early";
const moves_1 = ["reappend"];
```

## Observed

```
AssertionError [ERR_ASSERTION]: effects added by each move
+ actual - expected

  [
    [
+     1
-     0
    ]
  ]
```

Each number is what one move added for one child. Measured for each kind alone in
Chromium:

| Child | undefined twin | `<md-input>` |
|---|---|---|
| image, loading or broken | 0 | 1 |
| custom element | 1 | 2 |
| `iframe` | 1 | 1 |

## Expected

A move adds what it adds natively. For an image that is nothing.

## Cause

`connectedCallback` runs on every connect and calls `render` through the base
class (`src/index.ts:59`), which rebuilds every child from the stored strings.

## Fault injection

None: no injected fault is needed.

## Notes

Only the effects added by each move are compared, so this is independent of
`slotted-child-activates-once.md`. A fix to the first render alone would leave it.
