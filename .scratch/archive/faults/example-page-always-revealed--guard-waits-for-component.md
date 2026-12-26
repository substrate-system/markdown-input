# The README page guard does nothing while the component script hangs before it

- **Property:** `example-page-always-revealed` -- a page that uses the guard from the README is revealed within a bounded time even when the component never defines.
- **Catalog status:** not in catalog (it covers the demo page, not a consumer page with the README guard)
- **Kind:** chaos
- **Severity:** Medium, a stalled script keeps a consumer page blank although the guard is in place
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-demo.test.ts`
- **Test id:** `example-page-always-revealed-readme-guard`

## Repro

```sh
CHAOS_REPRO='example-page-always-revealed-readme-guard=AAMAAAAACgEAAAAEAAoBAAAAAAEA' node --test test/chaos/host-env-demo.test.ts
```

## Hegel blob

`AAMAAAAACgEAAAAEAAoBAAAAAAEA`

Trace: `.scratch/faults/traces/example-page-always-revealed-readme-guard.hegel.txt`

## Minimal counterexample

```
const script_1 = { kind: "hang", at: 0 };
const guardFirst_1 = false;
```

## Observed

A page has the README guard in a module of its own, after the module script
of the component. The component script never finishes arriving. The guard
does not start, its timer does not exist, and the page is still hidden after
5 s (virtual time).

## Expected

The page is revealed after two seconds. The README says "reveal anyway after
two seconds", and that without the timeout "a component that fails to
define leaves the page blank".

## Cause

Module scripts are deferred and run in document order, so a module that
is still loading holds back every module after it. The snippet
(`README.md`, "Avoid a flash of undefined content") uses top-level `await`,
so it has to be a module, and the README does not say where it goes.

## Fault injection

`.scratch/faults/inject/example-page-always-revealed--guard-waits-for-component.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/example-page-always-revealed--guard-waits-for-component.ts
```

```ts
import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: the component's script never finishes arriving. The page has
// the guard from the README in a module after it, then before it. The
// clock of the page is virtual, so five seconds pass at once.
const GUARD = `<script type="module">
window.__guard = true
await Promise.race([
    Promise.allSettled([customElements.whenDefined('md-input')]),
    new Promise(resolve => { setTimeout(resolve, 2000) })
])
document.documentElement.classList.remove('reduce-fouce')
</script>`
const SUT = '<script type="module" src="/stuck.js"></script>'

const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/stuck.js', { type: 'text/javascript', fault: 'hang' })
    const context = await newContext(browser)
    const visit = async (head:string, guardRuns:boolean) => {
        server.route('/page.html', {
            body: doc({ head, body: '<md-input></md-input>' })
                .replace('<html>', '<html class="reduce-fouce">')
        })
        const page = await context.newPage()
        await page.clock.install()
        const asked = page.waitForRequest(server.url('/stuck.js'))
        await page.goto(server.url('/page.html'), { waitUntil: 'commit' })
        await asked
        await page.waitForFunction(guardRuns => guardRuns ?
            '__guard' in window :
            document.readyState !== 'loading',
        guardRuns, { polling: 20 })
        await page.clock.runFor(5000)
        const seen = await page.evaluate(() => ({
            guardRan: '__guard' in window,
            hidden: document.documentElement.classList
                .contains('reduce-fouce')
        }))
        await page.close()
        return seen
    }
    console.log('guard first:', await visit(GUARD + SUT, true))
    const seen = await visit(SUT + GUARD, false)
    console.log('guard after the component:', seen)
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

- With the guard before the component, every failure is covered
  (`example-page-always-revealed-readme-guard-first` passes). With the guard
  after it, only a hang fails: a script that ends in an error lets the next
  module run.
- The test page is composed from the README snippet. The repo itself has no
  such page, the demo has guard and component in one script.
