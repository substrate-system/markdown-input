# No keyboard or pointer input ever changes the content of an instance

- **Property:** `editing-surface-is-reachable` -- in at least one explored state, a keyboard user can focus inside a rendered `md-input`, type and change its content.
- **Catalog status:** not reached
- **Kind:** logic
- **Severity:** Medium, the README calls this a component for editing markdown, and nothing is editable
- **Engines:** chromium: reproduced, webkit: not run (Bombadil drives Chromium only)
- **Test file:** `test/chaos/bombadil.test.ts`
- **Test id:** `bombadil-editing-surface-is-reachable`

## Repro

```sh
node test/chaos/bombadil/serve.ts --port 4173 -- \
    bombadil browser test --headless \
    --reproduce .scratch/faults/traces/bombadil-editing-surface-is-reachable.bombadil.bin \
    'http://127.0.0.1:4173/ops.html?ops=' \
    test/chaos/bombadil/editing.spec.ts
```

`serve.ts` serves the pages while the command runs and passes on its exit
status: 2 is a violation, 0 is none. The replay was run three times and
exited with 2 each time. To explore afresh instead of replaying:

```sh
node --test --test-name-pattern='bombadil-editing-surface-is-reachable:' test/chaos/bombadil.test.ts
```

## Hegel blob

None: Bombadil found this. The trace file takes the place of the blob.

Trace: `.scratch/faults/traces/bombadil-editing-surface-is-reachable.bombadil.bin` (268 KB, not shrunk: see Notes)

## Minimal counterexample

172 random actions on a page with one empty instance: 22 clicks and 19
double clicks inside it, 60 presses of Tab or Enter (37 of them Tab), 71
pieces of typed text.

## Observed

The content of the instance, control values included, is the same as after
the first render. The property was never satisfied in any run.

## Expected

Some input changes the content. Evidence: `README.md:12` calls this "A web
component for editing markdown text". The catalog expects this to be unmet
until the editor exists, so read it as a known gap and not as a
regression.

## Cause

`src/index.ts:101-108` renders a paragraph and a list. There is no form
control and nothing with `contenteditable`, and `src/index.ts` imports no
editor.

## Fault injection

None: no injected fault is needed.

## Notes

The systematic check, on both engines, is in
[editing-surface-is-reachable.md](editing-surface-is-reachable.md). This
report adds random pointer and keyboard input.

"Never" cannot be observed in a finite run. The property fails once the page
has received 60 key presses, 5 of them Tab, with no change. The bound is an
amount of input and not a time, so that a replay at another speed gives the
same result. Text typed by Bombadil does not raise `keydown` and is not in
those 60.

The control test `bombadil-editing-probe-control` sends the same input to an
instance with an authored `<textarea>` and must see an edit. It passes, so
the probe can notice editing.

The trace is not shrunk. A shrinker would keep the counted keys and drop the
typing, which is the interesting part.
