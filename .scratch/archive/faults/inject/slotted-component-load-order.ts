import { ChaosServer, doc, launch, newContext } from
    '../../../test/chaos/harness/index.ts'

/**
 * A self-rendering child renders twice when it is defined first.
 *
 * Injected: the arrival order of two independently fetched scripts.
 *
 * Run this file with `node`, from anywhere.
 * Exit 1 when the fault reproduces, 0 when it does not, 2 when the
 * script itself failed.
 */

// WebKit may stop animation frames, the default way to poll, while a
// document is parked.
const POLL = { polling: 20 }

const server = await ChaosServer.start()
const browser = await launch()
let broken = false
let crashed = false
try {
    const context = await newContext(browser)
    const child = `customElements.define('x-appender',
        class extends HTMLElement {
            connectedCallback () {
                this.append(document.createElement('button'))
            }
        })`

    // Two scripts, each parked until the test releases it.
    const load = async (order:string[]) => {
        const scope = server.scope()
        const sut = await (await fetch(server.url('/sut.js'))).text()
        const type = 'text/javascript'
        scope.route('/sut.js', { type, body: sut, before: 'md-input' })
        scope.route('/child.js', { type, body: child, before: 'x-appender' })
        const url = scope.route('/index.html', {
            body: doc({
                head: '<script>import("./sut.js")</script>' +
                    '<script>import("./child.js")</script>',
                body: '<md-input>' +
                    '<x-appender></x-appender>' +
                    '</md-input>'
            })
        })
        const page = await context.newPage()
        page.setDefaultTimeout(120_000)
        await page.goto(url, { waitUntil: 'commit' })
        await page.waitForFunction(() => {
            return document.readyState !== 'loading' &&
                !!document.querySelector('md-input')
        }, null, POLL)
        for (const name of order) {
            scope.gate(name).open()
            await page.waitForFunction(name => {
                return !!customElements.get(name)
            }, name, POLL)
        }
        return page.evaluate(() => {
            return document.querySelectorAll('x-appender button').length
        })
    }
    const hostFirst = await load(['md-input', 'x-appender'])
    const childFirst = await load(['x-appender', 'md-input'])
    console.log('buttons, md-input first:', JSON.stringify(hostFirst))
    console.log('buttons, child first:   ', JSON.stringify(childFirst))
    broken = hostFirst !== childFirst
} catch (err) {
    crashed = true
    console.error(err)
} finally {
    await browser.close()
    await server.close()
}
if (!crashed) console.log(broken ? 'FAULT REPRODUCED' : 'no fault')
process.exitCode = crashed ? 2 : broken ? 1 : 0
