# `moveBefore` resets focus, scroll, popovers and dialogs in the element

- **Property:** `wild-dom-move-before-keeps-state` -- `moveBefore` leaves the state of the content as it does in a `<div>`.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, it defeats the one move that hosts choose to keep state
- **Engines:** chromium: reproduced, webkit: not run (this build has no `moveBefore`)
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-move-before-keeps-state`

## Repro

```sh
CHAOS_REPRO='wild-dom-move-before-keeps-state=AXicY2IAAi5GIMEIpQABDgAb' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AXicY2IAAi5GIMEIpQABDgAb`

Trace: `.scratch/faults/traces/wild-dom-move-before-keeps-state.hegel.txt`

## Minimal counterexample

```
const state_1 = "focus";
const moves_1 = 1;
```

## Observed

After one `moveBefore`, focus is lost. Checked one state at a time in Chromium, against a `<div>` twin:

| State | `<div>` | `<md-input>` |
|---|---|---|
| focus on a child | kept | lost |
| scroll position | 100 | 0 |
| open popover | open | closed |
| modal dialog | modal | closed |
| text selection | lost | lost |

## Expected

Ordinary expectation, from the DOM standard: `moveBefore` exists to move a node without resetting it.

## Cause

The class defines no `connectedMoveCallback`, so the browser runs `disconnectedCallback` and then `connectedCallback` (`src/index.ts:46`), which renders again and replaces every child.

## Fault injection

None: no injected fault is needed.

## Notes

A fix has to decide whether a move should render at all. That is the same decision that `reconnect-render-fixed-point` asks for.
