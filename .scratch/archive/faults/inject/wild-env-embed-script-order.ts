/**
 * Delivers the component script before an embed script that sits
 * inside the element, so the embed runs after definition.
 *
 * Run: node .scratch/faults/inject/wild-env-embed-script-order.ts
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
        scope.route('/embed.js', {
            type: 'text/javascript',
            before: 'embed',
            body: 'const out = document.createElement("b");' +
                'out.id = "embedded";' +
                'document.currentScript.after(out)'
        })
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<script async src="./embed.js"></script>' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await scope.gate('embed').arrived
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        scope.gate('embed').open()
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            return document.querySelectorAll('#embedded').length
        })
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
