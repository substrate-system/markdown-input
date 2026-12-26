import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type {
    Browser,
    BrowserContext,
    CDPSession,
    Page
} from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    BROWSER_NAME,
    ChaosServer,
    launch,
    newContext,
    property
} from './harness/index.ts'

/**
 * removed-instances-are-reclaimable
 *
 * Once an `<md-input>` is out of the document and the page has let go
 * of it, the instance can be garbage collected. The wrapper's own
 * listeners, and the observer that it has while the document loads, do
 * not keep it alive. The page keeps only `WeakRef`s. A bare
 * `<markdown-area>` goes through the same steps as a twin, so that
 * whatever the browser or the editor keeps alive is not blamed on the
 * wrapper.
 *
 * Forced collection goes through CDP, so this file is Chromium only.
 *
 * Evidence: the catalog entry of the same name.
 */

const skip = BROWSER_NAME !== 'chromium'

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page
let cdp:CDPSession
/** The same for a page that never finishes loading. */
let loadingPage:Page
let loadingCdp:CDPSession

before(async () => {
    if (skip) return
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    page = await context.newPage()
    await page.goto(server.url('/defined.html'))
    await prepare(page)
    cdp = await context.newCDPSession(page)

    const html = '<!DOCTYPE html><meta charset="utf-8">' +
        '<body><i id="parsed"></i>'
    loadingPage = await context.newPage()
    server.route('/loading.html', {
        body: html + '<p>never sent</p>',
        splitAt: [html.length],
        pause: ['loading']
    })
    await loadingPage.goto(server.url('/loading.html'), {
        waitUntil: 'commit'
    })
    await loadingPage.waitForSelector('#parsed', { state: 'attached' })
    await loadingPage.evaluate(() => {
        const script = document.createElement('script')
        script.type = 'module'
        script.src = '/sut.js'
        document.head.append(script)
    })
    await prepare(loadingPage)
    loadingCdp = await context.newCDPSession(loadingPage)
})

function prepare (on:Page) {
    return on.evaluate(async () => {
        await customElements.whenDefined('md-input')
        // Moves its host once, while that host is being set up.
        customElements.define('x-mover', class extends HTMLElement {
            connectedCallback () {
                const host = this.closest<HTMLElement>('[data-subject]')
                if (!host || host.dataset.moved) return
                host.dataset.moved = '1'
                document.querySelector('#b')!.append(host)
            }
        })
    })
}

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

interface Plan {
    count:number;
    content:'empty'|'text'|'fallback'|'mover';
    steps:string[];
}

const plan = gs.record<Plan>({
    count: gs.integers({ minValue: 1, maxValue: 20 }),
    content: gs.sampledFrom([
        'empty',
        'text',
        'fallback',
        'mover'
    ] as const),
    steps: gs.arrays(gs.sampledFrom([
        'attribute',
        'remove-attribute',
        'move',
        'remove',
        'wait',
        'append-child',
        'edit',
        'format',
        'listen',
        'emit',
        'focus',
        'adopt'
    ]), { maxSize: 8 })
})

/** Collect until nothing is left, or until a pass frees nothing. */
async function survivors (on = page, session = cdp) {
    let last = -1
    let seen = { subject: 0, twin: 0 }
    for (let i = 0; i < 8; i++) {
        await session.send('HeapProfiler.collectGarbage')
        // `deref` keeps its target until the current job ends, so each
        // reading is a job of its own.
        seen = await on.evaluate(() => {
            const refs = (window as any).__refs as
                Record<string, WeakRef<Element>[]>
            const alive = (list:WeakRef<Element>[]) => {
                return list.filter(ref => ref.deref()).length
            }
            return { subject: alive(refs.subject), twin: alive(refs.twin) }
        })
        const total = seen.subject + seen.twin
        if (total === 0 || (total === last && i > 4)) break
        last = total
    }
    return seen
}

function run (plan:Plan, hold:boolean, on = page) {
    return on.evaluate(async ({ plan, hold }) => {
        document.body.innerHTML = '<div id="a"></div><div id="b"></div>'
        const a = document.querySelector('#a')!
        const b = document.querySelector('#b')!
        const w = window as any
        w.__refs = { subject: [], twin: [] }
        w.__held = []

        const fill = (el:Element) => {
            if (plan.content === 'text') el.append('text')
            if (plan.content === 'mover') {
                el.append('text', document.createElement('x-mover'))
            }
            if (plan.content === 'fallback') {
                const area = document.createElement('textarea')
                area.defaultValue = 'text'
                el.append(area)
            }
        }
        const editor = (el:HTMLElement) => {
            return (el.querySelector(':scope > markdown-area') ??
                el) as HTMLElement&{
                value:string;
                format?:(command:string)=>void;
            }
        }
        const steps:Record<string, (el:HTMLElement)=>unknown> = {
            attribute: el => el.setAttribute('placeholder', 'changed'),
            'remove-attribute': el => el.removeAttribute('placeholder'),
            move: el => (el.parentNode === a ? b : a).append(el),
            remove: el => el.remove(),
            // long enough for a removed element to be torn down
            wait: () => new Promise(resolve => setTimeout(resolve, 0)),
            'append-child': el => {
                el.append(document.createElement('i'))
            },
            edit: el => { editor(el).value = 'edited' },
            format: el => {
                const bold = el.querySelector<HTMLElement>(
                    '[data-command="bold"]'
                )
                if (bold) bold.click()
                else editor(el).format?.('bold')
            },
            listen: el => {
                el.addEventListener('x-event', () => el.id)
            },
            emit: el => {
                el.dispatchEvent(new CustomEvent('x-event', {
                    bubbles: true,
                    detail: el
                }))
            },
            focus: el => editor(el).focus(),
            adopt: el => {
                document.implementation.createHTMLDocument('')
                    .body.append(el)
            }
        }
        for (let i = 0; i < plan.count; i++) {
            for (const which of ['subject', 'twin']) {
                const el = document.createElement(
                    which === 'subject' ? 'md-input' : 'markdown-area'
                )
                el.dataset.subject = ''
                fill(el)
                a.append(el)
                for (const name of plan.steps) await steps[name](el)
                el.remove()
                w.__refs[which].push(new WeakRef(el))
                if (hold && which === 'subject') w.__held.push(el)
            }
        }
        document.body.replaceChildren()
    }, { plan, hold })
}

if (skip) {
    test('removed-instances-are-reclaimable', {
        skip: 'forced collection needs Chromium'
    }, () => {})
} else {
    // The oracle: instances that are held on purpose are reported.
    property('held instances are seen as alive (control)', {
        id: 'removed-instances-are-reclaimable-control',
        property: 'removed-instances-are-reclaimable',
        cases: 20
    }, async tc => {
        const drawn = tc.draw(plan, 'plan')
        await run(drawn, true)
        assert.deepEqual(await survivors(), {
            subject: drawn.count,
            twin: 0
        })
    })

    property('removed instances are garbage collected', {
        id: 'removed-instances-are-reclaimable-collected',
        property: 'removed-instances-are-reclaimable'
    }, async tc => {
        const drawn = tc.draw(plan, 'plan')
        if (drawn.content === 'mover') {
            tc.event('moved while it was being set up')
        }
        await run(drawn, false)
        assert.deepEqual(await survivors(), { subject: 0, twin: 0 })
    })

    // While the document loads, each instance also has an observer and
    // waits for the end of loading, which never comes here.
    property('instances removed during loading are collected', {
        id: 'removed-instances-are-reclaimable-while-loading',
        property: 'removed-instances-are-reclaimable'
    }, async tc => {
        const drawn = tc.draw(plan, 'plan')
        assert.equal(
            await loadingPage.evaluate(() => document.readyState),
            'loading'
        )
        await run(drawn, false, loadingPage)
        assert.deepEqual(await survivors(loadingPage, loadingCdp), {
            subject: 0,
            twin: 0
        })
    })
}
