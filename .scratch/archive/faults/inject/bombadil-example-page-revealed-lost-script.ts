import { launch } from '../../../test/chaos/harness/index.ts'
import { startPages } from '../../../test/chaos/bombadil/serve.ts'

/**
 * Fault: the connection is reset for the example page's only script,
 * after the HTML has arrived. Exits 1 when the page is still hidden
 * well after the two seconds its own timeout promises.
 */
const WAIT_MS = 8_000

const server = await startPages()
const browser = await launch()
try {
    const page = await browser.newPage()
    const revealed = async (path:string) => {
        await page.goto(server.url(path))
        return page.waitForFunction(() => {
            return !document.documentElement.classList
                .contains('reduce-fouce')
        }, null, { timeout: WAIT_MS }).then(() => true, () => false)
    }
    const normal = await revealed('/example/')
    const lost = await revealed('/example-lost/')
    console.log(`script delivered: revealed=${normal}`)
    console.log(`script lost: revealed=${lost} after ${WAIT_MS} ms`)
    process.exitCode = normal && !lost ? 1 : 0
} finally {
    await browser.close()
    await server.close()
}
