# Markup in the example value can swallow every authored child

- **Property:** `authored-content-conserved` -- after the first render every authored element is present exactly once, whatever the `example` value is.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, one attribute value removes all authored content
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-content.test.ts`
- **Test id:** `authored-content-conserved--example-markup`

## Repro

```sh
CHAOS_REPRO='authored-content-conserved--example-markup=AXicRcixDQAACALBp9X99xWjxlBc+AQkQu1gr/DF21MJCABM' node --test test/chaos/rerender-content.test.ts
```

## Hegel blob

`AXicRcixDQAACALBp9X99xWjxlBc+AQkQu1gr/DF21MJCABM`

Trace: `.scratch/faults/traces/authored-content-conserved--example-markup.hegel.txt`

## Minimal counterexample

```
const example_1 = ["<!--"];
const children_1 = [{ kind: "element", tag: "span", note: null, kids: [] }];
const route_1 = "detached";
```

## Observed

With `example="<!--"` and one authored `<span>`, nothing authored is left in
the element. The `<!--` opens a comment that runs to the end of the
template, so the list and everything in it becomes comment text.

## Expected

The authored `<span>` is in the element after the render. An attribute
value is data (ADR-004: "attributes are the source of truth") and a change
handler that writes it with `textContent` (`src/index.ts:98`) treats it as
text.

## Cause

`src/index.ts:103` puts `this.example` into the template string without
escaping. The captured children follow it at `src/index.ts:105`, so any
construct the value leaves open takes them in. The property also draws
other openers (`<textarea>`, `<style>`, `<template>`, an unclosed attribute
quote); Hegel shrank to `<!--`. Whether `example` accepts HTML at all is
the decision behind a fix.

## Fault injection

None: no injected fault is needed.

## Notes

- The security side of the same line, a value that runs script, belongs to
  the `attribute-value-stays-inert` property, owned by `serialization`.
- Writing the same value after connect is harmless until the next render.
