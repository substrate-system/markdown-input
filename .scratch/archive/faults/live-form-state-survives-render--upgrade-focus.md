# The upgrade of `<md-input>` takes keyboard focus away from the control the user is in

- **Property:** `live-form-state-survives-render` -- each slotted form control keeps its state, whether typed or restored by the browser, across any component render or `example` change
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, the rest of what the user types goes nowhere
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-state.test.ts`
- **Test id:** `live-form-state-survives-render-upgrade-focus`

## Repro

```sh
CHAOS_REPRO='live-form-state-survives-render-upgrade-focus=AAQAAAABAQAKAQAAAAABAAAKAQAAAAA=' node --test test/chaos/editor-forms-state.test.ts
```

## Hegel blob

`AAQAAAABAQAKAQAAAAABAAAKAQAAAAA=`

Trace: `.scratch/faults/traces/live-form-state-survives-render-upgrade-focus.hegel.txt`

## Minimal counterexample

```
const controls_1 = ["text"];
const focus_1 = 0;
```

## Observed

A control has focus when the script lands. Afterwards `activeElement` is
no longer that control. Nothing had been edited. In the injection script
the user keeps typing and none of it reaches the control.

```
AssertionError [ERR_ASSERTION]: the same control has focus afterwards

-1 !== 0
```

## Expected

The catalog entry requires "md-input upgrade keeps keyboard focus in
slotted content". Defining an element should not interrupt somebody who
is typing.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML`, which holds
attributes and text but no live state. `src/index.ts:101-108` (`render`)
then replaces the live nodes with new ones parsed from those strings.
Removing the focused node drops focus.

## Fault injection

Script: `.scratch/faults/inject/live-form-state-survives-render--upgrade-focus.ts`. It exits 1 when the fault reproduces.

```sh
node .scratch/faults/inject/live-form-state-survives-render--upgrade-focus.ts
```

```ts
/**
 * Fault: the `md-input` script lands while a slotted control has
 * keyboard focus. The user keeps typing.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: focus was lost, and the rest of the text went nowhere.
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
    server.route('/index.html', {
        body: doc({
            head: '<script type="module" async src="/late.js"></script>',
            body: '<md-input><textarea id="t"></textarea></md-input>'
        })
    })

    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/index.html'), {
        waitUntil: 'domcontentloaded'
    })
    await server.gate('script').arrived
    await page.locator('#t').click()
    const active = () => page.evaluate(() => document.activeElement?.id)
    const before = await active()
    server.gate('script').open()
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ))
    const after = await active()
    await page.keyboard.type('typed')
    const value = await page.locator('#t').inputValue()
    console.log({ before, after, typedAfterwards: value })
    process.exitCode = after === before ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- This fails with untouched controls, so keeping values alone would not
  fix it.
- The control is only reachable before the upgrade when the stylesheet is
  missing or not linked.
- Focus is compared across the upgrade by the control's index, not by
  node identity.
