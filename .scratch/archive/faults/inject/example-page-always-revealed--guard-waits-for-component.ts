import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: the component's script never finishes arriving. The page has
// the guard from the README in a module after it, then before it. The
// clock of the page is virtual, so five seconds pass at once.
const GUARD = `<script type="module">
window.__guard = true
await Promise.race([
    Promise.allSettled([customElements.whenDefined('md-input')]),
    new Promise(resolve => { setTimeout(resolve, 2000) })
])
document.documentElement.classList.remove('reduce-fouce')
</script>`
const SUT = '<script type="module" src="/stuck.js"></script>'

const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/stuck.js', { type: 'text/javascript', fault: 'hang' })
    const context = await newContext(browser)
    const visit = async (head:string, guardRuns:boolean) => {
        server.route('/page.html', {
            body: doc({ head, body: '<md-input></md-input>' })
                .replace('<html>', '<html class="reduce-fouce">')
        })
        const page = await context.newPage()
        await page.clock.install()
        const asked = page.waitForRequest(server.url('/stuck.js'))
        await page.goto(server.url('/page.html'), { waitUntil: 'commit' })
        await asked
        await page.waitForFunction(guardRuns => guardRuns ?
            '__guard' in window :
            document.readyState !== 'loading',
        guardRuns, { polling: 20 })
        await page.clock.runFor(5000)
        const seen = await page.evaluate(() => ({
            guardRan: '__guard' in window,
            hidden: document.documentElement.classList
                .contains('reduce-fouce')
        }))
        await page.close()
        return seen
    }
    console.log('guard first:', await visit(GUARD + SUT, true))
    const seen = await visit(SUT + GUARD, false)
    console.log('guard after the component:', seen)
    process.exitCode = seen.hidden ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
