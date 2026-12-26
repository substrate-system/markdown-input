# A render drops chosen files, `indeterminate`, custom validity and the caret inside `<md-input>`

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** not in catalog (the entry names `value`, `checked` and `selectedIndex`)
- **Kind:** logic
- **Severity:** High, an attachment disappears and an invalid form becomes submittable
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-beyond.test.ts`
- **Test id:** `live-form-state-survives-render-beyond-value-reconnect`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-beyond-value-reconnect=AXicY2NgYGBkZOBiZAAxkJkAAiwAIw==' node --test test/chaos/editor-forms-beyond.test.ts
```

## Hegel blob

`AXicY2NgYGBkZOBiZAAxkJkAAiwAIw==`

Trace: `.scratch/faults/traces/live-form-state-survives-render-beyond-value-reconnect.hegel.txt`

## Minimal counterexample

```
const state set_1 = ["file"];
const operations_1 = ["move"];
```

## Observed

No value is edited. After one move, each of these is lost, and a `<div>`
twin keeps all of them:

| State | In `<md-input>` | In a `<div>` |
|---|---|---|
| chosen file | none | `chosen.txt` |
| `indeterminate` | false | true |
| `setCustomValidity` error | valid | invalid |
| selection in a textarea | 0 to 0 | 2 to 5 |

The table comes from a separate run that set all four. Hegel shrinks to
the first of them:

```
Error: control state differs after operation 1 (move):
md-input: {"file":[],"indeterminate":false,"validity":true,"caret":[0,0]}
div:      {"file":["chosen.txt"],"indeterminate":false,"validity":true,"caret":[0,0]}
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

- The swarm's reviewer raised this one.
- Custom validity matters most for forms: a field that host code marked
  invalid becomes valid, so the form can be submitted.
- A late script loses all four too:

  ```sh
  CHAOS_REPRO='live-form-state-survives-render-beyond-value-late-script=AAMAAAABAQAKAQAAAAABAA==' node --test test/chaos/editor-forms-beyond.test.ts
  ```

- Writing `example` keeps all four
  (`live-form-state-survives-render-beyond-value-example-write` passes).
- Copying `value` and `checked` across a render would not fix this.
