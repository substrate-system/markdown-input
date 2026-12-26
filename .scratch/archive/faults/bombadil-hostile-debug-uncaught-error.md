# A bad DEBUG value in storage makes every move throw uncaught errors

- **Property:** `shared-debug-storage-cannot-block-render` -- the component works the same whatever the debug storage holds, checked here as "no uncaught error".
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, any script on the origin can write `DEBUG`, and after a reload nothing renders
- **Engines:** chromium: reproduced, webkit: not run (Bombadil drives Chromium only)
- **Test file:** `test/chaos/bombadil.test.ts`
- **Test id:** `bombadil-hostile-debug-uncaught-error`

## Repro

```sh
node test/chaos/bombadil/serve.ts --port 4173 -- \
    bombadil browser test --headless \
    --reproduce .scratch/faults/traces/bombadil-hostile-debug-uncaught-error.bombadil.bin \
    'http://127.0.0.1:4173/ops.html?authored=1' \
    test/chaos/bombadil/errors.spec.ts
```

`serve.ts` serves the pages while the command runs and passes on its exit
status: 2 is a violation, 0 is none. The replay was run three times and
exited with 2 each time. To explore afresh instead of replaying:

```sh
node --test --test-name-pattern='bombadil-hostile-debug-uncaught-error:' test/chaos/bombadil.test.ts
```

## Hegel blob

None: Bombadil found this. The trace file takes the place of the blob.

Trace: `.scratch/faults/traces/bombadil-hostile-debug-uncaught-error.bombadil.bin` (25 KB, shrunk to 2 actions)

## Minimal counterexample

```
Click "toggle DEBUG"           (localStorage.DEBUG = '(')
Click "move to other parent"
```

## Observed

The move raises two uncaught errors, one from `disconnectedCallback` and one
from `connectedCallback`:

```
SyntaxError: Invalid regular expression: /^($/: Unterminated group
```

The value outlives the page. After a reload the injection script finds the
instance not rendered at all.

## Expected

No host operation raises an uncaught error. Evidence: the catalog entry. A
debug setting is shared by the whole origin and should not change what the
component does.

## Cause

`src/index.ts:47` and `src/index.ts:73` call `debug` first in each callback.
`createRegexFromEnvVar` in
`node_modules/@substrate-system/debug/dist/index.js:19-23` builds a regular
expression from the raw value, and the error stops the rest of the
callback, `render` included.

## Fault injection

The fault is a hostile value in `localStorage`. Bombadil injects it with the
"toggle DEBUG" button in `test/chaos/bombadil/ops.html`. Without Bombadil:

`.scratch/faults/inject/bombadil-hostile-debug-uncaught-error.ts`, run with:

```sh
node .scratch/faults/inject/bombadil-hostile-debug-uncaught-error.ts
```

It exits with 1 when the fault reproduces.

```ts
import { launch } from '../../../test/chaos/harness/index.ts'
import { startPages } from '../../../test/chaos/bombadil/serve.ts'

/**
 * Fault: `localStorage.DEBUG` holds an unbalanced parenthesis. Clicks
 * the same buttons that Bombadil found. Exits 1 when moving an element
 * raises an uncaught error with the value and none without it.
 */
const server = await startPages()
const browser = await launch()
try {
    const page = await browser.newPage()
    const errors:string[] = []
    page.on('pageerror', err => errors.push(err.message))
    await page.goto(server.url('/ops.html?authored=1'))
    await page.click('#move')
    const before = errors.length
    await page.click('#debug')
    await page.click('#move')
    const after = errors.length - before
    console.log(`DEBUG unset: ${before} uncaught errors on a move`)
    console.log(`DEBUG='(': ${after} uncaught errors on a move`)
    for (const message of errors) console.log(`  ${message}`)

    await page.reload()
    const rendered = await page.evaluate(() => {
        return !!document.querySelector('main md-input > div > ul')
    })
    console.log(`after a reload: rendered=${rendered}`)
    process.exitCode = before === 0 && after > 0 ? 1 : 0
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

Other storage states and the analysis belong to `host-env`:

[invalid pattern](shared-debug-storage-cannot-block-render--invalid-pattern.md)
and
[shared-debug-storage-cannot-block-render.md](shared-debug-storage-cannot-block-render.md).

The sibling test `bombadil-host-operations-raise-no-error` runs every other
operation with `DEBUG` unset. It passes: no uncaught error, no unhandled
rejection and no console error, also in a longer run of 856 actions.
