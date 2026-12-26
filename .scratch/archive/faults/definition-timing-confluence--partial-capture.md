# A definition between two children lists only the children parsed so far

- **Property:** `definition-timing-confluence` -- for fixed markup, the DOM under `<md-input>` after load is the same whenever the definition ran
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, a later move deletes the unlisted children for good
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing.test.ts`
- **Test id:** `definition-timing-confluence-between-children`

## Repro

```sh
CHAOS_REPRO='definition-timing-confluence-between-children=AXicfYkxCgAACIR0Dfr/d6OxhnMRtAGlZDkyjFcGEPUAbQ==' node --test test/chaos/load-timing.test.ts
```

## Hegel blob

`AXicfYkxCgAACIR0Dfr/d6OxhnMRtAGlZDkyjFcGEPUAbQ==`

Trace: `.scratch/faults/traces/definition-timing-confluence-between-children.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [
    { sep: "", node: { tag: "i", pad: "", kids: [] } },
    { sep: "", node: { tag: "i", pad: "", kids: [] } },
];
const form_1 = "import";
const split_1 = 171;
```

`split` is the byte offset in the served document at which the response was
parked.

## Observed

The response was parked between two complete children until the component was
defined. The first child is in an `<li>`, the second is outside the
template. The inject script then moves the element once, and the second child
is gone from the element.

## Expected

The same tree as with the deferred module form, with both children listed,
and no content lost on a move.

## Cause

`connectedCallback` reads `this.children` once, at whatever moment it runs
(`src/index.ts:52-56`), and `render` replaces the subtree through
`innerHTML` (`src/index.ts:102`).
The capture holds a prefix of the children. `#slotted` is then no longer
empty, so the guard at `src/index.ts:52` skips every later capture. The next
connect renders from that prefix and overwrites the rest.

## Fault injection

Script: `.scratch/faults/inject/definition-timing-confluence--partial-capture.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/definition-timing-confluence--partial-capture.ts
```

```ts
import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * A definition between two children lists only the first.
 *
 * Injected: the response is parked between two complete children until
 * the component is defined. The host is then moved once.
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
            '<md-input><i>one</i><b>two</b></md-input>' +
            '<i id="sentinel"></i>'
    })
    const url = scope.route('/index.html', {
        body: html,
        splitAt: [html.indexOf('<b>two')],
        pause: ['html']
    })
    const page = await context.newPage()
    page.setDefaultTimeout(120_000)
    await page.goto(url, { waitUntil: 'commit' })
    await scope.gate('html').arrived
    await page.waitForSelector('md-input > i', { state: 'attached' })
    scope.gate('script').open()
    await page.waitForFunction(() => {
        return !!customElements.get('md-input')
    }, null, POLL)
    scope.gate('html').open()
    await page.waitForSelector('#sentinel', { state: 'attached' })
    const seen = await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        const listed = host.querySelectorAll('li > i, li > b').length
        const html = host.outerHTML
        document.getElementById('other')!.append(host)
        return { listed, html, moved: host.textContent!.includes('two') }
    })
    console.log(seen.html)
    console.log('authored children: 2, in the list:', seen.listed)
    console.log('second child survives a later move:', seen.moved)
    broken = seen.listed !== 2 || !seen.moved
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

- `host-operations-during-streaming-conserve-content-upgraded` checks the loss
  after a move, and also fails.

  ```sh
  CHAOS_REPRO='host-operations-during-streaming-conserve-content-upgraded=AXicfYqhEQAACISg2tx/Wc9o8CkEaEApWY4M4V9lABhFAIA=' node --test test/chaos/load-timing-host-ops.test.ts
  ```
- The stale snapshot is the mechanism of
  `post-capture-changes-survive-rerender`. Here the parser adds the later
  children, not the host.
- Question for the owner: is defining `md-input` before or during parsing a
  supported deployment? The README shows a deferred module script but
  restricts neither placement nor `async`. If only deferred loading is
  supported, this becomes a documentation gap.
