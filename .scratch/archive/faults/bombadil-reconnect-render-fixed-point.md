# One click that moves an empty instance nests its own output

- **Property:** `reconnect-render-fixed-point` -- connecting the same instance again, with no host change in between, leaves its `outerHTML` as it was.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, an empty input is the default and moving it is an ordinary host operation
- **Engines:** chromium: reproduced, webkit: not run (Bombadil drives Chromium only)
- **Test file:** `test/chaos/bombadil.test.ts`
- **Test id:** `bombadil-reconnect-render-fixed-point`

## Repro

```sh
node test/chaos/bombadil/serve.ts --port 4173 -- \
    bombadil browser test --headless \
    --reproduce .scratch/faults/traces/bombadil-reconnect-render-fixed-point.bombadil.bin \
    'http://127.0.0.1:4173/ops.html?ops=reappend,move' \
    test/chaos/bombadil/reconnect.spec.ts
```

`serve.ts` serves the pages while the command runs and passes on its exit
status: 2 is a violation, 0 is none. The replay was run three times and
exited with 2 each time. To explore afresh instead of replaying:

```sh
node --test --test-name-pattern='bombadil-reconnect-render-fixed-point:' test/chaos/bombadil.test.ts
```

## Hegel blob

None: Bombadil found this. The trace file takes the place of the blob.

Trace: `.scratch/faults/traces/bombadil-reconnect-render-fixed-point.bombadil.bin` (7.6 KB, not shrunk: it is already one action)

## Minimal counterexample

```
Click "re-append"
```

## Observed

The first click is enough. The subtree of the empty `<md-input>` goes from
3 elements to 7: the whole first render sits inside a new list item, and
the page shows the placeholder twice. In other runs the first click was
"move to other parent", with the same result.

## Expected

`outerHTML` is the same before and after the move. The page compares them
only when no host change happened since the last connect. Evidence: the
catalog entry and `reconnect-render-fixed-point.md`.

## Cause

`src/index.ts:52-56` cannot tell "captured nothing" from "not captured
yet", so the second connect captures the output of the first render.

## Fault injection

None: no injected fault is needed.

## Notes

The analysis, a Hegel blob and WebKit results are in
[reconnect-render-fixed-point.md](reconnect-render-fixed-point.md). This
report adds that a user reaches the fault with one click.

The sibling test `bombadil-reconnect-authored-children` starts with two
authored children. It passes, with 100 to 700 random moves per run.
