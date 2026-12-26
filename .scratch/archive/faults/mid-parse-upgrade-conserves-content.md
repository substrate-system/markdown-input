# An upgrade while a child is still being parsed destroys the rest of that child

- **Property:** `mid-parse-upgrade-conserves-content` -- every authored element child, with all its text, is in the document after load, however the response was chunked
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, silent and permanent loss of authored text
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing.test.ts`
- **Test id:** `mid-parse-upgrade-conserves-content`

## Repro

```sh
CHAOS_REPRO='mid-parse-upgrade-conserves-content=AXic42BgYGBkZOBiZAABFIoRCFFEeAEG4ABR' node --test test/chaos/load-timing.test.ts
```

## Hegel blob

`AXic42BgYGBkZOBiZAABFIoRCFFEeAEG4ABR`

Trace: `.scratch/faults/traces/mid-parse-upgrade-conserves-content.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [{ sep: "", node: { tag: "i", pad: "", kids: [] } }];
const form_1 = "import";
const split_1 = 163;
```

`split` is the byte offset in the served document at which the response was
parked.

## Observed

The response was parked inside `<i>`, after its start tag, and the component
was defined there. The rest of the child never appears in the document. The
list holds an empty `<i></i>`, the token `[t0]` is nowhere, and no page error
was recorded.

## Expected

Every token placed in an element child is in the body text once the response
has finished. The catalog entry requires it: a script that arrives early must
not remove text from the page.

## Cause

`connectedCallback` reads `this.children` once, at whatever moment it runs
(`src/index.ts:52-56`), and `render` replaces the subtree through
`innerHTML` (`src/index.ts:102`).
The parser still holds the original child open. `innerHTML` detaches that
node and inserts a copy made from the half-built markup. The parser keeps
appending to the detached original.

## Fault injection

Script: `.scratch/faults/inject/mid-parse-upgrade-conserves-content.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/mid-parse-upgrade-conserves-content.ts
```

```ts
import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * An upgrade while a child is open destroys the rest of it.
 *
 * Injected: the response is parked inside the `<pre>` child until the
 * component is defined.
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
        splitAt: [html.indexOf('second')],
        pause: ['html']
    })
    const page = await context.newPage()
    page.setDefaultTimeout(120_000)
    await page.goto(url, { waitUntil: 'commit' })
    await scope.gate('html').arrived
    await page.waitForSelector('md-input > pre', { state: 'attached' })
    scope.gate('script').open()
    await page.waitForFunction(() => {
        return !!customElements.get('md-input')
    }, null, POLL)
    scope.gate('html').open()
    await page.waitForSelector('#sentinel', { state: 'attached' })
    const seen = await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        return {
            html: host.outerHTML,
            kept: document.body.textContent!.includes('second')
        }
    })
    console.log(seen.html)
    console.log('"second" is in the document:', seen.kept)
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

- `mid-parse-upgrade-conserves-content-no-open-child` passes: with the split
  anywhere else in the element, no text is destroyed.
- Not run in Firefox.
- Question for the owner: is defining `md-input` before or during parsing a
  supported deployment? The README shows a deferred module script but
  restricts neither placement nor `async`. If only deferred loading is
  supported, this becomes a documentation gap.
