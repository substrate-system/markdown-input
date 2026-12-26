# Markup that is inert on the page runs script once the component renders it

- **Property:** `captured-content-reparse-adds-no-active-nodes` -- rendering activates nothing that was inert as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, page markup alone can run script that was inert
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `captured-content-reparse-adds-no-active-nodes-parsed`

## Repro

```sh
CHAOS_REPRO='captured-content-reparse-adds-no-active-nodes-parsed=AXicdcmxDQAADMIw2gWJ/w+GAyBLBhNJh7GvZgnsAFc=' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AXicdcmxDQAADMIw2gWJ/w+GAyBLBhNJh7GvZgnsAFc=`

Trace: `.scratch/faults/traces/captured-content-reparse-adds-no-active-nodes-parsed.hegel.txt`

## Minimal counterexample

```ts
const markup_1 = "<math><mtext><table><mglyph><style><img src=\"/probe.png\" onerror=\"__chaos.fire('hidden')\">";
```

## Observed

After the first parse the probe is text inside a `style` element and does not run.
After the render its `onerror` ran.

## Expected

Markup that is inert in an element with an undefined name stays inert here.

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
This markup is not stable under that round trip. The first parse moves `mglyph` out
of the `table`. On the second parse it sits directly in `mtext`, so it and the
`style` below it become MathML, where `style` is not raw text.

## Fault injection

None: no injected fault is needed.

## Notes

No DOM API is needed, so a sanitizer that approves the first parse does not help.
Both trees were dumped in Chromium. The first has `mglyph` and `style` in the HTML
namespace. The second has both in the MathML namespace and an `img` in `mtext`.
