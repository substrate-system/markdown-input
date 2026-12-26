# Content a host removed comes back when the element moves

- **Property:** `post-capture-changes-survive-rerender` -- moving or reconnecting the element leaves its content as it was just before the move.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, deleted content is shown again
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender.test.ts`
- **Test id:** `post-capture-changes-survive-rerender--removed`

## Repro

```sh
CHAOS_REPRO='post-capture-changes-survive-rerender--removed=AXicZYm5DQBACMPs9rrbf1kECFGQFHn8AeVJqsPyDLfeb2EAEfoAbQ==' node --test test/chaos/rerender.test.ts
```

## Hegel blob

`AXicZYm5DQBACMPs9rrbf1kECFGQFHn8AeVJqsPyDLfeb2EAEfoAbQ==`

Trace: `.scratch/faults/traces/post-capture-changes-survive-rerender--removed.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ kind: "element", tag: "span", note: null, kids: [] }];
Step 1: removeItem {
  const item_1 = 0;
}
Step 2: move {
  const move_1 = "reappend";
}
Rule move failed:
```

## Observed

One authored `<span>`. The host removes its list item, then appends the
element to its own parent again. The `<span>` is back in the list.

## Expected

What was removed stays removed. If the content was removed because the user
asked for it, or because it was sensitive, its return is worse than a lost
edit.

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

- Same mechanism as `post-capture-changes-survive-rerender.md`. The strings
  also stay in memory for the life of the instance.
- `editor-forms` sees this as an editor that comes back after the host
  pulled it out, so that a form submits two entries.
