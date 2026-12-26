/**
 * Lets the component script arrive while the mouse button is down on
 * a link inside the element.
 *
 * Run: node .scratch/faults/inject/wild-env-click-straddles-definition.ts
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
import {
    buildSut,
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
const seen:Record<string, unknown> = {}
try {
    const context = await newContext(browser)
    for (const tag of ['div', 'md-input']) {
        const scope = server.scope()
        const page = await context.newPage()
        // The component script waits at a gate until the test opens it.
        scope.route('/sut.js', {
            type: 'text/javascript',
            body: await buildSut(),
            before: 'script'
        })
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<a id="spot" href="#went">go</a>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.hover('#spot')
        await page.mouse.down()
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        await page.hover('#spot')
        await page.mouse.up()
        seen[tag] = await page.evaluate(() => location.hash)
        await page.close()
        scope.dispose()
    }
} finally {
    await browser.close()
    await server.close()
}

console.log(seen)
const broken = JSON.stringify(seen.div) !== JSON.stringify(seen['md-input'])
console.log(broken ? 'REPRODUCED' : 'not reproduced')
process.exitCode = broken ? 1 : 0
