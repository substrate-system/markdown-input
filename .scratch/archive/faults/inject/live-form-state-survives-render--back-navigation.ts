/**
 * Fault: the user edits a form, leaves and comes back. On the way back
 * the `md-input` script arrives after the browser has restored the
 * control values.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the restored value was thrown away.
 */
import {
    ChaosServer, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
try {
    const source = await buildSut()
    let visits = 0
    server.route('/late.js', async (_req, res) => {
        if (visits > 1) await server.gate('script').wait()
        res.writeHead(200, {
            'content-type': 'text/javascript; charset=utf-8',
            'cache-control': 'no-store'
        })
        res.end(source)
    })
    const field = (id:string, tag:string) => `<form><${tag}>` +
        `<input id="${id}" name="${id}" value="authored"></${tag}></form>`
    // A new script URL per visit, because WebKit reuses the script of
    // the first visit from memory in spite of `no-store`.
    server.route('/index.html', (_req, res) => {
        res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store'
        })
        res.end(doc({
            head: '<script type="module" async ' +
                `src="/late.js?visit=${++visits}"></script>`,
            body: field('wrapped', 'md-input') + field('twin', 'div')
        }))
    })

    const page = await (await newContext(browser)).newPage()
    const rendered = () => page.waitForFunction(() => {
        const el = document.querySelector('md-input')
        return !!el && (window as any).__chaos.rendered(el)
    })
    const read = () => page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            return (document.getElementById(id) as HTMLInputElement).value
        })
    })
    await page.goto(server.url('/index.html'))
    await rendered()
    for (const id of ['wrapped', 'twin']) {
        await page.locator(`#${id}`).fill('typed')
    }
    await page.goto(server.url('/blank.html'))
    await page.goBack({ waitUntil: 'commit' })
    await server.gate('script').arrived
    await page.waitForFunction(() => {
        const twin = document.getElementById('twin') as HTMLInputElement|null
        return twin?.value === 'typed'
    })
    const restored = await read()
    server.gate('script').open()
    await rendered()
    const settled = await read()
    console.log({ restored, settled, order: ['wrapped', 'twin'] })
    process.exitCode = settled[0] === restored[0] ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
