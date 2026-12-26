# Moving a rendered element into an XML document throws or breaks SVG

- **Property:** `wild-dom-xml-adoption` -- adopting an element into an XML document throws nothing and leaves its content unchanged.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, XML documents are rare hosts
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-xml-adoption`

## Repro

```sh
CHAOS_REPRO='wild-dom-xml-adoption=AAUAAAABAQAKAQAAAAEBAAQAAAAAAQA=' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AAUAAAABAQAKAQAAAAEBAAQAAAAAAQA=`

Trace: `.scratch/faults/traces/wild-dom-xml-adoption.hegel.txt`

## Minimal counterexample

```
const kids_1 = ["br"];
const text_1 = "";
const back_1 = false;
```

The same fault, found by test id `wild-dom-xml-adoption-wellformed`:

```
const kids_1 = ["svg"];
const text_1 = "";
const back_1 = false;
```

```sh
CHAOS_REPRO='wild-dom-xml-adoption-wellformed=AAUAAAABAQAKAQAAAAEBAAQAAAAAAQA=' node --test test/chaos/wild-dom.test.ts
```

Trace: `.scratch/faults/traces/wild-dom-xml-adoption-wellformed.hegel.txt`

## Observed

With a `<br>` child, connecting in an XML document raises an uncaught `SyntaxError` ("The provided markup is invalid XML"), and the old DOM stays. The same happened with `<input disabled>`, a no-break space in a child, and `example="a & b"`. An `<svg>` child raises nothing, but comes back as an unknown element in the XHTML namespace, so it is no longer an SVG image.

## Expected

Ordinary expectation: a move between documents throws no error and keeps the content, as for a `<div>`.

## Cause

In an XML document `innerHTML` (`src/index.ts:102`) parses XML. The strings in `#slotted` were serialized as HTML, where void elements are not closed, `&nbsp;` is used, and SVG has no `xmlns`.

## Fault injection

None: no injected fault is needed.

## Notes

With only `span` and `b` children and no no-break space the property passes (`wild-dom-xml-adoption-html-only`). See also `wild-dom-xml-first-connect` and `wild-dom-xhtml-page`.
