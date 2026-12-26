# The example page stays blank when storage rejects a write

- **Property:** `example-page-always-revealed` -- the example page is revealed within a bounded time even when the component never defines.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, the component works but the page is blank on every visit while the condition lasts
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-demo.test.ts`
- **Test id:** `example-page-always-revealed-module-throws`

## Repro

```sh
CHAOS_REPRO='example-page-always-revealed-module-throws=AAEAAAAACgEAAAAB' node --test test/chaos/host-env-demo.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAB`

Trace: `.scratch/faults/traces/example-page-always-revealed-module-throws.hegel.txt`

## Minimal counterexample

```
const host_1 = "setItem-throws";
```

## Observed

The script arrives intact and `localStorage.setItem` throws, as it does when
the quota is used up. The first `md-input` is defined and rendered, and the
page stays hidden. Storage that cannot be read, and enforced Trusted Types,
hide the page in the same way.

## Expected

The page is revealed. Its content is there, and ADR-006 calls the reveal
safeguards "required, not optional".

## Cause

The reveal is the last statement of the module (`example/index.ts:37`).
`localStorage.setItem` (`:5`) and `insertAdjacentHTML` (`:14`) run before it
at the top level. When either throws, the module stops there and the
timeout is never created.

## Fault injection

`.scratch/faults/inject/example-page-always-revealed--module-throws.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/example-page-always-revealed--module-throws.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { buildDemo, serveDemo } from '../../../test/chaos/host-env/demo.ts'

// Inject: `localStorage.setItem` throws, as it does when the quota is
// used up. Reading still works, and the script arrives intact.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const demo = await buildDemo('deployed')
    serveDemo(server, demo)
    const page = await (await newContext(browser)).newPage()
    await page.addInitScript(() => {
        Storage.prototype.setItem = () => {
            throw new DOMException('injected', 'QuotaExceededError')
        }
    })
    await page.clock.install()
    await page.goto(server.url(demo.page))
    await page.clock.runFor(5000)
    const seen = await page.evaluate(() => {
        const chaos = (window as any).__chaos
        return {
            hidden: document.documentElement.classList
                .contains('reduce-fouce'),
            rendered: chaos.rendered(document.querySelector('md-input')),
            errors: chaos.errors
        }
    })
    console.log(seen)
    process.exitCode = seen.hidden ? 1 : 0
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

- Differs from `example-page-always-revealed.md`: the script was delivered
  and ran. Moving the guard to its own script would cover both.
- A reload does not help while the quota is full.
