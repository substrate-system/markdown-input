# One click that clones an instance makes it larger than its content allows

- **Property:** `rendered-output-rerender-fixed-point` -- an instance built from a rendered one renders the same output, checked here as a bound on the subtree size.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, each clone or `innerHTML +=` on a parent adds a level without limit
- **Engines:** chromium: reproduced, webkit: not run (Bombadil drives Chromium only)
- **Test file:** `test/chaos/bombadil.test.ts`
- **Test id:** `bombadil-rendered-output-rerender-fixed-point`

## Repro

```sh
node test/chaos/bombadil/serve.ts --port 4173 -- \
    bombadil browser test --headless \
    --reproduce .scratch/faults/traces/bombadil-rendered-output-rerender-fixed-point.bombadil.bin \
    'http://127.0.0.1:4173/ops.html?authored=1&ops=clone,reparse,add,remove' \
    test/chaos/bombadil/bounded.spec.ts
```

`serve.ts` serves the pages while the command runs and passes on its exit
status: 2 is a violation, 0 is none. The replay was run three times and
exited with 2 each time. To explore afresh instead of replaying:

```sh
node --test --test-name-pattern='bombadil-rendered-output-rerender-fixed-point:' test/chaos/bombadil.test.ts
```

## Hegel blob

None: Bombadil found this. The trace file takes the place of the blob.

Trace: `.scratch/faults/traces/bombadil-rendered-output-rerender-fixed-point.bombadil.bin` (9.5 KB, not shrunk: it is already one action)

## Minimal counterexample

```
Click "replace with clone"
```

## Observed

The instance has one authored child and 5 elements, the bound. After one
click its clone has 9, because the whole first render became a list
item of the second. "grow parent innerHTML" (`parent.innerHTML += '<hr>'`)
violates the bound in the same way in other runs.

## Expected

At most the template's own elements plus two for each authored child (the
child and its list item). The template's size is measured in the page on an
empty instance. Evidence: the size bound in the catalog's evidence file.

## Cause

`src/index.ts:52-56` takes every element child of a new instance as
authored, and `src/index.ts:101-108` writes its output into the same
children. Nothing marks the output as output.

## Fault injection

None: no injected fault is needed.

## Notes

The analysis and the growth figures are in
[rendered-output-rerender-fixed-point.md](rendered-output-rerender-fixed-point.md)
and
[rendered-output-rerender-fixed-point--growth.md](rendered-output-rerender-fixed-point--growth.md).

The sibling test `bombadil-moves-stay-bounded` replaces clone and reparse
with moves, and keeps adding and removing children. It passes,
and so did a longer run of 665 actions.
