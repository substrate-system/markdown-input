import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a response header that enforces Trusted Types.
const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/tt.html', {
        headers: {
            'content-security-policy': "require-trusted-types-for 'script'"
        },
        body: doc({
            head: '<script type="module" src="/sut.js"></script>',
            body: '<md-input><em>authored</em></md-input>'
        })
    })
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/tt.html'))
    const seen = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        // Violation events are queued as tasks.
        await new Promise(resolve => setTimeout(resolve, 0))
        const el = document.querySelector('md-input')!
        const chaos = (window as any).__chaos
        return {
            defined: el.matches(':defined'),
            rendered: chaos.rendered(el),
            html: el.outerHTML,
            errors: chaos.errors
        }
    })
    console.log(seen)
    process.exitCode = seen.defined && !seen.rendered ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
