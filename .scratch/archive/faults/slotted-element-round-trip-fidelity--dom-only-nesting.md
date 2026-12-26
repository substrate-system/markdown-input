# Nesting that markup cannot express is split into siblings

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, only DOM APIs can build these trees
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-nesting`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-nesting=AXicY2VgYGBkZOBiZAABCMUIhAAB5AAg' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AXicY2VgYGBkZOBiZAABCMUIhAAB5AAg`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-nesting.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    {
        k: "el",
        ns: "html",
        tag: "p",
        attrs: [],
        kids: [{ k: "el", ns: "html", tag: "p", attrs: [], kids: [] }],
    },
];
```

## Observed

```
AssertionError [ERR_ASSERTION]: children changed or missing in: "<div>\n            <p>example</p>\n            <ul>\n                <li><p></p><p></p><p></p></li>\n            </ul>\n        </div>"
+ actual - expected

+ [
+   '<p><p></p></p>'
+ ]
- []
```

## Expected

The child is unchanged (`src/index.ts:39`).

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
The parser closes a `p` when another block opens, and does the same for nested
anchors, buttons and others.

## Fault injection

None: no injected fault is needed.

## Notes

A framework that builds DOM nodes directly can produce these trees.
