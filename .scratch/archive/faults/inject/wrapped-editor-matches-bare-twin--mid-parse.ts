/**
 * Fault: the document stalls inside the text of the editor, and the
 * `md-input` script lands during the stall.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the wrapped editor lost the text that arrived afterwards.
 */
import path from 'node:path'
import {
    ChaosServer, REPO_ROOT, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/editor.js', {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut({
            entry: path.join(
                REPO_ROOT,
                'test/chaos/editor-forms/editor.ts'
            ),
            format: 'iife'
        })
    })
    const form = (id:string, tag:string) => `<form id="${id}"><${tag}>` +
        '<markdown-area name="body">first second</markdown-area>' +
        `</${tag}></form>`
    const html = doc({
        head: '<script src="/editor.js"></script>',
        body: form('wrapped', 'md-input') + form('twin', 'div')
    })
    server.route('/index.html', {
        body: html,
        splitAt: [html.indexOf('second'), html.lastIndexOf('second')],
        pause: ['wrapped', 'twin']
    })

    const page = await (await newContext(browser)).newPage()
    const parsed = (id:string) => page.waitForFunction(id => {
        return document.querySelector(`#${id} markdown-area`)
            ?.textContent === 'first '
    }, id, { polling: 50 })
    const loading = page.goto(server.url('/index.html'))
    await server.gate('wrapped').arrived
    await parsed('wrapped')
    await page.evaluate(() => {
        const script = document.createElement('script')
        script.type = 'module'
        script.src = '/sut.js'
        document.head.append(script)
    })
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ), undefined, { polling: 50 })
    server.gate('wrapped').open()
    await server.gate('twin').arrived
    await parsed('twin')
    server.gate('twin').open()
    await loading

    const seen = await page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            const form = document.getElementById(id) as HTMLFormElement
            return new FormData(form).get('body')
        })
    })
    console.log({ wrapped: seen[0], twin: seen[1] })
    process.exitCode = seen[0] === seen[1] ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
