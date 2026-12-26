import {
    ChaosServer, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a document without storage access, made by the browser
// itself. A sandboxed frame has an opaque origin, so reading
// `localStorage` throws. The bundle is inline because a module request
// from that frame would be blocked by CORS.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const sut = (await buildSut({ format: 'iife' }))
        .replaceAll('</script', '<\\/script')
    server.route('/framed.html', {
        body: doc({
            body: '<md-input><em>authored</em></md-input>' +
                `<script>${sut}</script>`
        })
    })
    server.route('/host.html', {
        body: doc({
            body: '<iframe sandbox="allow-scripts" ' +
                'src="/framed.html"></iframe>'
        })
    })
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/host.html'))
    const frame = page.frames()[1]
    const seen = await frame.evaluate(() => {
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
