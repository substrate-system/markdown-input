# On an XHTML page, `example="a & b"` stops the element from rendering

- **Property:** `wild-dom-xhtml-page` -- an XHTML page renders what an HTML page renders from the same markup.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, XHTML pages are rare, but the failure is total
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-xhtml-page`

## Repro

```sh
CHAOS_REPRO='wild-dom-xhtml-page=AAMAAAAACgEAAAABAAoBAAAAAgEA' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAMAAAAACgEAAAABAAoBAAAAAgEA`

Trace: `.scratch/faults/traces/wild-dom-xhtml-page.hegel.txt`

## Minimal counterexample

```
const example_1 = "a & b";
const kids_1 = [];
```

## Observed

On a page served as `application/xhtml+xml`, an element whose `example` is "a & b" raises one uncaught error and never renders. The same markup served as `text/html` renders.

## Expected

Ordinary expectation: the same valid markup gives the same component on both kinds of page.

## Cause

`src/index.ts:103` puts the attribute value into markup without escaping it. The HTML parser forgives a bare `&`. The XML parser used by `innerHTML` in an XHTML document throws.

## Fault injection

None: no injected fault is needed.

## Notes

The component was loaded as a classic script, because Chromium does not run module scripts in XML documents (it logs crbug.com/717643). Without `example` the property passes (`wild-dom-xhtml-page-children`). The missing escape is also the cause of `attribute-value-stays-inert`.
