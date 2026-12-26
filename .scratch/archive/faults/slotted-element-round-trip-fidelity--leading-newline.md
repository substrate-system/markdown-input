# A `pre` or `textarea` child loses its first newline

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, authored text is altered
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-newline`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-newline=AAQAAAABAQAKAQAAAAAEAgAAAAoAAABhAAAAAQA=' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAAEAgAAAAoAAABhAAAAAQA=`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-newline.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    {
        k: "el",
        ns: "html",
        tag: "pre",
        attrs: [],
        kids: [{ k: "text", text: "\na" }],
    },
];
```

## Observed

```
AssertionError [ERR_ASSERTION]: children changed or missing in: "<div>\n            <p>example</p>\n            <ul>\n                <li><pre>a</pre></li>\n            </ul>\n        </div>"
+ actual - expected

+ [
+   '<pre>\na</pre>'
+ ]
- []
```

## Expected

The text is unchanged (`src/index.ts:39`).

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
The parser drops one newline after `<pre>`, `<textarea>` and `<listing>`, and
serialization does not add one back.

## Fault injection

None: no injected fault is needed.

## Notes

Page markup reaches this when the author leaves a blank first line. The catalog
evidence records one more newline lost per reparse. The effect on a slotted
`markdown-area` is `slotted-component-load-order--markdown-area-newline`.
