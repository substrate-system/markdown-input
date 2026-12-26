# A keyboard user cannot edit anything in an `<md-input>`

- **Property:** `editing-surface-is-reachable` -- in at least one explored state, a keyboard user can focus inside a rendered `md-input`, type and change its content
- **Catalog status:** not reached
- **Kind:** logic
- **Severity:** Medium, the headline feature is absent, though the catalog expects that until the editor lands
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-surface.test.ts`
- **Test id:** `editing-surface-is-reachable-reached`

## Repro

The check needs the exploring property to run first, so the pattern
matches the whole file.

```sh
node --test --test-name-pattern='editing-surface-is-reachable' test/chaos/editor-forms-surface.test.ts
```

## Hegel blob

None: the check is deterministic. It fails when no explored route
succeeded, so there is no single failing case to encode.

Trace: `.scratch/faults/traces/editing-surface-is-reachable-reached.txt` (the output of the command above)

## Minimal counterexample

Every route fails. The routes vary the `example` attribute, 0 to 2 moves,
Tab from before or Shift+Tab from after the element, 1 to 4 presses, an
activation key (none, Enter, Space, F2) and the typed token.

## Observed

Focus never enters a rendered `<md-input>` with no authored children, and
no typed token appears in its text or in any control value.

```
no keyboard route changed an md-input in 100 attempts
```

## Expected

The README calls this "A web component for editing markdown text". The
control property drives the same routes against `<textarea>` and
`<markdown-area>`, and there every token arrives.

## Cause

`src/index.ts:101-108` renders a `div` with a paragraph and a list. None of
it is focusable or editable, and `src/` does not import
`@substrate-system/markdown-area`.

## Fault injection

None: no injected fault is needed.

## Notes

- `bombadil-editing-surface-is-reachable` reports the same claim, explored
  through the UI.
- A known gap, not a regression. The test starts to pass when an editor is
  reachable by Tab.
- An authored `<textarea>` child would satisfy the claim by accident, so
  the element under test has no children.
- Open question for the owner: should a check that is expected to fail
  stay in the suite until the editor exists?
