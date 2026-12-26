import path from 'node:path'
import {
    ChaosServer, REPO_ROOT, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * `markdown-area` loses a leading newline when it is defined first.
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
    const child = await buildSut({
        entry: path.join(
            REPO_ROOT,
            'test/chaos/load-timing/markdown-area.entry.ts'
        )
    })

    // Two scripts, each parked until the test releases it.
    const load = async (order:string[]) => {
        const scope = server.scope()
        const sut = await (await fetch(server.url('/sut.js'))).text()
        const type = 'text/javascript'
        scope.route('/sut.js', { type, body: sut, before: 'md-input' })
        scope.route('/child.js', { type, body: child, before: 'markdown-area' })
        const url = scope.route('/index.html', {
            body: doc({
                head: '<script>import("./sut.js")</script>' +
                    '<script>import("./child.js")</script>',
                body: '<md-input>' +
                    '<markdown-area>\n\n\nhi</markdown-area>' +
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
            const el = document.querySelector('markdown-area') as any
            return el.value as string
        })
    }
    const hostFirst = await load(['md-input', 'markdown-area'])
    const childFirst = await load(['markdown-area', 'md-input'])
    console.log('value, md-input first:', JSON.stringify(hostFirst))
    console.log('value, child first:   ', JSON.stringify(childFirst))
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
