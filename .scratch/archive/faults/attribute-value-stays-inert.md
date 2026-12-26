# A string in the `example` attribute runs as script when the element renders

- **Property:** `attribute-value-stays-inert` -- no sequence of connect, move, clone, reparse and attribute writes turns the `example` value into elements in the component
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, a public attribute value can run script
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `attribute-value-stays-inert`

## Repro

```sh
CHAOS_REPRO='attribute-value-stays-inert=AXicY2cAAi5GEMkIBBAmlBJkBLIABBsAQQ==' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicY2cAAi5GEMkIBBAmlBJkBLIABBsAQQ==`

Trace: `.scratch/faults/traces/attribute-value-stays-inert.hegel.txt`

## Minimal counterexample

```ts
const case_1 = {
    start: "created",
    first: "<img src=\"/probe.png\" onerror=\"__chaos.fire('value')\">",
    ops: [],
};
```

## Observed

The probe image was created from the attribute value and its `onerror` ran. The
same case on an element with an undefined name ran nothing.

A write to an element that has already rendered is inert. The same value then
runs at the next move, clone or reparse, because each of those renders again.

## Expected

The value stays text. The change handler writes it with `textContent`
(`src/index.ts:98`), so the component itself treats it as text, and an attribute
is inert in every other element.

## Cause

`render` puts the value into an HTML string with no escaping
(`src/index.ts:103`). The change handler at
`src/index.ts:98` treats the same value as text. A fix has to decide whether
`example` is text or HTML; no document says.

## Fault injection

None: no injected fault is needed.

## Notes

The structural half has its own test, `attribute-value-stays-inert-elements`
(same cause). It needs no script to fail: `<b>` is enough.
`attribute-value-stays-inert-updates-only`, which never renders after the write,
passes. Related: `example-text-matches-attribute.md`,
`authored-content-conserved--example-markup.md`, and the Bombadil route that
reaches this by typing.
