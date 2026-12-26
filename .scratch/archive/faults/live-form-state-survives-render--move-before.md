# `moveBefore` on an `<md-input>` loses focus, which the method exists to keep

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, hosts that adopted `moveBefore` to keep state still lose it
- **Engines:** chromium: reproduced, webkit: not reproduced (no `moveBefore`)
- **Test file:** `test/chaos/editor-forms-state.test.ts`
- **Test id:** `live-form-state-survives-render-move-before`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-move-before=AAQAAAABAQAKAQAAAAABAAAKAQAAAAA=' node --test test/chaos/editor-forms-state.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAAKAQAAAAA=`

Trace: `.scratch/faults/traces/live-form-state-survives-render-move-before.hegel.txt`

## Minimal counterexample

```
const controls_1 = ["text"];
const focus_1 = 0;
```

## Observed

A control inside has focus and the host moves the element with
`moveBefore`. Focus is gone. In the `<div>` twin the same control keeps
focus. No control was edited.

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected

  {
+   focus: -1,
-   focus: 0,
    state: [
      {
        checked: false,
        error: '',
        files: [],
```

## Expected

`moveBefore` is the platform's state-preserving move. The twin shows what
it does for ordinary elements.

## Cause

`src/index.ts` has no `connectedMoveCallback`, so the browser falls back to
`disconnectedCallback` plus `connectedCallback`. `src/index.ts:52-56` captures the children as `outerHTML` strings, once,
at the first connect that finds any. `src/index.ts:101-108` (`render`) runs on every
connect and assigns `innerHTML` from those strings, so each connect
replaces every authored node with a new one parsed from the first
capture.

## Fault injection

None: no injected fault is needed.

## Notes

- WebKit in the local cache has no `moveBefore`, so the property passes
  there without testing anything.
- Related: `wild-dom-move-before-keeps-state`, found independently.
- A fix to the re-render on connect would cover this too. A
  `connectedMoveCallback` alone would cover only this one.
