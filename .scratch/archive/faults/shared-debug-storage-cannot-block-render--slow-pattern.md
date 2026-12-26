# A `DEBUG` value with many wildcards freezes the page

- **Property:** `shared-debug-storage-cannot-block-render` -- a connected `md-input` renders the same DOM whatever the debug storage state.
- **Catalog status:** violated (input class the catalog does not list)
- **Kind:** chaos
- **Severity:** Medium, the tab hangs, but only a hostile or broken script writes such a value
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-slow-debug.test.ts`
- **Test id:** `shared-debug-storage-cannot-block-render-slow-pattern`

## Repro

```sh
CHAOS_REPRO='shared-debug-storage-cannot-block-render-slow-pattern=AAIAAAAACgEAAAACAAoBAAAAAA==' node --test test/chaos/host-env-slow-debug.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAACAAoBAAAAAA==`

Trace: `.scratch/faults/traces/shared-debug-storage-cannot-block-render-slow-pattern.hegel.txt`

## Minimal counterexample

```
const stars_1 = 120;
const name_1 = "x";
```

## Observed

With 120 wildcards and one letter in `DEBUG`, one connect had not returned
after 10 seconds and the page had to be closed. The control in the same
case, one wildcard, returned. Nothing throws. Measured for one match in
Chromium: 24 wildcards 98 ms, 30 568 ms, 36 2.6 s, 42 8.9 s. WebKit is
faster (42 wildcards 390 ms) and also hangs at 120.

## Expected

A connect that returns. `*` is the documented wildcard, so the value is
well formed, and matching it against the eight characters of `md-input`
should cost next to nothing.

## Cause

Every `*` becomes `.*?` (`node_modules/@substrate-system/debug/dist/index.js:21`), and a run of
lazy quantifiers that cannot match backtracks through every way of
splitting the name. `debug` runs on every connect, disconnect and
`example` change (`src/index.ts:47,73,93`), so each of them pays.

## Fault injection

`.scratch/faults/inject/shared-debug-storage-cannot-block-render--slow-pattern.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/shared-debug-storage-cannot-block-render--slow-pattern.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a `DEBUG` value of 120 wildcards and a letter. Nothing
// throws, the connect just does not come back.
const LIMIT_MS = 10_000
const server = await ChaosServer.start()
const browser = await launch()
try {
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/defined.html'))
    const connect = (value:string) => page.evaluate(value => {
        localStorage.setItem('DEBUG', value)
        const start = performance.now()
        document.body.append(document.createElement('md-input'))
        return Math.round(performance.now() - start)
    }, value)
    for (const n of [1, 12, 24]) {
        console.log(`${n} wildcards: ${await connect('*'.repeat(n) + 'x')} ms`)
    }
    const stuck = connect('*'.repeat(120) + 'x')
    stuck.catch(() => {})
    let timer:NodeJS.Timeout|undefined
    const ms = await Promise.race([
        stuck,
        new Promise<null>(resolve => {
            timer = setTimeout(() => resolve(null), LIMIT_MS)
        })
    ])
    clearTimeout(timer)
    console.log(ms === null ?
        `120 wildcards: still running after ${LIMIT_MS} ms` :
        `120 wildcards: ${ms} ms`)
    process.exitCode = ms === null ? 1 : 0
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

- A reviewer in the swarm raised this. A guard that only catches errors,
  as the other storage reports suggest, would not help here.
- The property gives up after 10 s, against well under 1 ms for a normal
  connect. Its draws (1, 6, 120, 400 wildcards) avoid the range where
  machine load could change the verdict.
- The stuck browser process is closed by the test.
