# Table parts and similar children lose their element

- **Property:** `slotted-element-round-trip-fidelity` -- after the first render each authored element child is present once, in order, and equal to the element as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, page markup cannot produce most of these children
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `slotted-element-round-trip-fidelity-context`

## Repro

```sh
CHAOS_REPRO='slotted-element-round-trip-fidelity-context=AAQAAAABAQAKAQAAAAABAAEA' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAEA`

Trace: `.scratch/faults/traces/slotted-element-round-trip-fidelity-context.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [{ k: "el", ns: "html", tag: "tr", attrs: [], kids: [] }];
```

## Observed

```
AssertionError [ERR_ASSERTION]: children changed or missing in: "<div>\n            <p>example</p>\n            <ul>\n                <li></li>\n            </ul>\n        </div>"
+ actual - expected

+ [
+   '<tr></tr>'
+ ]
- []
```

## Expected

The child is still there and equal (`src/index.ts:39`: "The light DOM children as
they were authored").

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
The parser drops `tr`, `td`, `caption` and the like when they are not in a table.

## Fault injection

None: no injected fault is needed.

## Notes

The full-domain test `slotted-element-round-trip-fidelity` shrinks to this case
too. A `td` after a `span` in a `template` child is lost the same way.
