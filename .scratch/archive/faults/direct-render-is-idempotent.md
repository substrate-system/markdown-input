# Calling render() before connect nests the template

- **Property:** `direct-render-is-idempotent` -- calling `render()` any number of times, at any point, gives the DOM that connecting alone gives, and keeps authored elements.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, needs a direct call to `render()` before the first connect
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-content.test.ts`
- **Test id:** `direct-render-is-idempotent`

## Repro

```sh
CHAOS_REPRO='direct-render-is-idempotent=AXicY2VgYGAEQgYuRjALTEF5DAAClwAq' node --test test/chaos/rerender-content.test.ts
```

## Hegel blob

`AXicY2VgYGAEQgYuRjALTEF5DAAClwAq`

Trace: `.scratch/faults/traces/direct-render-is-idempotent.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const example_1 = null;
const early_1 = 1;
const late_1 = 0;
const away_1 = 0;
```

## Observed

An empty instance, one `render()` call, then an append. The element holds
the output of the direct call inside a list item. Without the call it holds
one template.

## Expected

The same `outerHTML` as an instance that was only connected. `render` is
public in the emitted types, and nothing says when it may be called.

## Cause

`render` (`src/index.ts:101-108`) writes the template into an element that
has not captured yet. The first connect then captures that template as an
authored child (`src/index.ts:52-55`).

## Fault injection

None: no injected fault is needed.

## Notes

- `direct-render-is-idempotent--authored.md` is the other half: with
  authored children, the same call deletes them.
- `direct-render-is-idempotent--connected` passes (300 cases): any number
  of calls after the first connect, also while removed, changes nothing.
- Question for the owner: is `render()` public API or an internal hook?
