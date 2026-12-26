# A frame that had loaded goes blank if the server fails before the script arrives

- **Property:** `wild-env-outage-keeps-loaded-children` -- a child resource that has loaded stays loaded when its server fails afterwards
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** High, content already on the page is replaced by an error page, with no way back except a reload
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-outage-keeps-loaded-children`

## Repro

```sh
CHAOS_REPRO='wild-env-outage-keeps-loaded-children=AXicY2cAAi5GIMEIoWA8RgYQhIoBAAUTADk=' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXicY2cAAi5GIMEIoWA8RgYQhIoBAAUTADk=`

Trace: `.scratch/faults/traces/wild-env-outage-keeps-loaded-children.hegel.txt`

## Minimal counterexample

```js
const kind_1 = "frame";
const outage_1 = { status: 503, body: "" };
const order_1 = "state-first";
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

An `<iframe>` inside the element loads. Its server then starts to fail, and the component script arrives. The `<div>` still shows the frame's document. The frame in `<md-input>` has been requested again and holds the failure instead.

```text
Error: frame is loaded: div true, md-input false
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The new `<iframe>` starts a fresh request, and the document held by the old one is gone.

## Fault injection

Script: `.scratch/faults/inject/wild-env-outage-keeps-loaded-children.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-outage-keeps-loaded-children.ts
```

```ts
/**
 * Takes the server down for a child frame after the frame has loaded
 * and before the component script arrives.
 *
 * Run: node .scratch/faults/inject/wild-env-outage-keeps-loaded-children.ts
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
        scope.route('/res', { body: '<b id="inside">x</b>' })
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<iframe id="spot" src="./res"></iframe>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.frameLocator('#spot').locator('#inside').waitFor()
        scope.route('/res', { fault: 'reset' })
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            const el = document.getElementById('spot') as HTMLIFrameElement
            return !!el.contentDocument?.getElementById('inside')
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

Same root cause as the catalog's `slotted-child-activates-once`, which counts the repeated request. This is what the repeat costs when the network is not healthy. The property also draws images, which survived in every run seen, and stylesheets, which are reported in `wild-env-outage-keeps-loaded-sheet`.

`wild-env-settled-page-state` passes: once the element is defined and the page has settled, writing `example` disturbs none of this. The loss needs a script that arrives after the page is in use, which any `async` or slow module script can cause.
