/**
 * Fault: the `md-input` script is held back until the user has typed
 * into the `<markdown-area>` inside it. Then the form is reset.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the wrapped editor and its `<div>` twin disagree.
 */
import path from 'node:path'
import {
    ChaosServer, REPO_ROOT, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const type = 'text/javascript; charset=utf-8'
const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/editor.js', {
        type,
        body: await buildSut({
            entry: path.join(
                REPO_ROOT,
                'test/chaos/editor-forms/editor.ts'
            )
        })
    })
    server.route('/late.js', {
        type,
        body: await buildSut(),
        before: 'script'
    })
    const form = (id:string, tag:string) => `<form id="${id}"><${tag}>` +
        `<markdown-area name="body">authored</markdown-area></${tag}></form>`
    server.route('/index.html', {
        body: doc({
            head: '<script type="module" src="/editor.js"></script>' +
                '<script type="module" async src="/late.js"></script>',
            body: form('wrapped', 'md-input') + form('twin', 'div')
        })
    })

    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/index.html'), {
        waitUntil: 'domcontentloaded'
    })
    await server.gate('script').arrived
    for (const id of ['wrapped', 'twin']) {
        await page.locator(`#${id} markdown-area`).click()
        await page.keyboard.type('typed')
    }
    server.gate('script').open()
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ))
    const seen = await page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            const form = document.getElementById(id) as HTMLFormElement
            const area = form.querySelector('markdown-area') as any
            const { value, defaultValue } = area
            form.reset()
            return { id, value, defaultValue, afterReset: area.value }
        })
    })
    console.log(seen)
    const [wrapped, twin] = seen.map(({ defaultValue, afterReset }) => {
        return JSON.stringify([defaultValue, afterReset])
    })
    process.exitCode = wrapped === twin ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
