# The output of an embed script is lost when it runs after definition

- **Property:** `wild-env-embed-script-order` -- a slotted third party script that inserts its output next to its own tag works whichever of the two scripts arrives first
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, the embed is missing on some loads and present on others, depending on the network
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-embed-script-order`

## Repro

```sh
CHAOS_REPRO='wild-env-embed-script-order=AXicY2MAAi5GBgTFCIZQDgADKAAr' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXicY2MAAi5GBgTFCIZQDgADKAAr`

Trace: `.scratch/faults/traces/wild-env-embed-script-order.hegel.txt`

## Minimal counterexample

```js
const insert_1 = "me.after(out)";
const order_1 = "define-first";
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

The element holds an `async` embed script. When the embed arrives after the component, its output is on the page once in the `<div>` and not at all in `<md-input>`. When the embed arrives first, both have it.

```text
Error: embedded nodes: div 1, md-input 0
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The browser still runs the original script, but `document.currentScript` is now detached, so `after` and `before` do nothing. An embed that uses `parentNode.appendChild` throws, because `parentNode` is `null` (seen in a probe). The copy in the new markup is inert, since scripts parsed through `innerHTML` never run.

## Fault injection

Script: `.scratch/faults/inject/wild-env-embed-script-order.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-embed-script-order.ts
```

```ts
/**
 * Delivers the component script before an embed script that sits
 * inside the element, so the embed runs after definition.
 *
 * Run: node .scratch/faults/inject/wild-env-embed-script-order.ts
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
        scope.route('/embed.js', {
            type: 'text/javascript',
            before: 'embed',
            body: 'const out = document.createElement("b");' +
                'out.id = "embedded";' +
                'document.currentScript.after(out)'
        })
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<script async src="./embed.js"></script>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await scope.gate('embed').arrived
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        scope.gate('embed').open()
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            return document.querySelectorAll('#embedded').length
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

Whether scripts are supported as slotted children is an open question for the owner. The catalog asks the same about active children under `slotted-child-activates-once`.
