# In Chromium, instances nested 44 or more deep do not render

- **Property:** `wild-dom-nested-instances-scale` -- every nested instance renders, with a number of renders that follows the number of instances.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, needs 44 nested instances, but it fails with no error
- **Engines:** chromium: reproduced, webkit: not reproduced
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-nested-instances-scale`

## Repro

```sh
CHAOS_REPRO='wild-dom-nested-instances-scale=AAIAAAAACgEAAAAsAAoBAAAAAA==' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAAsAAoBAAAAAA==`

Trace: `.scratch/faults/traces/wild-dom-nested-instances-scale.hegel.txt`

## Minimal counterexample

```
const n_1 = 44;
const how_1 = "dom";
```

## Observed

With 44 nested `md-input` elements, 43 render and the innermost is never upgraded. With 100, 43 render and 57 do not. No `error` event reaches the window. Building with DOM calls and parsing the markup give the same result.

## Expected

Ordinary expectation: each defined, connected element is upgraded and renders. WebKit renders all 100.

## Cause

Each render sets `innerHTML` inside `connectedCallback` (`src/index.ts:102`), which connects the next instance inside the same call. The recursion is one script call deep per level. The sharp limit of 43 suggests an engine limit on nested script calls. That is an inference from the number and was not confirmed in Chromium source.

## Fault injection

None: no injected fault is needed.

## Notes

Up to 40 levels the property passes, including the bound of three renders per instance (`wild-dom-nested-instances-scale-shallow`). Whether nesting is supported at all is an open catalog question.
