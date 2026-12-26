import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext } from 'playwright'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
import * as gs from '@hegeldev/hegel/generators'
import {
    BROWSER_NAME,
    ChaosServer,
    doc,
    launch,
    newContext,
    property
} from './harness/index.ts'
import {
    content,
    html,
    useEditor,
    word,
    write
} from './wild-env/kit.ts'
import type { Content } from './wild-env/kit.ts'

/**
 * The page around the component: history restores, unload, and a
 * browser that is slow, frozen, offline or has its clock moved.
 */

const CHROMIUM = BROWSER_NAME === 'chromium'
const MODULE = '<script type="module" src="./sut.js"></script>'

let server:ChaosServer
let browser:Browser
let context:BrowserContext

before(async () => {
    server = await ChaosServer.start()
    // Playwright turns the back/forward cache off by default, and the
    // headless shell has none. The `chromium` channel is the full build.
    browser = await launch(CHROMIUM ? {
        channel: 'chromium',
        ignoreDefaultArgs: ['--disable-back-forward-cache']
    } : {})
    context = await newContext(browser)
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

const reached = new Set<string>()

// Back navigation: a page restored from the back/forward cache holds
// the DOM it had, with what the reader typed. A page loaded again holds
// what the browser puts back in a bare editor. The element works either
// way.
property('a page reached by going back holds a working element', {
    id: 'wild-env-history-restore',
    property: 'wild-env-history-restore',
    cases: 40
}, async tc => {
    const inside = tc.draw(content, 'content')
    const typed = tc.draw(gs.oneOf(gs.none(), word), 'typed')
    const writes = tc.draw(gs.arrays(write, { maxSize: 2 }), 'writes')

    const scope = server.scope()
    const page = await context.newPage()
    try {
        scope.route('/away.html', { body: doc() })
        // `no-store` would keep the page out of the cache.
        const url = scope.route('/index.html', {
            body: doc({
                body: ['md-input', 'markdown-area'].map((tag, i) => {
                    return `<${tag} id="${i ? 'twin' : 'host'}">` +
                        `${html(inside)}</${tag}>`
                }).join('') + MODULE
            }),
            headers: { 'cache-control': 'no-cache' }
        })
        const read = () => page.evaluate(() => {
            const host = document.getElementById('host')!
            const editor = host
                .querySelector<MarkdownAreaElement>('markdown-area')!
            const twin = document
                .getElementById('twin') as MarkdownAreaElement
            return {
                // The nodes in the editor are its own business.
                host: (host.cloneNode(false) as Element).outerHTML,
                editor: (editor.cloneNode(false) as Element).outerHTML,
                value: editor.value,
                twin: twin.value
            }
        })
        await page.goto(url)
        const fresh = await read()
        await page.evaluate(({ typed, writes }) => {
            (window as any).kept = true
            const host = document.getElementById('host')!
            const twin = document
                .getElementById('twin') as MarkdownAreaElement
            const editor = host
                .querySelector<MarkdownAreaElement>('markdown-area')!
            for (const area of typed === null ? [] : [editor, twin]) {
                area.focus()
                area.setSelectionRange(0, 0)
                document.execCommand('insertText', false, typed!)
            }
            (document.activeElement as HTMLElement).blur()
            for (const el of [host, twin]) {
                for (const { name, value } of writes) {
                    if (value === null) el.removeAttribute(name)
                    else el.setAttribute(name, value)
                }
            }
        }, { typed, writes })
        const left = await read()
        assert.equal(left.value, (typed ?? '') + inside.text)

        await page.goto(scope.url('/away.html'))
        await page.goBack({ waitUntil: 'commit' })
        await page.waitForFunction(() => {
            const host = document.getElementById('host')
            return document.readyState === 'complete' && host &&
                (window as any).__chaos.rendered(host)
        }, null, { polling: 20 })
        const kept = await page.evaluate(() => !!(window as any).kept)
        reached.add(kept ? 'restored' : 'loaded again')
        const back = await read()
        if (kept) assert.deepEqual(back, left)
        else assert.equal(back.editor, fresh.editor)
        assert.equal(back.value, back.twin)

        const host = await page.evaluate(useEditor, 'host')
        const twin = await page.evaluate(useEditor, 'twin')
        assert.deepEqual(host, twin)
        assert.equal(host.inputs, 1)
        assert.notEqual(host.bold, host.value)
    } finally {
        await page.close()
        scope.dispose()
    }
})

test('wild-env-history-restore reached the back/forward cache', {
    skip: CHROMIUM ?
        !!process.env.CHAOS_REPRO :
        'only the Chromium build here is known to have the cache'
}, () => {
    assert.ok(reached.has('restored'), [...reached].join())
})

// Unload: host code that saves or rebuilds the page while it goes away
// can still create an element and read it back.
property('an element made while the page unloads still renders', {
    id: 'wild-env-render-during-unload',
    property: 'wild-env-render-during-unload',
    cases: 40
}, async tc => {
    const event = tc.draw(gs.sampledFrom([
        'beforeunload',
        'visibilitychange',
        'pagehide'
    ]), 'event')
    const inside = tc.draw(content, 'content')
    const value = tc.draw(word, 'placeholder')

    const scope = server.scope()
    const page = await context.newPage()
    try {
        scope.route('/away.html', { body: doc() })
        await page.goto(scope.route('/index.html', {
            body: doc({ body: MODULE })
        }))
        const want = await page.evaluate(({ event, inner, value }) => {
            const make = () => {
                const el = document.createElement('md-input')
                el.innerHTML = inner
                document.body.append(el)
                el.setAttribute('placeholder', value)
                const editor = el
                    .querySelector<MarkdownAreaElement>('markdown-area')!
                return {
                    rendered: (window as any).__chaos.rendered(el),
                    html: el.outerHTML,
                    value: editor.value,
                    placeholder: editor.getAttribute('placeholder')
                }
            }
            window.addEventListener(event, () => {
                const made = make()
                sessionStorage.setItem('seen', JSON.stringify({
                    made,
                    errors: (window as any).__chaos.errors
                }))
            }, { capture: true, once: true })
            return make()
        }, { event, inner: html(inside), value })

        await page.goto(scope.url('/away.html'))
        const seen = await page.evaluate(() => {
            return sessionStorage.getItem('seen') ?? ''
        })
        assert.ok(seen, `${event} did not fire`)
        assert.deepEqual(JSON.parse(seen), { made: want, errors: [] })
        assert.equal(want.rendered, true)
        assert.equal(want.value, inside.text)
        assert.equal(want.placeholder, value)
    } finally {
        await page.close()
        scope.dispose()
    }
})

type Step =
    { do:'create', content:Content }|
    { do:'set', value:string|null }|
    { do:'bold' }|
    { do:'cpu', rate:number }|
    { do:'frozen'|'offline'|'logging', on:boolean }|
    { do:'clock', at:number }

const step = gs.oneOf<Step>(
    gs.record({ do: gs.just('create' as const), content }),
    gs.record({ do: gs.just('bold' as const) }),
    gs.record({
        do: gs.just('set' as const),
        value: gs.optional(word)
    }),
    gs.record({
        do: gs.just('cpu' as const),
        rate: gs.integers({ minValue: 1, maxValue: 20 })
    }),
    gs.record({ do: gs.just('frozen' as const), on: gs.booleans() }),
    gs.record({ do: gs.just('offline' as const), on: gs.booleans() }),
    gs.record({
        do: gs.just('clock' as const),
        // Any valid date, with a day to spare before the last one.
        at: gs.integers({ minValue: 0, maxValue: 8.64e15 - 86_400_000 })
    }),
    gs.record({ do: gs.just('logging' as const), on: gs.booleans() })
)

// Pressure: a slow, frozen or offline browser, a clock that jumps, and
// logging switched on or off change nothing about the element. The model
// is the authored text and the last placeholder of the newest element,
// and a bare twin that is made bold with it.
property('runtime pressure does not change what is rendered', {
    id: 'wild-env-runtime-pressure',
    property: 'wild-env-runtime-pressure',
    cases: 60
}, async tc => {
    const steps = tc.draw(gs.arrays(step, {
        minSize: 1,
        maxSize: 12
    }), 'steps')

    const page = await context.newPage()
    const cdp = CHROMIUM ? await context.newCDPSession(page) : null
    try {
        await page.goto(server.url('/defined.html'))
        const create = (inside:Content) => page.evaluate(inner => {
            for (const tag of ['markdown-area', 'md-input']) {
                const el = document.createElement(tag)
                el.innerHTML = inner
                // The newest pair has the ids.
                const id = tag === 'md-input' ? 'host' : 'twin'
                document.getElementById(id)?.removeAttribute('id')
                el.id = id
                document.body.append(el)
            }
        }, html(inside))
        await create({ kind: 'text', text: '' })
        const want = {
            rendered: true,
            value: '',
            placeholder: null as string|null
        }

        for (const s of steps) {
            if (s.do === 'create') {
                want.value = s.content.text
                want.placeholder = null
                await create(s.content)
            } else if (s.do === 'set') {
                want.placeholder = s.value ?? null
                await page.evaluate(value => {
                    const el = document.getElementById('host')!
                    if (value === null) el.removeAttribute('placeholder')
                    else el.setAttribute('placeholder', value)
                }, s.value ?? null)
            } else if (s.do === 'bold') {
                const twin = await page.evaluate(useEditor, 'twin')
                const host = await page.evaluate(useEditor, 'host')
                assert.deepEqual(host, twin)
                assert.equal(host.inputs, 1)
                want.value = twin.bold
            } else if (s.do === 'cpu') {
                await cdp?.send('Emulation.setCPUThrottlingRate', {
                    rate: s.rate
                })
            } else if (s.do === 'frozen') {
                await cdp?.send('Page.setWebLifecycleState', {
                    state: s.on ? 'frozen' : 'active'
                })
            } else if (s.do === 'offline') {
                await context.setOffline(s.on)
            } else if (s.do === 'clock') {
                await page.clock.setSystemTime(s.at)
            } else {
                await page.evaluate(on => {
                    if (on) localStorage.setItem('DEBUG', '*')
                    else localStorage.removeItem('DEBUG')
                }, s.on)
            }

            const seen = await page.evaluate(() => {
                const el = document.getElementById('host')!
                const editor = el
                    .querySelector<MarkdownAreaElement>('markdown-area')
                return {
                    rendered: (window as any).__chaos.rendered(el),
                    value: editor?.value,
                    placeholder: editor?.getAttribute('placeholder'),
                    errors: (window as any).__chaos.errors
                }
            })
            assert.deepEqual(seen, { ...want, errors: [] })
        }
    } finally {
        await context.setOffline(false)
        await cdp?.send('Page.setWebLifecycleState', { state: 'active' })
        await page.evaluate(() => localStorage.clear())
        await page.close()
    }
})
