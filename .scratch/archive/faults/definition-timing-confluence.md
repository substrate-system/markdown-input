# A definition that arrives before the tag leaves every child outside the list

- **Property:** `definition-timing-confluence` -- for fixed markup, the DOM under `<md-input>` after load is the same whenever the definition ran
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, the same markup gives a different DOM depending on script arrival
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing.test.ts`
- **Test id:** `definition-timing-confluence`

## Repro

```sh
CHAOS_REPRO='definition-timing-confluence=AXicVYqxCQAADIN0zf8HlxY6JBkEMYAS2RW8l/twAAnXAFM=' node --test test/chaos/load-timing.test.ts
```

## Hegel blob

`AXicVYqxCQAADIN0zf8HlxY6JBkEMYAS2RW8l/twAAnXAFM=`

Trace: `.scratch/faults/traces/definition-timing-confluence.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [{ sep: "", node: { tag: "i", pad: "", kids: [] } }];
const example_1 = null;
const form_1 = "import";
const define_1 = "split";
const split_1 = 150;
```

`split` is the byte offset in the served document at which the response was
parked.

## Observed

The response was parked just before `<md-input>` until the component was
defined. The list stays empty and the child sits after the template:
`<div>...<ul></ul></div><i>[t0]</i>`. With the deferred module the child is
inside an `<li>`.

## Expected

The same tree as with the deferred module form that the README shows. That
form is a fixed baseline here, not a claim that its output is right. The
comment at `src/index.ts:49-51` expects the authored children to be there in
`connectedCallback`.

## Cause

`connectedCallback` reads `this.children` once, at whatever moment it runs
(`src/index.ts:52-56`), and `render` replaces the subtree through
`innerHTML` (`src/index.ts:102`).
The HTML parser runs `connectedCallback` at the start tag, when there are no
children yet, and appends them after the rendered template. Nothing captures
them later.

## Fault injection

Script: `.scratch/faults/inject/definition-timing-confluence.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/definition-timing-confluence.ts
```

```ts
import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * A definition before the tag leaves every child outside the list.
 *
 * Injected: the response is parked just before `<md-input>` until the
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
            '<md-input><i>one</i></md-input>' +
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
            listed: host.querySelectorAll('li > i').length
        }
    })
    console.log(seen.html)
    console.log('authored children: 1, in the list:', seen.listed)
    broken = seen.listed !== 1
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

- `definition-timing-confluence-prerendered` serves the component's own
  rendered output again, as a saved or server-rendered page would. Defined
  before the tag, the page holds two templates side by side. Defined after
  parsing, the old template is nested in the new one. Same cause.

  ```sh
  CHAOS_REPRO='definition-timing-confluence-prerendered=AAIAAAABAAAKAQAAAAA=' node --test test/chaos/load-timing.test.ts
  ```
- `definition-timing-confluence-after-parse` passes: once parsing is over,
  neither the load form nor the chunking changes the result.
- `wild-dom` reports the same result from `document.write` of a whole
  `<md-input>` after the definition, with no split. I did not run that.
- Related: `definition-timing-confluence--partial-capture.md` and
  `mid-parse-upgrade-conserves-content.md`.
- Question for the owner: is defining `md-input` before or during parsing a
  supported deployment? The README shows a deferred module script but
  restricts neither placement nor `async`. If only deferred loading is
  supported, this becomes a documentation gap.
