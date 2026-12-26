# Moving an `<md-input>` throws away the text typed into its editor

- **Property:** `wrapped-editor-matches-bare-twin` -- after any sequence of host operations and typing, a `markdown-area` inside `<md-input>` has the same `value`, `defaultValue`, submitted entries and reset result as a twin inside a plain `<div>`
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, typed text is lost silently and the form submits the old text
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-twin.test.ts`
- **Test id:** `wrapped-editor-matches-bare-twin-typed-then-moved`

## Repro

```sh
CHAOS_REPRO='wrapped-editor-matches-bare-twin-typed-then-moved=AXicY2MAAi5GEMkCJkBMQyBmZIQKMzIAAAZkAFo=' node --test test/chaos/editor-forms-twin.test.ts
```

## Hegel blob

`AXicY2MAAi5GEMkCJkBMQyBmZIQKMzIAAAZkAFo=`

Trace: `.scratch/faults/traces/wrapped-editor-matches-bare-twin-typed-then-moved.hegel.txt`

## Minimal counterexample

```
const text_1 = "";
const typed_1 = "1";
const moves_1 = [{ op: "move" }];
```

## Observed

After typing, the host moves the wrapper once. The editor goes back to
the authored text, and the form submits that. The twin keeps the text.

```
Error: value differs after step 2 (move):
wrapped: ""
twin:    "1"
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
capture. The new `markdown-area` starts from the authored
text.

## Fault injection

None: no injected fault is needed.

## Notes

- Same cause as `reconnect-render-fixed-point` and
  `live-form-state-survives-render--reconnect`. This report shows it at the level
  of the text a user submits.
- The full-domain property `wrapped-editor-matches-bare-twin-any-steps` fails for
  the same reason with an even smaller case: the host sets `disabled` on
  the editor, moves the wrapper, and the editor is enabled again and
  submits. Trace:
  `.scratch/faults/traces/wrapped-editor-matches-bare-twin-any-steps.hegel.txt`.
- Moves, a remove and reinsert, and a move into a fieldset all do it.
- With no reconnect and no NUL in the authored text the property passes
  (`wrapped-editor-matches-bare-twin-in-place-no-nul`). NUL is
  `wild-dom-child-characters-survive`.
- Open question for the owner, from the catalog: is slotting an editor or
  a form control in `<md-input>` a supported use?
