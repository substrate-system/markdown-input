# A child nested deeper than about 509 levels is flattened

- **Property:** `wild-dom-deep-child-keeps-depth` -- a deeply nested child has the same depth after the first render.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, the content is kept and only very deep trees are affected
- **Engines:** chromium: reproduced, webkit: reproduced (limit 510 in Chromium, 509 in WebKit)
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-deep-child-keeps-depth`

## Repro

```sh
CHAOS_REPRO='wild-dom-deep-child-keeps-depth=AAEAAAAACgIAAAD+AQ==' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AAEAAAAACgIAAAD+AQ==`

Trace: `.scratch/faults/traces/wild-dom-deep-child-keeps-depth.hegel.txt`

## Minimal counterexample

```
const depth_1 = 510;
```

## Observed

A child 510 `div` elements deep comes back 509 deep in Chromium. Beyond the limit the depth stays the same however deep the authored tree was, because the extra elements become siblings.

## Expected

Ordinary expectation: a child keeps its structure. Trees built with DOM calls have no such limit in a `<div>`.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. HTML parsers cap the depth of the tree they build, at about 512 levels, and the wrapper uses up a few of those.

## Fault injection

None: no injected fault is needed.

## Notes

The catalog evidence for `rendered-output-rerender-fixed-point` mentions this cap as the reason that repeated growth stops. Here it is reached by authored content in one render.
