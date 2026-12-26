import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    buildSut,
    doc,
    launch,
    newContext,
    property
} from './harness/index.ts'
import type { Reply } from './harness/index.ts'
import { content, contentHtml, installHost } from './host-env/page.ts'
import type { ChaosWindow, Content } from './host-env/page.ts'
import { allKinds, broken, deliveries } from './host-env/delivery.ts'

/**
 * script-delivery-recovers-after-faults: once the script is served
 * intact again, a reload leaves md-input defined and rendered, and so
 * does an import of the same URL in the document that saw the fault.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let good:Reply

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    await installHost(context)
    good = {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut()
    }
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

const reached = new Set<string>()

/** A host, and a bare twin with the same content beside it. */
function pair (inside:Content):string {
    const html = contentHtml(inside)
    return `<md-input>${html}</md-input>` +
        `<markdown-area>${html}</markdown-area>`
}

/** The state of the authored host and of its twin. */
function look (page:Page) {
    return page.evaluate(() => {
        const w = window as unknown as ChaosWindow
        const el = document.querySelector('md-input')!
        const twin = document.querySelector<HTMLElement & {
            value?:string;
        }>('body > markdown-area')!
        return {
            defined: !!customElements.get('md-input'),
            host: w.__host.view(el),
            twin: twin.value,
            errors: w.__chaos.errors
        }
    })
}

type Look = Awaited<ReturnType<typeof look>>

function isRendered (seen:Look) {
    assert.ok(seen.defined, 'not defined')
    assert.equal(seen.host.toolbars, 1)
    assert.equal(seen.host.editors, 1)
    assert.equal(seen.host.value, seen.twin)
    assert.deepEqual(seen.errors, [])
}

// Catalog: "md-input is rendered after reload once delivery faults
// stop". Each load before the last one gets its own fault. The oracle
// for the content is the bare twin, and for everything else the same
// document in a page that never saw a fault.
property('a reload renders once the script is delivered intact', {
    id: 'script-delivery-recovers-after-faults',
    property: 'script-delivery-recovers-after-faults',
    cases: 50
}, async tc => {
    const inside = tc.draw(content, 'content')
    const faults = tc.draw(
        gs.arrays(deliveries(allKinds), { minSize: 1, maxSize: 3 }),
        'faults'
    )
    const scope = server.scope()
    const url = scope.route('/index.html', {
        body: doc({
            head: '<script type="module" src="./sut.js"></script>',
            body: pair(inside)
        })
    })
    const page = await context.newPage()
    try {
        for (const fault of faults) {
            scope.route('/sut.js', broken(good, fault))
            const asked = page.waitForRequest(scope.url('/sut.js'))
            // A hanging script never lets the page finish loading.
            await page.goto(url, {
                waitUntil: fault.kind === 'hang' ? 'commit' : 'load'
            })
            await asked
            const left = await page.evaluate(() => {
                return !customElements.get('md-input')
            })
            if (left) reached.add(fault.kind)
        }
        scope.route('/sut.js', good)
        await page.reload()
        const seen = await look(page)
        isRendered(seen)
        const clean = await context.newPage()
        try {
            await clean.goto(url)
            assert.deepEqual(seen, await look(clean))
        } finally {
            await clean.close()
        }
    } finally {
        await page.close()
        scope.dispose()
    }
})

// Evidence file: a retry of the same URL inside the document recovers
// after a transport error. A truncated 200 is the recorded exception
// (the module map keeps the syntax error), so it is not drawn here.
property('importing the same URL again recovers in the document', {
    id: 'script-delivery-recovers-after-faults-same-url-import',
    property: 'script-delivery-recovers-after-faults',
    cases: 50
}, async tc => {
    const fault = tc.draw(
        deliveries(['status', 'reset', 'short']),
        'fault'
    )
    const inside = tc.draw(content, 'content')
    const scope = server.scope()
    scope.route('/sut.js', broken(good, fault))
    const url = scope.route('/index.html', { body: doc({ body: pair(inside) }) })
    const page = await context.newPage()
    const load = () => page.evaluate(async src => {
        try {
            await import(src)
            return 'ok'
        } catch (err) {
            return (err as Error).name
        }
    }, scope.url('/sut.js'))
    try {
        await page.goto(url)
        assert.notEqual(await load(), 'ok')
        assert.equal((await look(page)).defined, false)
        scope.route('/sut.js', good)
        assert.equal(await load(), 'ok')
        isRendered(await look(page))
    } finally {
        await page.close()
        scope.dispose()
    }
})

test('host-env anchor: every delivery fault left it undefined', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual([...reached].sort(), [...allKinds].sort())
})
