# A click is lost when the script arrives between press and release

- **Property:** `wild-env-click-straddles-definition` -- pressing on a slotted link, button or label and releasing on it activates it, whenever the component is defined
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Low, the window is as short as a click and the reader can click again, but nothing reports the loss
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-click-straddles-definition`

## Repro

```sh
CHAOS_REPRO='wild-env-click-straddles-definition=AXicY2MAAi5GBjjFyMgAglAxAAM2ACw=' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXicY2MAAi5GBjjFyMgAglAxAAM2ACw=`

Trace: `.scratch/faults/traces/wild-env-click-straddles-definition.hegel.txt`

## Minimal counterexample

```js
const control_1 = "<a id=\"spot\" href=\"#went\">go</a>";
const order_1 = "state-first";
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

The mouse goes down on a link, the component is defined, the mouse goes up on the same link. In the `<div>` the link gets one click and the hash becomes `#went`. In `<md-input>` the link gets no click and the hash stays empty.

```text
Error: clicks: div {"landed":1,"hash":"#went"}, md-input {"landed":0,"hash":""}
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The press and the release then land on different nodes. A browser sends `click` to their nearest common ancestor, which is not the link.

## Fault injection

Script: `.scratch/faults/inject/wild-env-click-straddles-definition.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-click-straddles-definition.ts
```

```ts
/**
 * Lets the component script arrive while the mouse button is down on
 * a link inside the element.
 *
 * Run: node .scratch/faults/inject/wild-env-click-straddles-definition.ts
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
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<a id="spot" href="#went">go</a>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.hover('#spot')
        await page.mouse.down()
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        await page.hover('#spot')
        await page.mouse.up()
        seen[tag] = await page.evaluate(() => location.hash)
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

Needs visible content before definition, so the optional stylesheet must be missing.

`wild-env-settled-page-state` passes: once the element is defined and the page has settled, writing `example` disturbs none of this. The loss needs a script that arrives after the page is in use, which any `async` or slow module script can cause.
