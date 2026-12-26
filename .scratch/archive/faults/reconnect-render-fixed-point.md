# Moving an instance that captured nothing nests its own output

- **Property:** `reconnect-render-fixed-point` -- connecting the same instance again, with no host change in between, leaves its `outerHTML` as it was after the first connect.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, moving an empty input, the demo default, shows a second placeholder
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender.test.ts`
- **Test id:** `reconnect-render-fixed-point`

## Repro

```sh
CHAOS_REPRO='reconnect-render-fixed-point=AXicY2NgYGAEQgYuIAYyGWEMBgACCAAi' node --test test/chaos/rerender.test.ts
```

## Hegel blob

`AXicY2NgYGAEQgYuIAYyGWEMBgACCAAi`

Trace: `.scratch/faults/traces/reconnect-render-fixed-point.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const example_1 = null;
const route_1 = "detached";
const moves_1 = ["reappend"];
```

## Observed

An empty `<md-input>` appended a second time to the same parent holds its
whole first render, `<div><p>example</p><ul></ul></div>`, inside a new list
item. The page shows two placeholders. Later moves add nothing more.

## Expected

`outerHTML` is the same after each connect. Moving a node does not change
its content for any built-in element, and `example/index.ts:10-13` calls
re-capturing rendered output a hazard.

## Cause

The guard at `src/index.ts:52`, `!this.#slotted.length`, reads "captured
nothing" as "not captured yet". On the second connect it captures
`this.children`, which is now the template `<div>`, and
`src/index.ts:105` renders it as an authored child.

## Fault injection

None: no injected fault is needed.

## Notes

- An element that holds only text, or only comments, captures nothing too
  and fails the same way.
- `reconnect-render-fixed-point--captured` passes (300 cases): with at
  least one element child, nested instances included, all 14 kinds of move
  keep the DOM. The moves include `moveBefore` where the engine has it,
  other documents, an iframe, a shadow root and an inert template.
- A move into another document connects the element twice, once in each.
- Question for the owner: should a reconnect render again at all?
