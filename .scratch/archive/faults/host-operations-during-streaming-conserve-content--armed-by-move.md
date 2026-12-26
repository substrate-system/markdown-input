# One move while the page streams makes a later move delete the children that followed

- **Property:** `host-operations-during-streaming-conserve-content` -- every authored element child, with all its text, is still inside the element after host operations ran while it was being parsed
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, the loss appears at an unrelated move long after its cause
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/load-timing-host-ops.test.ts`
- **Test id:** `host-operations-during-streaming-conserve-content-between`

## Repro

```sh
CHAOS_REPRO='host-operations-during-streaming-conserve-content-between=AXicVYqhDQAACMNai+D/cwFDYBNbmiaghEze2H0kVpRzCxCZAHA=' node --test test/chaos/load-timing-host-ops.test.ts
```

## Hegel blob

`AXicVYqhDQAACMNai+D/cwFDYBNbmiaghEze2H0kVpRzCxCZAHA=`

Trace: `.scratch/faults/traces/host-operations-during-streaming-conserve-content-between.hegel.txt`

## Minimal counterexample

```ts
const children_1 = [{ sep: "", node: { tag: "i", pad: "", kids: [] } }];
const form_1 = "import";
const split_1 = 160;
const post_1 = ["move"];
const late_1 = ["move"];
```

`split` is the byte offset in the served document at which the response was
parked.

## Observed

The component was defined before its tag, and the element was moved while the
response was parked with no child open. Nothing is lost at load. The next
move, after the response had finished, removes the children that arrived
after the first one. In the shrunk case the first move happens right after
the start tag, so the only authored child is lost.

## Expected

The element still holds every authored child after any number of moves.
Without the move during streaming, moves after load lose nothing
(`...-late` passes).

## Cause

The first connect finds no children, so `#slotted` stays empty. The move
during streaming fills it with what is there at that moment
(`src/index.ts:52-56`): the rendered template and the children parsed so far.
From then on the guard at `src/index.ts:52` skips capture, and each connect
renders from that snapshot.

## Fault injection

Script: `.scratch/faults/inject/host-operations-during-streaming-conserve-content--armed-by-move.ts`. It exits 1 when the fault
reproduces, 0 when it does not, and 2 when the script itself failed.

```sh
node .scratch/faults/inject/host-operations-during-streaming-conserve-content--armed-by-move.ts
```

```ts
import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * A move during streaming arms a loss at the next move.
 *
 * Injected: the component is defined before its tag, the response is
 * parked between two children and the host is moved there. It is moved
 * again after the response has finished.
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
        splitAt: [html.indexOf('<md-input>'), html.indexOf('<b>two')],
        pause: ['html', 'child']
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
    await scope.gate('child').arrived
    await page.waitForSelector('md-input > i', { state: 'attached' })
    const move = () => page.evaluate(() => {
        const host = document.querySelector('md-input')!
        document.getElementById('other')!.append(host)
        return host.textContent!.includes('two')
    })
    await move()
    scope.gate('child').open()
    await page.waitForSelector('#sentinel', { state: 'attached' })
    const loaded = await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        return host.textContent!.includes('two')
    })
    const kept = await move()
    console.log('"two" after load:', loaded, '-- after a later move:', kept)
    broken = loaded && !kept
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

- `definition-timing-confluence--partial-capture.md` reaches the same kind of
  stale snapshot through the definition.
- Question for the owner: is moving an element before it is fully parsed a
  supported host operation?
- Question for the owner: is defining `md-input` before or during parsing a
  supported deployment? The README shows a deferred module script but
  restricts neither placement nor `async`. If only deferred loading is
  supported, this becomes a documentation gap.
