# Rendered inside a paragraph, the element does not survive an HTML round trip

- **Property:** `rendered-markup-html-round-trip` -- wherever `<md-input>` can be authored, serializing the rendered page and parsing it without the component gives the same tree.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, saved or prerendered HTML is split apart, but only under an open `<p>`
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-round-trip.test.ts`
- **Test id:** `rendered-markup-html-round-trip`

## Repro

```sh
CHAOS_REPRO='rendered-markup-html-round-trip=AAUAAAABAQAKAQAAAAABAAEAAQA=' node --test test/chaos/rerender-round-trip.test.ts
```

## Hegel blob

`AAUAAAABAQAKAQAAAAABAAEAAQA=`

Trace: `.scratch/faults/traces/rendered-markup-html-round-trip.hegel.txt`

## Minimal counterexample

```
const wrappers_1 = ["p"];
const children_1 = [];
const example_1 = null;
```

## Observed

`<p><md-input></md-input></p>` is rendered, then its HTML is parsed in an
inert document. The result is an empty `<md-input>` in the paragraph, the
template `<div>` as a sibling after the paragraph, and a stray empty `<p>`.

## Expected

The parsed tree equals the rendered one. Output in light DOM (ADR-003) is
part of the page's HTML, so anything that stores the page as HTML needs it
to parse back.

## Cause

The template at `src/index.ts:102` starts with a `<div>`. In HTML text a
`<div>` start tag closes an open `<p>`, although `innerHTML` on the element
itself can build that tree.

## Fault injection

None: no injected fault is needed.

## Notes

- The property draws chains of up to four wrappers from 46 elements, and
  drops a chain that does not round-trip with a plain `<span>` in place of
  the element.
- `rendered-markup-html-round-trip--no-paragraph` passes (500 cases): every
  other wrapper drawn is fine, and so is a `<p>` with a `<button>` or
  `<object>` between it and the element.
- Question for the owner: is `<md-input>` inside a `<p>` supported?
