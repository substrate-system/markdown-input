# Content a host added or edited after the first render is lost on a move

- **Property:** `post-capture-changes-survive-rerender` -- moving or reconnecting the element leaves its content as it was just before the move.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, silent loss of data on an ordinary move
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender.test.ts`
- **Test id:** `post-capture-changes-survive-rerender`

## Repro

```sh
CHAOS_REPRO='post-capture-changes-survive-rerender=AXicVYk5DgAgDMNsqRMb//8sAtRWTYYc3oCy5OqHzznsSswnCh0Q0QBp' node --test test/chaos/rerender.test.ts
```

## Hegel blob

`AXicVYk5DgAgDMNsqRMb//8sAtRWTYYc3oCy5OqHzznsSswnCh0Q0QBp`

Trace: `.scratch/faults/traces/post-capture-changes-survive-rerender.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ kind: "element", tag: "span", note: null, kids: [] }];
Step 1: addItem {
  const text_1 = "";
}
Step 2: move {
  const move_1 = "reappend";
}
Rule move failed:
```

## Observed

One authored `<span>`. The host appends an `<li>` to the component's list,
then appends the element to its own parent again. The added `<li>` is gone
and only the original `<span>` is listed. The machine also edits text, sets
attributes on authored nodes and removes items. Hegel shrank to the
addition.

## Expected

`innerHTML` is the same before and after the move. No move of a built-in
element changes its content. The host never touches the template's own
paragraph in this property.

## Cause

`#slotted` is filled on the first connect and never again
(`src/index.ts:52`). Every connect renders from it
(`src/index.ts:101-108`) and replaces what is in the DOM. The
`MutationObserver` at `src/index.ts:61-69` sees direct children only and
just logs. A fix has to decide which is authoritative, the snapshot or the
DOM.

## Fault injection

None: no injected fault is needed.

## Notes

- `post-capture-changes-survive-rerender--removed.md` is the same mechanism
  with a worse outcome.
- `post-capture-changes-survive-rerender--attributes` passes: writes to the
  host's own attributes, plain `example` values included, survive a move.
- Typed values and other form state belong to `editor-forms`.
- Question for the owner: is the snapshot meant to be authoritative?
