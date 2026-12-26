# Text a user types into a field becomes elements at the next move

- **Property:** `attribute-value-stays-inert` -- no sequence of host operations turns the `example` value into elements.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, a host that copies user text into `example` lets that user inject markup
- **Engines:** chromium: reproduced, webkit: not run (Bombadil drives Chromium only)
- **Test file:** `test/chaos/bombadil.test.ts`
- **Test id:** `bombadil-attribute-value-stays-inert`

## Repro

```sh
node test/chaos/bombadil/serve.ts --port 4173 -- \
    bombadil browser test --headless \
    --reproduce .scratch/faults/traces/bombadil-attribute-value-stays-inert.bombadil.bin \
    'http://127.0.0.1:4173/ops.html?authored=1&ops=set,reappend' \
    test/chaos/bombadil/inert.spec.ts
```

`serve.ts` serves the pages while the command runs and passes on its exit
status: 2 is a violation, 0 is none. The replay was run three times and
exited with 2 each time. To explore afresh instead of replaying:

```sh
node --test --test-name-pattern='bombadil-attribute-value-stays-inert:' test/chaos/bombadil.test.ts
```

## Hegel blob

None: Bombadil found this. The trace file takes the place of the blob.

Trace: `.scratch/faults/traces/bombadil-attribute-value-stays-inert.bombadil.bin` (41 KB, shrunk from 20 actions and 104 KB to 10 actions)

## Minimal counterexample

```
Click "re-append"
Click the text field
TypeText "<><v><"
Click "set example"    (3 times)
Click the text field
Click "set example"    (2 times)
Click "re-append"
```

The shrinker ran out of time. By reading, four of these matter: focus the
field, type, set, re-append.

## Observed

The typed text holds the tag `<v>`. Setting it changes nothing visible: the
element count stays at 5. The later "re-append", which writes no value,
raises the count to 6. The typed text was parsed as markup.

## Expected

The count never changes, because the host only writes a string and moves
the element. Evidence: the catalog entry. The change handler agrees, since
it writes the same value with `textContent`.

## Cause

`src/index.ts:103` interpolates `this.example` into `innerHTML`, while
`src/index.ts:98` writes it with `textContent`. A fix has to decide whether
the value is text or HTML.

## Fault injection

None: no injected fault is needed.

## Notes

The analysis, with script execution shown, is in
[attribute-value-stays-inert.md](attribute-value-stays-inert.md). This
report adds the path from keyboard to element, with a delay between the
write and the injection that would make it hard to notice.

Bombadil's default text generator almost never forms a tag, so the
specification adds a generator weighted to markup characters.
