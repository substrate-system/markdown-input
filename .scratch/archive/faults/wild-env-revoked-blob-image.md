# An image shown from an object URL breaks when the script arrives

- **Property:** `wild-env-revoked-blob-image` -- an image that has decoded from a `blob:` URL stays on the page after the URL is revoked and the component is defined
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, the image cannot be recovered, and revoking after load is the usual way to free an object URL
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env-late.test.ts`
- **Test id:** `wild-env-revoked-blob-image`

## Repro

```sh
CHAOS_REPRO='wild-env-revoked-blob-image=AXicY2UAAi5GIMHIyACCEA4DAAHQACA=' node --test test/chaos/wild-env-late.test.ts
```

## Hegel blob

`AXicY2UAAi5GIMHIyACCEA4DAAHQACA=`

Trace: `.scratch/faults/traces/wild-env-revoked-blob-image.hegel.txt`

## Minimal counterexample

```js
const order_1 = "state-first";
const examples_1 = [];
const shape_1 = { before: [], after: [], depth: 0 };
```

## Observed

The page sets a slotted `<img>` to an object URL, waits for it to decode, and revokes the URL. After definition the image has its natural width in the `<div>` and a natural width of 0 in `<md-input>`.

```text
Error: image is loaded: div true, md-input false
```

## Expected

A `<div>` holding the same children, taken through the same steps on the same page, keeps this state. Nothing in the repo promises it for `<md-input>` by name. The evidence is an ordinary expectation, backed by ADR-003, which puts content in the light DOM where the page can treat it as its own: upgrading an element does not undo what the reader or the network has already done to its content.

## Cause

`connectedCallback` serializes each child with `outerHTML` (`src/index.ts:53-55`), then `render` assigns `innerHTML` (`src/index.ts:102`). Every authored node is thrown away and a new one is parsed in its place. The new `<img>` asks for a URL that no longer names anything. The decoded picture belonged to the old node.

## Fault injection

Script: `.scratch/faults/inject/wild-env-revoked-blob-image.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-revoked-blob-image.ts
```

```ts
/**
 * Delays the component script until the page has shown an image from
 * an object URL and revoked the URL.
 *
 * Run: node .scratch/faults/inject/wild-env-revoked-blob-image.ts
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
                    '<img id="spot">' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.evaluate(async () => {
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" ' +
                'width="10" height="10"/>'
            const url = URL.createObjectURL(
                new Blob([svg], { type: 'image/svg+xml' })
            )
            const img = document.getElementById('spot') as HTMLImageElement
            img.src = url
            await img.decode()
            URL.revokeObjectURL(url)
        })
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            const img = document.getElementById('spot') as HTMLImageElement
            return img.naturalWidth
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

Image previews before upload are the common case, and an editor is a likely place for them. No network fault is needed, only a late script.

`wild-env-settled-page-state` passes: once the element is defined and the page has settled, writing `example` disturbs none of this. The loss needs a script that arrives after the page is in use, which any `async` or slow module script can cause.
