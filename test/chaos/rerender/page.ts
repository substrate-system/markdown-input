import { before, after } from 'node:test'
import type { Browser, Page } from 'playwright'
import { ChaosServer, launch, newContext } from '../harness/index.ts'
import type { Reply } from '../harness/index.ts'
import { installLab } from './lab.ts'

/**
 * One page, shared by every property in a file, with the component
 * defined and `window.__lab` installed. Cases run synchronously inside
 * one `page.evaluate` and start with `__lab.reset()`.
 */
export function labPage (document?:Reply):()=>Page {
    let server:ChaosServer
    let browser:Browser
    let page:Page

    before(async () => {
        server = await ChaosServer.start()
        browser = await launch()
        const context = await newContext(browser)
        await context.addInitScript(installLab)
        page = await context.newPage()
        if (document) server.route('/lab.html', document)
        await page.goto(server.url(document ? '/lab.html' : '/defined.html'))
        await page.evaluate(async () => {
            await customElements.whenDefined('md-input')
        })
    })

    after(async () => {
        await browser?.close()
        await server?.close()
    })

    return () => page
}
