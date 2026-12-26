# Cloning or reparsing a rendered instance nests the template once more

- **Property:** `rendered-output-rerender-fixed-point` -- a fresh instance built from a rendered element, by cloning or by parsing its HTML, renders to the same output.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, `cloneNode` or `innerHTML +=` on any ancestor corrupts the element
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender.test.ts`
- **Test id:** `rendered-output-rerender-fixed-point`

## Repro

```sh
CHAOS_REPRO='rendered-output-rerender-fixed-point=AAUAAAABAAEAAQEACgEAAAAAAQA=' node --test test/chaos/rerender.test.ts
```

## Hegel blob

`AAUAAAABAAEAAQEACgEAAAAAAQA=`

Trace: `.scratch/faults/traces/rendered-output-rerender-fixed-point.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const example_1 = null;
const rebuilds_1 = ["clone"];
```

## Observed

An empty instance, rendered, then replaced by `cloneNode(true)` of itself:
the clone holds the first render inside a list item of its own. All six
ways of rebuilding behave the same: clone, `importNode`, reparse of
`outerHTML`, `innerHTML +=` on an ancestor, a `<template>`, and an upgrade
of prerendered markup. Each generation adds a level.

## Expected

The rebuilt instance has the `outerHTML` of the one it was built from.
`example/index.ts:10-13` names this exact effect as something to avoid.

## Cause

A new instance has an empty `#slotted`, so `src/index.ts:52-55` captures
whatever elements it has. Rendered output goes into the same light DOM
(`src/index.ts:102`, ADR-003) and nothing marks it as output. A flag on the
instance would fix `reconnect-render-fixed-point.md` and not this.

## Fault injection

None: no injected fault is needed.

## Notes

- There is no input that steps around this: every instance fails.
- `rendered-output-rerender-fixed-point--authored` passes (300 cases): each
  authored element is still there exactly once after up to six rebuilds.
- `rendered-output-rerender-fixed-point--growth.md` measures the cost.
- Not tried here: prerendered markup parsed when the definition already
  exists. The catalog evidence says it duplicates instead of nesting. It
  depends on load order, so `load-timing` tests it as
  `definition-timing-confluence-prerendered`, which fails.
