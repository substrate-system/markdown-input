import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import type {
    MarkdownAreaElement
} from '@substrate-system/markdown-area/generic'
import { launch, newContext } from './harness/index.ts'
import type { ChaosWindow } from './host-env/page.ts'
import { startSsrDemo } from './host-env/ssr.ts'
import type { SsrDemo } from './host-env/ssr.ts'

/**
 * The demo in `example-ssr/`, started by its own npm script in a copy
 * of the repo.
 */

let demo:SsrDemo
let browser:Browser
let context:BrowserContext

before(async () => {
    demo = await startSsrDemo()
    browser = await launch()
    context = await newContext(browser)
})

after(async () => {
    await context?.close()
    await browser?.close()
    await demo?.stop()
})

type ParsedWindow = ChaosWindow & { __parsed:Node[] }

/** Open the page with its scripts held back until `release`. */
async function openHeld ():Promise<{
    page:Page;
    release:()=>Promise<void>;
}> {
    const page = await context.newPage()
    let open!:()=>void
    const opened = new Promise<void>(resolve => { open = resolve })
    await page.route('**/*', async route => {
        if (route.request().resourceType() === 'script') await opened
        await route.continue()
    })
    await page.goto(demo.url, { waitUntil: 'commit' })
    await page.waitForFunction(() => document.readyState !== 'loading')
    return {
        page,
        release: async () => {
            open()
            await page.waitForFunction(() => {
                return !!customElements.get('md-input')
            })
        }
    }
}

test('ssr demo: the page holds the element before any script', async () => {
    const { page, release } = await openHeld()
    try {
        const seen = await page.evaluate(() => {
            const { rendered } = (window as unknown as ChaosWindow).__chaos
            const host = document.querySelector('md-input')!
            const editor = host.querySelector('markdown-area')!
            return {
                defined: !!customElements.get('md-input'),
                rendered: rendered(host),
                buttons: host.querySelectorAll('button').length,
                // The preview is the default value split into elements.
                preview: editor.childElementCount > 0
            }
        })
        assert.deepEqual(seen, {
            defined: false,
            rendered: true,
            buttons: 9,
            preview: true
        })
    } finally {
        await release()
        await page.close()
    }
})

test('ssr demo: the page gets the hydrate build', async () => {
    const page = await context.newPage()
    try {
        await page.goto(demo.url)
        const statics = await page.evaluate(() => {
            const MdInput = customElements.get('md-input')
            return MdInput && ['render', 'renderParts'].filter(name => {
                return name in MdInput
            })
        })
        assert.deepEqual(statics, [])
    } finally {
        await page.close()
    }
})

test('ssr demo: the element hydrates in place and works', async () => {
    const { page, release } = await openHeld()
    try {
        await page.evaluate(() => {
            const host = document.querySelector('md-input')!
            const all = window as unknown as ParsedWindow
            all.__parsed = Array.from(host.childNodes)
        })
        await release()
        const seen = await page.evaluate(() => {
            const { __parsed, __chaos } = window as unknown as ParsedWindow
            const host = document.querySelector('md-input')!
            const editor = host
                .querySelector<MarkdownAreaElement>('markdown-area')!
            const same = host.childNodes.length === __parsed.length &&
                __parsed.every((node, i) => node === host.childNodes[i])
            const value = editor.value
            editor.focus()
            editor.setSelectionRange(0, value.length)
            return { same, value, errors: __chaos.errors }
        })
        assert.equal(seen.same, true)
        assert.deepEqual(seen.errors, [])
        assert.notEqual(seen.value, '')

        // By key, since the cached WebKit misplaces the mouse.
        await page.focus('md-input button[data-command="bold"]')
        await page.keyboard.press('Enter')
        const after = await page.evaluate(() => {
            return document
                .querySelector<MarkdownAreaElement>('markdown-area')!.value
        })
        assert.notEqual(after, seen.value)
    } finally {
        await release()
        await page.close()
    }
})
