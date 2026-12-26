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
