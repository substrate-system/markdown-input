# A carriage return in a child becomes a newline

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, only affects carriage returns
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-carriage-return`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-carriage-return=AAQAAAABAQQBAAAADQAAAAAKAQAAAAABAA==' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AAQAAAABAQQBAAAADQAAAAAKAQAAAAABAA==`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-carriage-return.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    {
        k: "el",
        ns: "html",
        tag: "span",
        attrs: [],
        kids: [{ k: "text", text: "\r" }],
    },
];
```

## Observed

```
AssertionError [ERR_ASSERTION]: children changed or missing in: "<div>\n            <p>example</p>\n            <ul>\n                <li><span>\n</span></li>\n            </ul>\n        </div>"
+ actual - expected

+ [
+   '<span>\r</span>'
+ ]
- []
```

## Expected

The text is unchanged (`src/index.ts:39`).

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
Serialization writes CR as it is and the parser normalizes it to LF.

## Fault injection

None: no injected fault is needed.

## Notes

Attribute values are generated as well. The catalog does not list this trigger.
