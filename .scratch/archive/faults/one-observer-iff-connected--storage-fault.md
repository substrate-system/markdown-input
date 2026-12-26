# Removing an element during a storage fault leaks its MutationObserver

- **Property:** `one-observer-iff-connected` -- after any DOM operation settles, a detached `md-input` has no live MutationObserver, and a connected one does not gain any.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, plain append and remove are enough, though the observer only logs today
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-observer.test.ts`
- **Test id:** `one-observer-iff-connected-storage-fault`

## Repro

```sh
CHAOS_REPRO='one-observer-iff-connected-storage-fault=AXicXYkxDgAwCISgY5P+/7uNUQe95QI8QJQrsbzmqV219JEPETUAcg==' node --test test/chaos/host-env-observer.test.ts
```

## Hegel blob

`AXicXYkxDgAwCISgY5P+/7uNUQe95QI8QJQrsbzmqV219JEPETUAcg==`

Trace: `.scratch/faults/traces/one-observer-iff-connected-storage-fault.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const ops_1 = [
    { op: "append-a" },
    { op: "storage", state: { kind: "denied" } },
    { op: "remove" },
];
```

## Observed

The element connects on clean storage. Storage becomes unreadable, or
`DEBUG` becomes an invalid pattern, and the element is removed. It keeps one
live observer while detached. After the fault clears, another append and
remove still leaves that observer behind.

## Expected

No live observer on a detached element (catalog entry).

## Cause

`debug('disconnected')` (`src/index.ts:73`) throws before
`this.#observer?.disconnect()` (`:74`). The next connect assigns a new
observer over the old one (`:61`), which can then never be disconnected.

## Fault injection

`.scratch/faults/inject/one-observer-iff-connected--storage-fault.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/one-observer-iff-connected--storage-fault.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { definedPage, installHost } from '../../../test/chaos/host-env/page.ts'

// Inject: `DEBUG` holds an invalid pattern while the element is
// removed, and is cleared again afterwards. `__host.live` counts live
// observers through a wrapper around the MutationObserver constructor.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const context = await newContext(browser)
    await installHost(context)
    const page = await definedPage(context, server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        const live = (window as any).__host.live
        const el = document.createElement('md-input')
        document.body.append(el)
        localStorage.setItem('DEBUG', '(')
        el.remove()
        const duringFault = live(el)
        localStorage.removeItem('DEBUG')
        document.body.append(el)
        el.remove()
        return { duringFault, afterCleanCycle: live(el) }
    })
    console.log('live observers while detached:', seen)
    process.exitCode = seen.duringFault > 0 ? 1 : 0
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

- Same trigger as the `shared-debug-storage-cannot-block-render` reports,
  different call site and different damage.
