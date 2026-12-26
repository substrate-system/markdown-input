# Reconnecting the element while a child is half parsed truncates that child

- **Property:** `host-operations-during-streaming-conserve-content` -- every authored element child, with all its text, is still inside the element after host operations ran while it was being parsed
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, silent and permanent loss of authored text
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing-host-ops.test.ts`
- **Test id:** `host-operations-during-streaming-conserve-content`

## Repro

```sh
CHAOS_REPRO='host-operations-during-streaming-conserve-content=AXicVYvBCQBACMOS78G5/7gqCGL7KJQkAOVJ54zV8wz2XaOZBBClAHM=' node --test test/chaos/load-timing-host-ops.test.ts
```

## Hegel blob

`AXicVYvBCQBACMOS78G5/7gqCGL7KJQkAOVJ54zV8wz2XaOZBBClAHM=`

Trace: `.scratch/faults/traces/host-operations-during-streaming-conserve-content.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [{ sep: "", node: { tag: "i", pad: "", kids: [] } }];
const form_1 = "import";
const define_1 = "before";
const split_1 = 163;
const pre_1 = [];
const post_1 = ["move"];
const late_1 = [];
```

`split` is the byte offset in the served document at which the response was
parked.

## Observed

The component was defined before its tag, the response was parked inside a
child, and the element was moved to another parent there. The text that
arrived afterwards is missing from the element.

## Expected

The element still holds every authored child. The same schedules on an
element that is never defined lose nothing (`...-inert` passes).

## Cause

Every connect renders again (`src/index.ts:59`), and `render` replaces the
subtree (`src/index.ts:102`). The parser still holds the child open and keeps
appending to the detached original. This is the detachment of
`mid-parse-upgrade-conserves-content.md`, triggered by a reconnect and not by
the upgrade. A change that only delays the first render would leave it.

## Fault injection

Script: `.scratch/faults/inject/host-operations-during-streaming-conserve-content.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/host-operations-during-streaming-conserve-content.ts
```

```ts
import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * Moving the host while a child is half parsed truncates the child.
 *
 * Injected: the component is defined before its tag, the response is
 * parked inside the `<pre>` child, and the host is moved there.
 *
 * Run this file with `node`, from anywhere.
 * Exit 1 when the fault reproduces, 0 when it does not, 2 when the
 * script itself failed.
 */

// WebKit may stop animation frames, the default way to poll, while a
// document is parked.
const POLL = { polling: 20 }

const server = await ChaosServer.start()
const browser = await launch()
let broken = false
let crashed = false
try {
    const context = await newContext(browser)

    // The document is parked at `cut` bytes; `import()` does not wait
    // for the parser, so the definition can land while it is parked.
    const scope = server.scope()
    const sut = await (await fetch(server.url('/sut.js'))).text()
    scope.route('/sut.js', {
        type: 'text/javascript',
        body: sut,
        before: 'script'
    })
    const html = doc({
        head: '<script>import("./sut.js")</script>',
        body: '<div id="other"></div>' +
            '<md-input><pre>first second</pre></md-input>' +
            '<i id="sentinel"></i>'
    })
    const url = scope.route('/index.html', {
        body: html,
        splitAt: [html.indexOf('<md-input>'), html.indexOf('second')],
        pause: ['html', 'child']
    })
    const page = await context.newPage()
    page.setDefaultTimeout(120_000)
    await page.goto(url, { waitUntil: 'commit' })
    await scope.gate('html').arrived
    await page.waitForSelector('#other', { state: 'attached' })
    scope.gate('script').open()
    await page.waitForFunction(() => {
        return !!customElements.get('md-input')
    }, null, POLL)
    scope.gate('html').open()
    await scope.gate('child').arrived
    await page.waitForFunction(() => {
        const pre = document.querySelector('md-input > pre')
        return pre?.textContent?.includes('first')
    }, null, POLL)
    await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        document.getElementById('other')!.append(host)
    })
    scope.gate('child').open()
    await page.waitForSelector('#sentinel', { state: 'attached' })
    const seen = await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        return {
            html: host.outerHTML,
            kept: host.textContent!.includes('second')
        }
    })
    console.log(seen.html)
    console.log('"second" is in the element:', seen.kept)
    broken = !seen.kept
} catch (err) {
    crashed = true
    console.error(err)
} finally {
    await browser.close()
    await server.close()
}
if (!crashed) console.log(broken ? 'FAULT REPRODUCED' : 'no fault')
process.exitCode = crashed ? 2 : broken ? 1 : 0
```

## Notes

- Controls, both passing: `...-quiet` (operations that never reconnect) and
  `...-late` (operations only after the response finished).
- Question for the owner: is moving an element before it is fully parsed a
  supported host operation?
- Question for the owner: is defining `md-input` before or during parsing a
  supported deployment? The README shows a deferred module script but
  restricts neither placement nor `async`. If only deferred loading is
  supported, this becomes a documentation gap.
