# A render inside `<md-input>` unchecks the radio the user picked beside it

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** not in catalog (the entry covers slotted controls only)
- **Kind:** logic
- **Severity:** High, the form submits an option the user did not choose
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-beyond.test.ts`
- **Test id:** `live-form-state-survives-render-outside-radio-reconnect`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-outside-radio-reconnect=AXic42ZgYGBkZOBiZAAxQBAEGGACCBkABXYAOQ==' node --test test/chaos/editor-forms-beyond.test.ts
```

## Hegel blob

`AXic42ZgYGBkZOBiZAAxQBAEGGACCBkABXYAOQ==`

Trace: `.scratch/faults/traces/live-form-state-survives-render-outside-radio-reconnect.hegel.txt`

## Minimal counterexample

```
const radios outside_1 = [{ where: "before", checked: false }];
const radios inside_1 = [{ where: "inside", checked: true }];
const clicked_1 = 0;
const operations_1 = ["move"];
```

## Observed

A radio group has one button beside the element and one, authored
`checked`, inside it. The user picks the one beside it, then the element
moves. The button outside becomes unchecked and the form submits the
inner option.

```
Error: a radio outside the element changed (entries [["g","inside-1"]], div [["g","before-0"]]) after operation 1 (move):
md-input: [["before-0",false]]
div:      [["before-0",true]]
```

## Expected

A component should not change a control outside itself. In the `<div>`
twin the user's choice stays.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML` strings, once,
at the first connect that finds any. `src/index.ts:101-108` (`render`) runs on every
connect and assigns `innerHTML` from those strings, so each connect
replaces every authored node with a new one parsed from the first
capture. Parsing `checked`
again checks the inner radio, and the browser then unchecks the rest of
its group.

## Fault injection

None: no injected fault is needed.

## Notes

- The swarm's reviewer raised this one.
- A late script does the same at the upgrade, with no move:

  ```sh
  CHAOS_REPRO='live-form-state-survives-render-outside-radio-late-script=AXic42BgYGBkZOBiZAAxQBAEGKACAALVACg=' node --test test/chaos/editor-forms-beyond.test.ts
  ```

- Writing `example` does not trigger it
  (`live-form-state-survives-render-outside-radio-example-write` passes).
- Only the outside radios are judged, so the lost choice inside the
  element cannot be what fails here.
