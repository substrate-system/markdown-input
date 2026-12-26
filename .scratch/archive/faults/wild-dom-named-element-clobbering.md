# An element named `createElement` stops `md-input` from being defined

- **Property:** `wild-dom-named-element-clobbering` -- a named element on the page does not stop the element from being defined.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, one `name` attribute disables every instance, and the stylesheet then hides them
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-named-element-clobbering`

## Repro

```sh
CHAOS_REPRO='wild-dom-named-element-clobbering=AXicY2YAAi5GBnSKEQACDwAm' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AXicY2YAAi5GBnSKEQACDwAm`

Trace: `.scratch/faults/traces/wild-dom-named-element-clobbering.hegel.txt`

## Minimal counterexample

```
const tag_1 = "img";
const attr_1 = "name";
const name_1 = "createElement";
```

## Observed

With `<img name="createElement">` before the script, the module throws "document.createElement is not a function" and `md-input` is never defined. `name="querySelector"` does the same with "document.querySelector.bind is not a function".

## Expected

README "Use": "Just import, then use the tag in your HTML". Ordinary expectation: page content, which may be user content on a site that allows `name`, cannot disable a script.

## Cause

HTML lets named `img`, `form`, `embed`, `object` and `iframe` elements shadow members of `document`. `@substrate-system/web-component` calls `document.createElement` in `isRegistered` (`dist/util.js:5`), and at import time it evaluates `document.querySelector.bind` and `document.querySelectorAll.bind` (`dist/util.js:16-17`). `src/index.ts:111` runs into the first.

## Fault injection

None: no injected fault is needed.

## Notes

The cause is in the dependency. The component never uses the two bound helpers. No other name tried has an effect (`wild-dom-named-element-clobbering-others`).
