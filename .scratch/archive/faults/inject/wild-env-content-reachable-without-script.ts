/**
 * Drops the connection for the component script on a page that links
 * the component stylesheet, then looks for the authored content.
 *
 * Run: node .scratch/faults/inject/wild-env-content-reachable-without-script.ts
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
import {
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
        scope.route('/sut.js', { fault: 'reset' })
        await page.goto(scope.route('/index.html', {
            body: doc({
                head: '<link rel="stylesheet" href="/sut.css">',
                body: `<${tag}><p>text</p><textarea></textarea></${tag}>` +
                    '<script type="module" src="./sut.js"></script>'
            })
        }))
        await page.keyboard.press('Tab')
        seen[tag] = {
            shown: await page.locator('p').isVisible(),
            typable: await page.locator('textarea:focus').count() > 0
        }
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
