# A `plaintext` child swallows everything after it

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, `plaintext` is obsolete
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-plaintext`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-plaintext=AXicY2VgYGBkZOBiZAABCMUIhAAB5AAg' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AXicY2VgYGBkZOBiZAABCMUIhAAB5AAg`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-plaintext.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    { k: "el", ns: "html", tag: "plaintext", attrs: [], kids: [] },
];
```

## Observed

```
AssertionError [ERR_ASSERTION]: children changed or missing in: "<div>\n            <p>example</p>\n            <ul>\n                <li><plaintext></plaintext></li>\n            </ul>\n        </div></plaintext></li></ul></div>"
+ actual - expected

+ [
+   '<plaintext></plaintext>'
+ ]
- []
```

## Expected

The child is unchanged and its siblings are still there.

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
`plaintext` has no end tag, so the rest of the template string becomes its text.

## Fault injection

None: no injected fault is needed.

## Notes

Siblings after it are lost as elements (a `b` after a `plaintext` was checked),
which makes this worse than the other
fidelity faults when it does occur.
