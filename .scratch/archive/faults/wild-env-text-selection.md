# Text the reader selected inside `<md-input>` is deselected when the script arrives

- **Property:** `wild-env-text-selection` -- a text selection inside the element is unchanged by definition
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Low, the reader has to select again, and only sees the text early if the optional stylesheet is not linked
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-text-selection`

## Repro

```sh
CHAOS_REPRO='wild-env-text-selection=AXic42BgYGBhBBIGQMzABWJBKUYoxcgAglApAA15AG8=' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXic42BgYGBhBBIGQMzABWJBKUYoxcgAglApAA15AG8=`

Trace: `.scratch/faults/traces/wild-env-text-selection.hegel.txt`

## Minimal counterexample

```js
const text_1 = "0";
const start_1 = 0;
const end_1 = 1;
const order_1 = "state-first";
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

With one character selected in a paragraph, `getSelection().toString()` is that character in the `<div>` and the empty string in `<md-input>` after definition.

```text
Error: selected text: div "0", md-input ""
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The selection range pointed into the old text node, so it collapses when that node is removed.

## Fault injection

Script: `.scratch/faults/inject/wild-env-text-selection.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-text-selection.ts
```

```ts
/**
 * Delays the component script until the reader has selected text
 * inside the element.
 *
 * Run: node .scratch/faults/inject/wild-env-text-selection.ts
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
                    '<p id="spot">some words</p>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.dblclick('#spot')
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => getSelection()!.toString())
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

With `src/index.css` linked the content is hidden until definition, so it cannot be selected by mouse. The reviewer's note about writing an unchanged `example` (owned by `wild-dom`) is another way to lose a selection.

`wild-env-settled-page-state` passes: once the element is defined and the page has settled, writing `example` disturbs none of this. The loss needs a script that arrives after the page is in use, which any `async` or slow module script can cause.
