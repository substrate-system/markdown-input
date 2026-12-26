# A slotted `markdown-area` loses a leading newline when it is defined first

- **Property:** `slotted-component-load-order` -- the DOM under `<md-input>` with a custom-element child is the same whichever definition runs first
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, changes the value of a declared dependency
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing-slotted.test.ts`
- **Test id:** `slotted-component-load-order-markdown-area`

## Repro

```sh
CHAOS_REPRO='slotted-component-load-order-markdown-area=AXicY2UAAi5GIMHEyACCEA4DAAHeACE=' node --test test/chaos/load-timing-slotted.test.ts
```

## Hegel blob

`AXicY2UAAi5GIMHEyACCEA4DAAHeACE=`

Trace: `.scratch/faults/traces/slotted-component-load-order-markdown-area.hegel.txt`

## Minimal counterexample

```ts
const leading_1 = 2;
const text_1 = [];
const fallback_1 = false;
const attrs_1 = [];
const wrap_1 = "";
```

## Observed

For `<markdown-area>\n\n</markdown-area>`, `value` is `"\n"` with `md-input`
defined first and `""` with the child defined first. The inject script uses
three newlines before `hi` and gets `"\n\nhi"` and `"\nhi"`.

## Expected

The same `value` and the same tree in both orders.

## Cause

`markdown-area` 0.0.5 drops one leading newline when it reads its default from
its children. The round trip through `outerHTML` (`src/index.ts:54`) and
`innerHTML` (`src/index.ts:102`) creates a second instance, which drops
another. I inferred this from the values and did not trace it inside
`markdown-area`.

## Fault injection

Script: `.scratch/faults/inject/slotted-component-load-order--markdown-area-newline.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/slotted-component-load-order--markdown-area-newline.ts
```

```ts
import path from 'node:path'
import {
    ChaosServer, REPO_ROOT, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * `markdown-area` loses a leading newline when it is defined first.
 *
 * Injected: the arrival order of two independently fetched scripts.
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
    const child = await buildSut({
        entry: path.join(
            REPO_ROOT,
            'test/chaos/load-timing/markdown-area.entry.ts'
        )
    })

    // Two scripts, each parked until the test releases it.
    const load = async (order:string[]) => {
        const scope = server.scope()
        const sut = await (await fetch(server.url('/sut.js'))).text()
        const type = 'text/javascript'
        scope.route('/sut.js', { type, body: sut, before: 'md-input' })
        scope.route('/child.js', { type, body: child, before: 'markdown-area' })
        const url = scope.route('/index.html', {
            body: doc({
                head: '<script>import("./sut.js")</script>' +
                    '<script>import("./child.js")</script>',
                body: '<md-input>' +
                    '<markdown-area>\n\n\nhi</markdown-area>' +
                    '</md-input>'
            })
        })
        const page = await context.newPage()
        page.setDefaultTimeout(120_000)
        await page.goto(url, { waitUntil: 'commit' })
        await page.waitForFunction(() => {
            return document.readyState !== 'loading' &&
                !!document.querySelector('md-input')
        }, null, POLL)
        for (const name of order) {
            scope.gate(name).open()
            await page.waitForFunction(name => {
                return !!customElements.get(name)
            }, name, POLL)
        }
        return page.evaluate(() => {
            const el = document.querySelector('markdown-area') as any
            return el.value as string
        })
    }
    const hostFirst = await load(['md-input', 'markdown-area'])
    const childFirst = await load(['markdown-area', 'md-input'])
    console.log('value, md-input first:', JSON.stringify(hostFirst))
    console.log('value, child first:   ', JSON.stringify(childFirst))
    broken = hostFirst !== childFirst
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

- `slotted-component-load-order-markdown-area-solid` steps around leading
  newlines and passes.
- `markdown-area` is a declared dependency that `src/` does not import yet.
