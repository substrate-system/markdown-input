# An `li` child leaves an empty list item in front of it

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, plain page markup produces extra list items
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-list-item`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-list-item=AAQAAAABAQAKAQAAAAAEAQAAAGEAAAABAA==' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAAEAQAAAGEAAAABAA==`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-list-item.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    {
        k: "el",
        ns: "html",
        tag: "li",
        attrs: [],
        kids: [{ k: "text", text: "a" }],
    },
];
```

## Observed

```
AssertionError [ERR_ASSERTION]: empty items were rendered next to the authored ones
+ actual - expected

+ [
+   0
+ ]
- []
```

The numbers are the child counts of the empty items found.

## Expected

One authored `li` accounts for one item, as one authored `span` does.

## Cause

`render` wraps each child in `<li>` (`src/index.ts:105`). The parser closes that
item when it meets the authored `<li>`.

## Fault injection

None: no injected fault is needed.

## Notes

Reachable with `<md-input><li>a</li></md-input>`. The authored item is intact, so
the equality check does not see this fault and it has its own oracle.
