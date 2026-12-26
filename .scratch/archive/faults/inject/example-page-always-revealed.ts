import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { buildDemo, serveDemo } from '../../../test/chaos/host-env/demo.ts'

// Inject: the connection for the demo's script is reset. The clock of
// the page is virtual, so five seconds pass at once.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const demo = await buildDemo('deployed')
    const page = await (await newContext(browser)).newPage()
    await page.clock.install()
    const visit = async () => {
        await page.goto(server.url(demo.page))
        await page.clock.runFor(5000)
        return page.evaluate(() => {
            return document.documentElement.classList
                .contains('reduce-fouce')
        })
    }
    serveDemo(server, demo)
    console.log('script delivered, still hidden after 5 s:', await visit())
    server.route(demo.script, { fault: 'reset' })
    const hidden = await visit()
    console.log('script reset, still hidden after 5 s:', hidden)
    process.exitCode = hidden ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
