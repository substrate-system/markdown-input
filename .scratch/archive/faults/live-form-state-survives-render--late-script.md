# A late script discards what the user typed into the controls inside `<md-input>`

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, the form submits the old values after the user typed new ones
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-state.test.ts`
- **Test id:** `live-form-state-survives-render-late-script`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-late-script=AAQAAAABAQAKAQAAAAABAAQBAAAAMQAAAA==' node --test test/chaos/editor-forms-state.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAQBAAAAMQAAAA==`

Trace: `.scratch/faults/traces/live-form-state-survives-render-late-script.hegel.txt`

## Minimal counterexample

```
const controls_1 = ["text"];
const typed_1 = "1";
```

## Observed

The stylesheet is not linked and the script is held. A person fills in
the controls with real clicks and keys, then the script arrives. Every
control goes back to its authored state.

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

Script: `.scratch/faults/inject/live-form-state-survives-render--late-script.ts`. It exits 1 when the fault reproduces.

```sh
node .scratch/faults/inject/live-form-state-survives-render--late-script.ts
```

```ts
/**
 * Fault: the stylesheet is not there and the `md-input` script is held
 * back until the user has filled in the slotted controls.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the form around `<md-input>` no longer holds what was typed.
 */
import {
    ChaosServer, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/late.js', {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut(),
        before: 'script'
    })
    const form = (id:string, tag:string) => `<form id="${id}"><${tag}>` +
        '<input name="text" value="authored">' +
        '<textarea name="area">authored</textarea>' +
        '<input type="checkbox" name="box">' +
        '<select name="pick"><option>a</option><option>b</option></select>' +
        `</${tag}></form>`
    server.route('/index.html', {
        body: doc({
            head: '<script type="module" async src="/late.js"></script>',
            body: form('wrapped', 'md-input') + form('twin', 'div')
        })
    })

    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/index.html'), {
        waitUntil: 'domcontentloaded'
    })
    await server.gate('script').arrived
    for (const id of ['wrapped', 'twin']) {
        for (const name of ['text', 'area']) {
            await page.locator(`#${id} [name=${name}]`).click()
            await page.keyboard.type('typed')
        }
        await page.locator(`#${id} [name=box]`).click()
        await page.locator(`#${id} [name=pick]`).selectOption('b')
    }
    server.gate('script').open()
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ))
    const seen = await page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            const form = document.getElementById(id) as HTMLFormElement
            return Array.from(new FormData(form), pair => pair.join('='))
        })
    })
    console.log({ wrapped: seen[0], twin: seen[1] })
    process.exitCode = String(seen[0]) === String(seen[1]) ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- For a person this needs a missing stylesheet as well as a late script:
  with `src/index.css` delivered, `md-input:not(:defined)` hides the
  controls. `live-form-state-survives-render--back-navigation` needs no
  missing stylesheet.
- Open question for the owner, from the catalog: is slotting an editor or
  a form control in `<md-input>` a supported use?
