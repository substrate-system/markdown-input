import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { definedPage, installHost } from '../../../test/chaos/host-env/page.ts'

// Inject: `DEBUG` holds an invalid pattern while the element is
// removed, and is cleared again afterwards. `__host.live` counts live
// observers through a wrapper around the MutationObserver constructor.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const context = await newContext(browser)
    await installHost(context)
    const page = await definedPage(context, server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        const live = (window as any).__host.live
        const el = document.createElement('md-input')
        document.body.append(el)
        localStorage.setItem('DEBUG', '(')
        el.remove()
        const duringFault = live(el)
        localStorage.removeItem('DEBUG')
        document.body.append(el)
        el.remove()
        return { duringFault, afterCleanCycle: live(el) }
    })
    console.log('live observers while detached:', seen)
    process.exitCode = seen.duringFault > 0 ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
