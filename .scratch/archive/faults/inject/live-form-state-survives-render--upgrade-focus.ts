/**
 * Fault: the `md-input` script lands while a slotted control has
 * keyboard focus. The user keeps typing.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: focus was lost, and the rest of the text went nowhere.
 */
import {
    ChaosServer, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/late.js', {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut(),
        before: 'script'
    })
    server.route('/index.html', {
        body: doc({
            head: '<script type="module" async src="/late.js"></script>',
            body: '<md-input><textarea id="t"></textarea></md-input>'
        })
    })

    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/index.html'), {
        waitUntil: 'domcontentloaded'
    })
    await server.gate('script').arrived
    await page.locator('#t').click()
    const active = () => page.evaluate(() => document.activeElement?.id)
    const before = await active()
    server.gate('script').open()
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ))
    const after = await active()
    await page.keyboard.type('typed')
    const value = await page.locator('#t').inputValue()
    console.log({ before, after, typedAfterwards: value })
    process.exitCode = after === before ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
