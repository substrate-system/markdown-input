# A child with a shadow root loses it, and all content inside it

- **Property:** `wild-dom-child-shadow-root-survives` -- a child keeps its shadow root through the first render.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** High, visible content is lost from served markup alone
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-child-shadow-root-survives`

## Repro

```sh
CHAOS_REPRO='wild-dom-child-shadow-root-survives=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAB`

Trace: `.scratch/faults/traces/wild-dom-child-shadow-root-survives.hegel.txt`

## Minimal counterexample

```
const state_1 = "open-shadow";
```

The same fault, found by test id `wild-dom-declarative-shadow-child`:

```
const mode_1 = "open";
const serializable_1 = false;
```

```sh
CHAOS_REPRO='wild-dom-declarative-shadow-child=AAIAAAAACgEAAAAAAQA=' node --test test/chaos/wild-dom-fresh.test.ts
```

Trace: `.scratch/faults/traces/wild-dom-declarative-shadow-child.hegel.txt`

## Observed

The child's shadow root is gone and its light children show instead: the height is 900 where the shadow content gave 55. With declarative shadow DOM in the served HTML the height goes from 55 to 0, because nothing is left. `shadowrootserializable` makes no difference.

## Expected

Ordinary expectation: an authored child is still there after the component loads. The same child in a `<div>` keeps its shadow root.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. `outerHTML` never includes shadow roots, and `innerHTML` would not attach a declarative one.

## Fault injection

None: no injected fault is needed.

## Notes

A child whose custom element class attaches the root itself gets a new one when it is upgraded again. The loss is permanent for declarative roots without a definition and for roots that a host attached.
