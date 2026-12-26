import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { buildDemo, serveDemo } from '../../../test/chaos/host-env/demo.ts'

// Inject: `localStorage.setItem` throws, as it does when the quota is
// used up. Reading still works, and the script arrives intact.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const demo = await buildDemo('deployed')
    serveDemo(server, demo)
    const page = await (await newContext(browser)).newPage()
    await page.addInitScript(() => {
        Storage.prototype.setItem = () => {
            throw new DOMException('injected', 'QuotaExceededError')
        }
    })
    await page.clock.install()
    await page.goto(server.url(demo.page))
    await page.clock.runFor(5000)
    const seen = await page.evaluate(() => {
        const chaos = (window as any).__chaos
        return {
            hidden: document.documentElement.classList
                .contains('reduce-fouce'),
            rendered: chaos.rendered(document.querySelector('md-input')),
            errors: chaos.errors
        }
    })
    console.log(seen)
    process.exitCode = seen.hidden ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
