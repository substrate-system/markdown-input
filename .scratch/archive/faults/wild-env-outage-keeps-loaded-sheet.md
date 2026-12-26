# A slotted stylesheet that had loaded is lost if the server fails before the script arrives

- **Property:** `wild-env-outage-keeps-loaded-sheet` -- a slotted stylesheet that has loaded stays applied when its server fails afterwards
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, the rules disappear from the whole page, but a slotted `<link>` is an unusual child
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-outage-keeps-loaded-sheet`

## Repro

```sh
CHAOS_REPRO='wild-env-outage-keeps-loaded-sheet=AXicY2cAAi5GIMEIoWA8RgYQhIoBAAUTADk=' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXicY2cAAi5GIMEIoWA8RgYQhIoBAAUTADk=`

Trace: `.scratch/faults/traces/wild-env-outage-keeps-loaded-sheet.hegel.txt`

## Minimal counterexample

```js
const kind_1 = "sheet";
const outage_1 = { status: 503, body: "" };
const order_1 = "state-first";
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

A `<link rel="stylesheet">` inside the element loads. Its server then starts to fail, and the component script arrives. The sheet still has its rule in the `<div>` and has none in `<md-input>`.

```text
Error: sheet is loaded: div true, md-input false
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The new `<link>` requests the sheet again, and removing the old one took its rules with it.

## Fault injection

Script: `.scratch/faults/inject/wild-env-outage-keeps-loaded-sheet.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-outage-keeps-loaded-sheet.ts
```

```ts
/**
 * Takes the server down for a slotted stylesheet after it has loaded
 * and before the component script arrives.
 *
 * Run: node .scratch/faults/inject/wild-env-outage-keeps-loaded-sheet.ts
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
import {
    buildSut,
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
const seen:Record<string, unknown> = {}
try {
    const context = await newContext(browser)
    for (const tag of ['div', 'md-input']) {
        const scope = server.scope()
        const page = await context.newPage()
        // The component script waits at a gate until the test opens it.
        scope.route('/sut.js', {
            type: 'text/javascript',
            body: await buildSut(),
            before: 'script'
        })
        scope.route('/res', { type: 'text/css', body: 'u { top: 1px }' })
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<link id="spot" rel="stylesheet" href="./res">' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.waitForFunction(() => {
            return !!(document.getElementById('spot') as any).sheet
        })
        scope.route('/res', { fault: 'reset' })
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            try {
                const link = document.getElementById('spot')
                return (link as HTMLLinkElement).sheet!.cssRules.length
            } catch {
                return null  // the sheet did not load
            }
        })
        await page.close()
        scope.dispose()
    }
} finally {
    await browser.close()
    await server.close()
}

console.log(seen)
const broken = JSON.stringify(seen.div) !== JSON.stringify(seen['md-input'])
console.log(broken ? 'REPRODUCED' : 'not reproduced')
process.exitCode = broken ? 1 : 0
```

## Notes

Found by a sibling property that leaves frames out because of `wild-env-outage-keeps-loaded-children`. The two share a root cause and one decision settles both.

`wild-env-settled-page-state` passes: once the element is defined and the page has settled, writing `example` disturbs none of this. The loss needs a script that arrives after the page is in use, which any `async` or slow module script can cause.
