import { launch } from '../../../test/chaos/harness/index.ts'
import { startPages } from '../../../test/chaos/bombadil/serve.ts'

/**
 * Fault: `localStorage.DEBUG` holds an unbalanced parenthesis. Clicks
 * the same buttons that Bombadil found. Exits 1 when moving an element
 * raises an uncaught error with the value and none without it.
 */
const server = await startPages()
const browser = await launch()
try {
    const page = await browser.newPage()
    const errors:string[] = []
    page.on('pageerror', err => errors.push(err.message))
    await page.goto(server.url('/ops.html?authored=1'))
    await page.click('#move')
    const before = errors.length
    await page.click('#debug')
    await page.click('#move')
    const after = errors.length - before
    console.log(`DEBUG unset: ${before} uncaught errors on a move`)
    console.log(`DEBUG='(': ${after} uncaught errors on a move`)
    for (const message of errors) console.log(`  ${message}`)

    await page.reload()
    const rendered = await page.evaluate(() => {
        return !!document.querySelector('main md-input > div > ul')
    })
    console.log(`after a reload: rendered=${rendered}`)
    process.exitCode = before === 0 && after > 0 ? 1 : 0
} finally {
    await browser.close()
    await server.close()
}
