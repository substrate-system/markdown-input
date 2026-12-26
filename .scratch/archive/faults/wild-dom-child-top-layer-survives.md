# An open modal dialog or popover inside the element closes at upgrade

- **Property:** `wild-dom-child-top-layer-survives` -- a dialog or popover opened before the upgrade is still open after it.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, needs a dialog opened before the script arrives
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-child-top-layer-survives`

## Repro

```sh
CHAOS_REPRO='wild-dom-child-top-layer-survives=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAB`

Trace: `.scratch/faults/traces/wild-dom-child-top-layer-survives.hegel.txt`

## Minimal counterexample

```
const state_1 = "modal";
```

## Observed

A `<dialog>` child opened with `showModal()` no longer matches `:modal` after the component loads. An open popover no longer matches `:popover-open`.

## Expected

Ordinary expectation: loading a script does not close a dialog the user is looking at. The `<div>` twin stays open.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. Being in the top layer is state of the node, not of its markup. The new `<dialog>` keeps the `open` attribute, so by the same reasoning it should show as a non-modal dialog. That detail was not measured.

## Fault injection

None: no injected fault is needed.

## Notes

No `close` event was looked for, so a host waiting for one is an open question.
