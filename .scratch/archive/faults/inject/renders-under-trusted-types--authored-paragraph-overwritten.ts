import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a response header that enforces Trusted Types, so the first
// render fails, and then an ordinary change of `example`.
const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/tt.html', {
        headers: {
            'content-security-policy': "require-trusted-types-for 'script'"
        },
        body: doc({
            head: '<script type="module" src="/sut.js"></script>',
            body: '<md-input><p>authored text</p></md-input>'
        })
    })
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/tt.html'))
    const seen = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        const el = document.querySelector('md-input')!
        const before = el.innerHTML
        el.setAttribute('example', 'new value')
        return { before, after: el.innerHTML }
    })
    console.log(seen)
    process.exitCode = seen.before === seen.after ? 0 : 1
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
