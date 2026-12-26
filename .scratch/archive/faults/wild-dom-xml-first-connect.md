# Children captured in an XML document gain an `xmlns` attribute

- **Property:** `wild-dom-xml-first-connect` -- an element first connected in an XML document and then moved into the page has the children a `<div>` would have.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, a stray attribute after an unusual move
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-xml-first-connect`

## Repro

```sh
CHAOS_REPRO='wild-dom-xml-first-connect=AAQAAAABAQAKAQAAAAABAAQAAAAA' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAQAAAAA`

Trace: `.scratch/faults/traces/wild-dom-xml-first-connect.hegel.txt`

## Minimal counterexample

```
const kids_1 = ["span"];
const text_1 = "";
```

## Observed

A `<span>` child ends up in the page as `<span xmlns="http://www.w3.org/1999/xhtml">`.

## Expected

Ordinary expectation: the child is unchanged, as in a `<div>` twin put through the same steps.

## Cause

`outerHTML` serializes as XML in an XML document (`src/index.ts:53-55`) and writes the namespace out. The HTML parser then reads it as an ordinary attribute (`src/index.ts:102`).

## Fault injection

None: no injected fault is needed.

## Notes

The reverse direction of `wild-dom-xml-adoption`.
