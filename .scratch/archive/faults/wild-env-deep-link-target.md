# A deep link into `<md-input>` loses its target when the script is late

- **Property:** `wild-env-deep-link-target` -- the element named by the URL fragment stays the `:target` of the document when the component is defined
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, `:target` styling and script that reads it stop working, though the scroll position was kept in the runs seen
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-deep-link-target`

## Repro

```sh
CHAOS_REPRO='wild-env-deep-link-target=AXicY2MAAi5GIMHIyACBEC4DAAIdACI=' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXicY2MAAi5GIMHIyACBEC4DAAIdACI=`

Trace: `.scratch/faults/traces/wild-env-deep-link-target.hegel.txt`

## Minimal counterexample

```js
const order_1 = "state-first";
const stylesheet_1 = false;
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

The reader follows `#spot` to a heading inside the element while the script is still loading. After definition `document.querySelector(':target')` is `null` in `<md-input>` and the heading in the `<div>`. An element with that id is still on the page. It is a new node, and the browser does not look the fragment up again.

```text
Error: :target: div "spot", md-input null
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The document's target element is a node reference, so it goes with the old node.

## Fault injection

Script: `.scratch/faults/inject/wild-env-deep-link-target.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-deep-link-target.ts
```

```ts
/**
 * Delays the component script until the reader has followed a deep
 * link to content inside the element.
 *
 * Run: node .scratch/faults/inject/wild-env-deep-link-target.ts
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
                body: '<div style="height:3000px"></div>' +
                    `<${tag}>` +
                    '<h2 id="spot">spot</h2>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.evaluate(() => { location.hash = 'spot' })
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            return document.querySelector(':target')?.id ?? null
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

A blocking module script in the head did not lose the target in a probe, because the element was defined before the fragment was resolved. The stylesheet makes no difference: the property draws it both ways.

`wild-env-settled-page-state` passes: once the element is defined and the page has settled, writing `example` disturbs none of this. The loss needs a script that arrives after the page is in use, which any `async` or slow module script can cause.
