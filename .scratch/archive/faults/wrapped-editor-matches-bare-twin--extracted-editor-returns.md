# An editor that the host took out of `<md-input>` comes back on the next move and submits twice

- **Property:** `wrapped-editor-matches-bare-twin` -- after any sequence of host operations and typing, a `markdown-area` inside `<md-input>` has the same `value`, `defaultValue`, submitted entries and reset result as a twin inside a plain `<div>`
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, a form silently submits a duplicate or an unwanted field
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-twin.test.ts`
- **Test id:** `wrapped-editor-matches-bare-twin-extracted`

## Repro

```sh
CHAOS_REPRO='wrapped-editor-matches-bare-twin-extracted=AXicY2MAAi5GEMnCgGAzMsIYDAADsAAv' node --test test/chaos/editor-forms-twin.test.ts
```

## Hegel blob

`AXicY2MAAi5GEMnCgGAzMsIYDAADsAAv`

Trace: `.scratch/faults/traces/wrapped-editor-matches-bare-twin-extracted.hegel.txt`

## Minimal counterexample

```
const text_1 = "";
const extract_1 = { op: "pullEditorOut" };
const moves_1 = [{ op: "move" }];
```

## Observed

The host moves the editor out of the wrapper, into the same form, then
moves the wrapper. The form now holds two editors with one name and
submits two entries. The twin submits one. Nothing was typed.

```
Error: the form submits different entries after move:
wrapped: [["body",""],["body",""]]
twin:    [["body",""]]
```

## Expected

The twin is the same `markdown-area` in a `<div>`, put through the same
steps, and a `div` against `div` control passes. The README says the
component "builds on" `markdown-area`.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML` strings, once,
at the first connect that finds any. `src/index.ts:101-108` (`render`) runs on every
connect and assigns `innerHTML` from those strings, so each connect
replaces every authored node with a new one parsed from the first
capture. The capture is never
updated when the host removes a child.

## Fault injection

None: no injected fault is needed.

## Notes

- With `removeEditor` in place of `pullEditorOut` the removed editor also
  returns, and the form submits a field that the host deleted.
- Related: `post-capture-changes-survive-rerender`, which owns the general
  case. This one is the effect on a form.
- Open question for the owner: is the first capture authoritative by
  design, so that later host edits to the children do not count?
