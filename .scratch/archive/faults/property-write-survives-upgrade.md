# A property set on a cloned or parsed element never reaches the attribute

- **Property:** `property-write-survives-upgrade` -- a value written to `el.example` at any time ends up as the `example` attribute after upgrade, and the two stay equal
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, it silently breaks the documented property contract
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `property-write-survives-upgrade`

## Repro

```sh
CHAOS_REPRO='property-write-survives-upgrade=AXicY2cAAi5GIMHMyAhhQPkMjGAIAAQKADE=' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicY2cAAi5GIMHMyAhhQPkMjGAIAAQKADE=`

Trace: `.scratch/faults/traces/property-write-survives-upgrade.hegel.txt`

## Minimal counterexample

```ts
const route_1 = "template-clone";
const early_1 = [{ via: "property", value: { t: "string", v: "" } }];
const late_1 = [];
```

## Observed

```
AssertionError [ERR_ASSERTION]: after 1 early and 0 late writes
+ actual - expected

  {
+   attr: null,
-   attr: '',
    prop: ''
  }
```

## Expected

The attribute holds the written value and later writes keep both equal. ADR-004:
"The component works from plain HTML and from a framework that assigns
properties, without a separate adapter."

## Cause

`define` in `node_modules/@substrate-system/web-component/dist/index.js` puts the
accessor on the prototype. An element made in an inert document is not upgraded
yet, so the assignment creates an own property that hides the accessor for good.
Neither the base class nor `src/index.ts` moves such a property over at upgrade.

## Fault injection

None: no injected fault is needed.

## Notes

No timing is involved: the component is defined before the element is made.
`template.content.cloneNode(true)`, `DOMParser` and `createHTMLDocument` all
reach it; `createElement`, `importNode` and `innerHTML` do not
(`property-write-survives-upgrade-upgraded` passes). Attribute writes on the same
routes are kept (`property-write-survives-upgrade-attributes` passes). The
slow-script route is `property-write-survives-upgrade--held-script.md`.
