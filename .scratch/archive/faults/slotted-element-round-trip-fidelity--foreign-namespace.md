# An SVG or MathML child without its root turns into an HTML element

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, it needs an SVG or MathML child with no root element
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-namespace`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-namespace=AAQAAAABAQAKAQAAAAAACgEAAAAAAQA=' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAAACgEAAAAAAQA=`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-namespace.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    { k: "el", ns: "svg", tag: "circle", attrs: [], kids: [] },
];
```

## Observed

The markup reads the same before and after:

```
AssertionError [ERR_ASSERTION]: children changed or missing in: "<div>\n            <p>example</p>\n            <ul>\n                <li><circle></circle></li>\n            </ul>\n        </div>"
+ actual - expected

+ [
+   '<circle></circle>'
+ ]
- []
```

The element is no longer in the SVG namespace.

## Expected

The child is equal, namespace included (`isEqualNode` compares it).

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
Outside an `<svg>` or `<math>` element the parser creates HTML elements.

## Fault injection

None: no injected fault is needed.

## Notes

Not checked in the catalog evidence, which predicted it from reading. SVG and
MathML below their own root pass (`...-safe`).
