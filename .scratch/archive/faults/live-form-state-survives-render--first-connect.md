# Control values set before the first connect are lost when `<md-input>` renders

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, no delay or move is needed and ordinary DOM code triggers it
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-state.test.ts`
- **Test id:** `live-form-state-survives-render-first-connect`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-first-connect=AXic42BgYGBkZOBiZAAxEEwWEAEXBgAEnwA0' node --test test/chaos/editor-forms-state.test.ts
```

## Hegel blob

`AXic42BgYGBkZOBiZAAxEEwWEAEXBgAEnwA0`

Trace: `.scratch/faults/traces/live-form-state-survives-render-first-connect.hegel.txt`

## Minimal counterexample

```
const controls_1 = ["text"];
const edits_1 = [{ control: 0, text: "", pick: 0 }];
```

## Observed

A script creates the element, sets the live `value` of a child and then
inserts the element. After the first render the child has its authored
value again.

```
Error: control state differs after the first render:
in md-input: [{"kind":"text","value":"authored","checked":false,"indeterminate":false,"selectedIndex":-1,"selected":[],"files":[],"error":""}]
in a div:    [{"kind":"text","value":"","checked":false,"indeterminate":false,"selectedIndex":-1,"selected":[],"files":[],"error":""}]
```

## Expected

The same controls in a plain `<div>`, put through the same steps, keep
their state. The component uses the light DOM (ADR-003), so the children
are the page author's own.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML`, which holds
attributes and text but no live state. `src/index.ts:101-108` (`render`)
then replaces the live nodes with new ones parsed from those strings.

## Fault injection

None: no injected fault is needed.

## Notes

- Nothing is late here and nothing moves, so a fix for the reconnect alone
  would not cover it.
- Same cause as `live-form-state-survives-render--late-script`.
- No framework was run. This is the order in which plain DOM code often
  builds a subtree.
- Open question for the owner, from the catalog: is slotting an editor or
  a form control in `<md-input>` a supported use?
