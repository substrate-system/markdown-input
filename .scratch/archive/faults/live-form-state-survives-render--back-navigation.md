# Form values that the browser restores on Back are discarded when `<md-input>` upgrades

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, leaving a page and coming back loses the form in an ordinary visit
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-state.test.ts`
- **Test id:** `live-form-state-survives-render-back-navigation`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-back-navigation=AAQAAAABAQAKAQAAAAABAAQBAAAAMQAAAA==' node --test test/chaos/editor-forms-state.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAQBAAAAMQAAAA==`

Trace: `.scratch/faults/traces/live-form-state-survives-render-back-navigation.hegel.txt`

## Minimal counterexample

```
const controls_1 = ["text"];
const typed_1 = "1";
```

## Observed

The user edits the form, follows a link and goes back. The browser
restores the values, then the script arrives and the controls inside
`<md-input>` go back to their authored values. The twin keeps them.

```
Error: control state differs after the upgrade:
in md-input: [{"kind":"text","value":"authored","checked":false,"indeterminate":false,"selectedIndex":-1,"selected":[],"files":[],"error":""}]
in a div:    [{"kind":"text","value":"authored1","checked":false,"indeterminate":false,"selectedIndex":-1,"selected":[],"files":[],"error":""}]
```

## Expected

The same controls in a plain `<div>`, put through the same steps, keep
their state. The component uses the light DOM (ADR-003), so the children
are the page author's own.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML`, which holds
attributes and text but no live state. `src/index.ts:101-108` (`render`)
then replaces the live nodes with new ones parsed from those strings.

## Fault injection

Script: `.scratch/faults/inject/live-form-state-survives-render--back-navigation.ts`. It exits 1 when the fault reproduces.

```sh
node .scratch/faults/inject/live-form-state-survives-render--back-navigation.ts
```

```ts
/**
 * Fault: the user edits a form, leaves and comes back. On the way back
 * the `md-input` script arrives after the browser has restored the
 * control values.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the restored value was thrown away.
 */
import {
    ChaosServer, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
try {
    const source = await buildSut()
    let visits = 0
    server.route('/late.js', async (_req, res) => {
        if (visits > 1) await server.gate('script').wait()
        res.writeHead(200, {
            'content-type': 'text/javascript; charset=utf-8',
            'cache-control': 'no-store'
        })
        res.end(source)
    })
    const field = (id:string, tag:string) => `<form><${tag}>` +
        `<input id="${id}" name="${id}" value="authored"></${tag}></form>`
    // A new script URL per visit, because WebKit reuses the script of
    // the first visit from memory in spite of `no-store`.
    server.route('/index.html', (_req, res) => {
        res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store'
        })
        res.end(doc({
            head: '<script type="module" async ' +
                `src="/late.js?visit=${++visits}"></script>`,
            body: field('wrapped', 'md-input') + field('twin', 'div')
        }))
    })

    const page = await (await newContext(browser)).newPage()
    const rendered = () => page.waitForFunction(() => {
        const el = document.querySelector('md-input')
        return !!el && (window as any).__chaos.rendered(el)
    })
    const read = () => page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            return (document.getElementById(id) as HTMLInputElement).value
        })
    })
    await page.goto(server.url('/index.html'))
    await rendered()
    for (const id of ['wrapped', 'twin']) {
        await page.locator(`#${id}`).fill('typed')
    }
    await page.goto(server.url('/blank.html'))
    await page.goBack({ waitUntil: 'commit' })
    await server.gate('script').arrived
    await page.waitForFunction(() => {
        const twin = document.getElementById('twin') as HTMLInputElement|null
        return twin?.value === 'typed'
    })
    const restored = await read()
    server.gate('script').open()
    await rendered()
    const settled = await read()
    console.log({ restored, settled, order: ['wrapped', 'twin'] })
    process.exitCode = settled[0] === restored[0] ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- The test fixes the order: the script is an `async` module that is held
  until the restored values are visible in the twin.
- The catalog evidence says WebKit loses the values with a plain
  `type=module` script and no delay, and Chromium only with `async`. Those
  undelayed forms were not run again here.
- The back/forward cache must be off, as it is by default under
  Playwright. A page that comes back whole does not upgrade again.
- A linked stylesheet does not protect against this.
