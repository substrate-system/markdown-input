import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { definedPage, installHost } from '../../../test/chaos/host-env/page.ts'

// Inject: a slotted custom element that moves its host to the end of
// the body once, when it connects. `__host.live` counts live observers
// through a wrapper around the MutationObserver constructor.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const context = await newContext(browser)
    await installHost(context)
    const page = await definedPage(context, server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        let moves = 1
        customElements.define('x-mover', class extends HTMLElement {
            connectedCallback () {
                const host = this.closest('md-input')
                if (host && moves-- > 0) document.body.append(host)
            }
        })
        const live = (window as any).__host.live
        const el = document.createElement('md-input')
        el.append(document.createElement('x-mover'))
        document.body.append(el)
        const connected = live(el)
        el.remove()
        return { connected, detached: live(el) }
    })
    console.log('live observers:', seen)
    process.exitCode = seen.connected > 1 || seen.detached > 0 ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
