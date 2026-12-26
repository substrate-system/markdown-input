# Writing the current `example` value again replaces the text node

- **Property:** `wild-dom-equal-write-mutates-nothing` -- a write that leaves `example` unchanged causes no mutation record and keeps the text node and the selection in it.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, an observer that writes the value back never settles
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom.test.ts`
- **Test id:** `wild-dom-equal-write-mutates-nothing`

## Repro

```sh
CHAOS_REPRO='wild-dom-equal-write-mutates-nothing=AXic42BgYGBkZOBiBNFQCoPPAGEwAAAHQQBJ' node --test test/chaos/wild-dom.test.ts
```

## Hegel blob

`AXic42BgYGBkZOBiBNFQCoPPAGEwAAAHQQBJ`

Trace: `.scratch/faults/traces/wild-dom-equal-write-mutates-nothing.hegel.txt`

## Minimal counterexample

```
const values_1 = ["a", "a"];
const via_1 = "attribute";
```

The same fault, found by test id `wild-dom-observer-write-back-settles`:

```
const value_1 = "a";
```

```sh
CHAOS_REPRO='wild-dom-observer-write-back-settles=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom.test.ts
```

Trace: `.scratch/faults/traces/wild-dom-observer-write-back-settles.hegel.txt`

## Observed

Writing "a" twice: the second write causes one mutation record, a new text node, and an empty selection where the text had been selected. A host MutationObserver that writes the same value back runs until the test stops it at 50 calls. Without a counter it would block the page, since observer callbacks are microtasks.

## Expected

The doc comment on `handleChange_example` in `src/index.ts`: "Update the DOM in place rather than re-rendering, so the component does not throw away nodes on every attribute change".

## Cause

`attributeChangedCallback` runs for equal writes too. `src/index.ts:98` assigns `textContent` without comparing `oldValue` and `newValue`, and that assignment always replaces the child node.

## Fault injection

None: no injected fault is needed.

## Notes

Raised by the reviewer agent. `example-text-matches-attribute` covers whether `innerHTML` is unchanged after such a write; that was not judged here. Unequal writes are drawn too and are not judged.
