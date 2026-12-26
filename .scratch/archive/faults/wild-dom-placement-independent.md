# A `<form>` child disappears when `<md-input>` is inside a form

- **Property:** `wild-dom-placement-independent` -- the rendered DOM is the same wherever the host puts the element.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, nested forms can only be built with DOM calls, but the element is lost silently
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-placement-independent`

## Repro

```sh
CHAOS_REPRO='wild-dom-placement-independent=AAQAAAAACgEAAAABAQEACgEAAAAEAQA=' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AAQAAAAACgEAAAABAQEACgEAAAAEAQA=`

Trace: `.scratch/faults/traces/wild-dom-placement-independent.hegel.txt`

## Minimal counterexample

```
const place_1 = "form";
const kids_1 = ["form"];
```

## Observed

The child `<form data-n="0">t0</form>` renders intact in `body`. Inside a `<form>` ancestor only its text is left. In a separate probe in Chromium, an element that had rendered outside a form also lost its child form when it was moved into one.

## Expected

Ordinary expectation: an element renders the same wherever a host puts it. A `<div>` keeps the nested form that DOM calls gave it.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. The parser ignores a `<form>` start tag when the context element has a form ancestor.

## Fault injection

None: no injected fault is needed.

## Notes

HTML does not allow nested forms, so the owner may accept this. Without form children all 17 places agree in both engines (`wild-dom-placement-independent-no-form`): shadow roots, slots, `foreignObject`, MathML, `table`, `select`, `button`, `dialog`, popover, `contenteditable` and others.
