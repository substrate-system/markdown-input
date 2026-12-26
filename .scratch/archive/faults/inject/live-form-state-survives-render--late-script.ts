/**
 * Fault: the stylesheet is not there and the `md-input` script is held
 * back until the user has filled in the slotted controls.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the form around `<md-input>` no longer holds what was typed.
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
    const form = (id:string, tag:string) => `<form id="${id}"><${tag}>` +
        '<input name="text" value="authored">' +
        '<textarea name="area">authored</textarea>' +
        '<input type="checkbox" name="box">' +
        '<select name="pick"><option>a</option><option>b</option></select>' +
        `</${tag}></form>`
    server.route('/index.html', {
        body: doc({
            head: '<script type="module" async src="/late.js"></script>',
            body: form('wrapped', 'md-input') + form('twin', 'div')
        })
    })

    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/index.html'), {
        waitUntil: 'domcontentloaded'
    })
    await server.gate('script').arrived
    for (const id of ['wrapped', 'twin']) {
        for (const name of ['text', 'area']) {
            await page.locator(`#${id} [name=${name}]`).click()
            await page.keyboard.type('typed')
        }
        await page.locator(`#${id} [name=box]`).click()
        await page.locator(`#${id} [name=pick]`).selectOption('b')
    }
    server.gate('script').open()
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ))
    const seen = await page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            const form = document.getElementById(id) as HTMLFormElement
            return Array.from(new FormData(form), pair => pair.join('='))
        })
    })
    console.log({ wrapped: seen[0], twin: seen[1] })
    process.exitCode = String(seen[0]) === String(seen[1]) ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
