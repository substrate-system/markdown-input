import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * Moving the host while a child is half parsed truncates the child.
 *
 * Injected: the component is defined before its tag, the response is
 * parked inside the `<pre>` child, and the host is moved there.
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
        splitAt: [html.indexOf('<md-input>'), html.indexOf('second')],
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
    await page.waitForFunction(() => {
        const pre = document.querySelector('md-input > pre')
        return pre?.textContent?.includes('first')
    }, null, POLL)
    await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        document.getElementById('other')!.append(host)
    })
    scope.gate('child').open()
    await page.waitForSelector('#sentinel', { state: 'attached' })
    const seen = await page.evaluate(() => {
        const host = document.querySelector('md-input')!
        return {
            html: host.outerHTML,
            kept: host.textContent!.includes('second')
        }
    })
    console.log(seen.html)
    console.log('"second" is in the element:', seen.kept)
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
