# A `DEBUG` value that is not a valid pattern stops all rendering

- **Property:** `shared-debug-storage-cannot-block-render` -- a connected `md-input` renders the same DOM whatever the debug storage state.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, any script on the origin can cause it on an ordinary page, and it outlives a reload
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env.test.ts`
- **Test id:** `shared-debug-storage-cannot-block-render-debug-string`

## Repro

```sh
CHAOS_REPRO='shared-debug-storage-cannot-block-render-debug-string=AXic42JgYGBkYGRk4GIEs8AUnI8kBWQCAAaeAEE=' node --test test/chaos/host-env.test.ts
```

## Hegel blob

`AXic42JgYGBkYGRk4GIEs8AUnI8kBWQCAAaeAEE=`

Trace: `.scratch/faults/traces/shared-debug-storage-cannot-block-render-debug-string.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const ops_1 = [
    { op: "storage", state: { kind: "debug", value: "(" } },
    { op: "connect" },
];
```

## Observed

Storage works, and `localStorage.DEBUG` holds a string such as `(` or
`app:[`. Every connect throws a `SyntaxError` for an invalid regular
expression and the element stays unrendered. The value is stored, so a
reload does not help. One bad entry in a list is enough, for example
`md-input,(`.

## Expected

The same DOM as with `DEBUG` unset. `DEBUG` is one key that all code on the
origin shares, and other libraries give it their own syntax.

## Cause

The logger splits `DEBUG` into words, replaces only `*`, and passes each
word to `new RegExp` without a guard (`node_modules/@substrate-system/debug/dist/index.js:21`).
`debug('connected')` runs before anything else in `connectedCallback`
(`src/index.ts:47`), so the throw prevents the render.

## Fault injection

`.scratch/faults/inject/shared-debug-storage-cannot-block-render--invalid-pattern.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/shared-debug-storage-cannot-block-render--invalid-pattern.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: another script on the origin stored a `DEBUG` value that is
// not a valid pattern.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/blank.html'))
    await page.evaluate(() => localStorage.setItem('DEBUG', 'app:['))
    await page.goto(server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        const el = document.createElement('md-input')
        document.body.append(el)
        const chaos = (window as any).__chaos
        return { rendered: chaos.rendered(el), errors: chaos.errors }
    })
    console.log(seen)
    process.exitCode = seen.rendered ? 0 : 1
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- Same call site as `shared-debug-storage-cannot-block-render.md`, but a
  different failure in the logger: a guard around the storage read alone
  would not cover this one.
- Valid wildcard lists do not change the DOM
  (`shared-debug-storage-cannot-block-render-valid-setting` passes).
