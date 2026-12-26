# A slotted child that moves its host when it connects loses its own content

- **Property:** `host-operations-during-streaming-conserve-content` -- every authored element child, with all its text, is still inside the element after host operations ran while it was being parsed
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, needs a child element that moves its host
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing-host-ops.test.ts`
- **Test id:** `host-operations-during-streaming-conserve-content-mover`

## Repro

```sh
CHAOS_REPRO='host-operations-during-streaming-conserve-content-mover=AAMAAAABAAAKAQAAAAAACgEAAAAA' node --test test/chaos/load-timing-host-ops.test.ts
```

## Hegel blob

`AAMAAAABAAAKAQAAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/host-operations-during-streaming-conserve-content-mover.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [];
const moverAt_1 = 0;
const form_1 = "import";
```

## Observed

`<x-mover>` moves its `md-input` once, from its own `connectedCallback`. Its
text is missing from the element afterwards. Everything from the tag on was
sent in one piece, so no split inside the element is needed.

## Expected

The child keeps its content. The test first runs the same page with
`md-input` never defined, and nothing is lost there.

## Cause

The parser connects a defined custom element at its start tag, before its
content. The move reconnects the host, and `render` (`src/index.ts:102`)
detaches the child that the parser is still filling.

## Fault injection

Script: `.scratch/faults/inject/host-operations-during-streaming-conserve-content--self-moving-child.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/host-operations-during-streaming-conserve-content--self-moving-child.ts
```

```ts
import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * A slotted child that moves its host loses its own content.
 *
 * Injected: a hostile child element that moves its `md-input` once when
 * it connects. The document is sent in one piece after the definition.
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
    const mover = `customElements.define('x-mover',
        class extends HTMLElement {
            connectedCallback () {
                if (window.moved) return
                window.moved = true
                document.getElementById('other')
                    .append(this.closest('md-input'))
            }
        })`
    const scope = server.scope()
    const sut = await (await fetch(server.url('/sut.js'))).text()
    scope.route('/sut.js', {
        type: 'text/javascript',
        body: sut,
        before: 'script'
    })
    const html = doc({
        head: `<script>${mover}</script>` +
            '<script>import("./sut.js")</script>',
        body: '<div id="other"></div>' +
            '<md-input><x-mover>mine</x-mover></md-input>' +
            '<i id="sentinel"></i>'
    })
    const url = scope.route('/index.html', {
        body: html,
        splitAt: [html.indexOf('<md-input>')],
        pause: ['html']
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
    await page.waitForSelector('#sentinel', { state: 'attached' })
    const seen = await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        return {
            html: host.outerHTML,
            kept: host.textContent!.includes('mine')
        }
    })
    console.log(seen.html)
    console.log('"mine" is in the element:', seen.kept)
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

- Same detachment as
  `host-operations-during-streaming-conserve-content.md`, reached without
  a host script that acts at a pause.
