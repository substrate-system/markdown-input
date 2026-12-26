# The example page stays blank when its script does not arrive

- **Property:** `example-page-always-revealed` -- the example page is revealed within a bounded time even when the component never defines.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, a blank page for good, and the README tells consumers to copy the pattern
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-demo.test.ts`
- **Test id:** `example-page-always-revealed-script-lost`

## Repro

```sh
CHAOS_REPRO='example-page-always-revealed-script-lost=AXicY2IAAi5GBgQFAAEFABk=' node --test test/chaos/host-env-demo.test.ts
```

## Hegel blob

`AXicY2IAAi5GBgQFAAEFABk=`

Trace: `.scratch/faults/traces/example-page-always-revealed-script-lost.hegel.txt`

## Minimal counterexample

```
const script_1 = { kind: "status", at: 0 };
```

## Observed

The deployed demo build keeps the `reduce-fouce` class on `<html>` for ever
when its one script fails: an error status, a reset connection, a body cut
short, or a response that hangs. It was still there 5 s (virtual time)
after the request was made and, except for a hang, had failed.

## Expected

The class is gone two seconds after the component could have defined.
ADR-006: the timeout "reveals the page after two seconds even if a
component never defines". The property allows 5 s and starts counting only
once the script has been requested.

## Cause

The timer is created by the script it is meant to guard against. The
`setTimeout` (`example/index.ts:33`) and the class removal (`:37`) are in
the same bundle as the component, so neither exists when that bundle does
not run. In this build the timeout can never be what reveals the page:
if the module runs, the component is already defined.

## Fault injection

`.scratch/faults/inject/example-page-always-revealed.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/example-page-always-revealed.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { buildDemo, serveDemo } from '../../../test/chaos/host-env/demo.ts'

// Inject: the connection for the demo's script is reset. The clock of
// the page is virtual, so five seconds pass at once.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const demo = await buildDemo('deployed')
    const page = await (await newContext(browser)).newPage()
    await page.clock.install()
    const visit = async () => {
        await page.goto(server.url(demo.page))
        await page.clock.runFor(5000)
        return page.evaluate(() => {
            return document.documentElement.classList
                .contains('reduce-fouce')
        })
    }
    serveDemo(server, demo)
    console.log('script delivered, still hidden after 5 s:', await visit())
    server.route(demo.script, { fault: 'reset' })
    const hidden = await visit()
    console.log('script reset, still hidden after 5 s:', hidden)
    process.exitCode = hidden ? 1 : 0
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

- Once the script does run, the page is always revealed, however late or
  split the delivery is, with a failed stylesheet and with any `DEBUG`
  value (`example-page-always-revealed-late-script` passes).
- `<noscript>` does not apply, scripting is enabled.
- The full-domain property `example-page-always-revealed` fails as well.
- Related: `--module-throws`.
- Open question from the catalog: is the demo in scope, and at what
  priority?
