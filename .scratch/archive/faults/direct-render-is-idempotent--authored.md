# Calling render() before connect deletes the authored children

- **Property:** `direct-render-is-idempotent` -- calling `render()` any number of times, at any point, gives the DOM that connecting alone gives, and keeps authored elements.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, content is lost for good but needs a direct call to `render()`
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-content.test.ts`
- **Test id:** `direct-render-is-idempotent--authored`

## Repro

```sh
CHAOS_REPRO='direct-render-is-idempotent--authored=AXicXYmxDQAACINg7f8HG1Mn24EQAiiRXeG9+uIAB+IASQ==' node --test test/chaos/rerender-content.test.ts
```

## Hegel blob

`AXicXYmxDQAACINg7f8HG1Mn24EQAiiRXeG9+uIAB+IASQ==`

Trace: `.scratch/faults/traces/direct-render-is-idempotent--authored.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ kind: "element", tag: "span", note: null, kids: [] }];
const example_1 = null;
const early_1 = 1;
const late_1 = 0;
const away_1 = 0;
```

## Observed

An instance with one authored `<span>`, one `render()` call, then an append.
The `<span>` is not in the element any more, neither after the call nor
after the connect. No error is thrown.

## Expected

The `<span>` is still there exactly once. Evidence: the catalog entry and
the doc comment at `src/index.ts:38-41`.

## Cause

Capture happens only in `connectedCallback` (`src/index.ts:52-56`). A
`render` before that reads an empty `#slotted` and assigns `innerHTML`
(`src/index.ts:102`) over the authored children.

## Fault injection

None: no injected fault is needed.

## Notes

- See `direct-render-is-idempotent.md` for the nesting that follows.
- Same open question: is `render()` public API?
