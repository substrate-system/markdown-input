# A child that moves its host on connect leaks a MutationObserver

- **Property:** `one-observer-iff-connected` -- after any DOM operation settles, a detached `md-input` has no live MutationObserver, and a connected one does not gain any.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Low, the observer only logs today, and the child has to act on its host
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-observer.test.ts`
- **Test id:** `one-observer-iff-connected-reentrant-child`

## Repro

```sh
CHAOS_REPRO='one-observer-iff-connected-reentrant-child=AXicY2dgYGBkZOBihNAwBlSEgZEBAAO7ADE=' node --test test/chaos/host-env-observer.test.ts
```

## Hegel blob

`AXicY2dgYGBkZOBihNAwBlSEgZEBAAO7ADE=`

Trace: `.scratch/faults/traces/one-observer-iff-connected-reentrant-child.hegel.txt`

## Minimal counterexample

```
const children_1 = ["x-mover"];
const budget_1 = 1;
const ops_1 = [{ op: "append-a" }];
```

## Observed

A slotted custom element moves its host once when it connects. After that
single append the host has two live observers. After `remove()` one is left
on the detached element, and nothing can disconnect it.

## Expected

At most one while connected, the number a plain connect leaves, and none
after removal (catalog entry).

## Cause

`super.connectedCallback()` (`src/index.ts:59`) renders, which connects the
child synchronously. The child's move runs a nested disconnect and connect
that create an observer. The outer call then continues and assigns
`#observer` (`:61`) without checking for an existing one or for
`isConnected`, so the nested observer is no longer reachable.

## Fault injection

`.scratch/faults/inject/one-observer-iff-connected.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/one-observer-iff-connected.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { definedPage, installHost } from '../../../test/chaos/host-env/page.ts'

// Inject: a slotted custom element that moves its host to the end of
// the body once, when it connects. `__host.live` counts live observers
// through a wrapper around the MutationObserver constructor.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const context = await newContext(browser)
    await installHost(context)
    const page = await definedPage(context, server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        let moves = 1
        customElements.define('x-mover', class extends HTMLElement {
            connectedCallback () {
                const host = this.closest('md-input')
                if (host && moves-- > 0) document.body.append(host)
            }
        })
        const live = (window as any).__host.live
        const el = document.createElement('md-input')
        el.append(document.createElement('x-mover'))
        document.body.append(el)
        const connected = live(el)
        el.remove()
        return { connected, detached: live(el) }
    })
    console.log('live observers:', seen)
    process.exitCode = seen.connected > 1 || seen.detached > 0 ? 1 : 0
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

- A child that removes its host leaves one observer on a detached element.
- A child that moves its host on every connect recurses without end. That
  is the child's doing and is not drawn: moves are limited to three.
- Ordinary moves, removals and adoptions are fine
  (`one-observer-iff-connected-ordinary-moves` passes).
- The full-domain property `one-observer-iff-connected` fails as well.
- Severity rises if the observer callback starts to do real work.
