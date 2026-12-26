# Moving an `<md-input>` resets every form control inside it

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, user input is lost and the form submits stale values
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-state.test.ts`
- **Test id:** `live-form-state-survives-render-reconnect`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-reconnect=AXicZcixCQAACMTABKx0/33lKwubcGQApSU4VvK3LAfcAEU=' node --test test/chaos/editor-forms-state.test.ts
```

## Hegel blob

`AXicZcixCQAACMTABKx0/33lKwubcGQApSU4VvK3LAfcAEU=`

Trace: `.scratch/faults/traces/live-form-state-survives-render-reconnect.hegel.txt`

## Minimal counterexample

```
const controls_1 = ["text"];
const edits_1 = [{ control: 0, text: "", pick: 0 }];
const moves_1 = ["move"];
```

## Observed

A control is edited after the first render, then the element is moved.
The control goes back to its authored value.

```
Error: control state differs after move 1:
in md-input: [{"kind":"text","value":"authored","checked":false,"indeterminate":false,"selectedIndex":-1,"selected":[],"files":[],"error":""}]
in a div:    [{"kind":"text","value":"","checked":false,"indeterminate":false,"selectedIndex":-1,"selected":[],"files":[],"error":""}]
```

## Expected

The same controls in a plain `<div>`, put through the same steps, keep
their state. The component uses the light DOM (ADR-003), so the children
are the page author's own.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML` strings, once,
at the first connect that finds any. `src/index.ts:101-108` (`render`) runs on every
connect and assigns `innerHTML` from those strings, so each connect
replaces every authored node with a new one parsed from the first
capture.

## Fault injection

None: no injected fault is needed.

## Notes

- All kinds in the generator are affected: text, number, range, checkbox,
  radio, select, multiple select, textarea and file.
- A move, a remove and reinsert, and adoption by another document and back
  all do it.
- Same cause as `reconnect-render-fixed-point`.
- Open question for the owner, from the catalog: is slotting an editor or
  a form control in `<md-input>` a supported use?
