import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    buildSut,
    ChaosServer,
    doc,
    launch,
    newContext,
    property
} from './harness/index.ts'
import type { Reply, Scope } from './harness/index.ts'
import {
    content,
    html,
    reply,
    useEditor,
    write
} from './wild-env/kit.ts'
import type { Content, Use } from './wild-env/kit.ts'

/**
 * How the script gets to the page: failed deliveries, the ways to load
 * it, a service worker in front of it, and strict policies.
 */

let server:ChaosServer
let other:ChaosServer
let browser:Browser
let context:BrowserContext
let esm:string
let iife:string

before(async () => {
    server = await ChaosServer.start()
    // A second port is a second origin.
    other = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    esm = await buildSut()
    iife = await buildSut({ format: 'iife' })
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
    await other?.close()
})

async function onPage<T> (
    run:(scope:Scope, page:Page)=>Promise<T>,
    ctx:BrowserContext = context
):Promise<T> {
    const scope = server.scope()
    const page = await ctx.newPage()
    try {
        return await run(scope, page)
    } finally {
        await page.close()
        scope.dispose()
    }
}

const MODULE = '<script type="module" src="./sut.js"></script>'

/**
 * The same content in the component, in its bare twin, and in an
 * element that no script upgrades.
 */
function twinDoc (inner:string, script:string):string {
    return doc({
        body: `<div id="plain">${inner}</div>` +
            `<md-input id="host">${inner}</md-input>` +
            `<markdown-area id="twin">${inner}</markdown-area>` + script
    })
}

interface Look {
    defined:boolean;
    rendered:boolean;
    host:string;
    plain:string;
}

function look (page:Page):Promise<Look> {
    return page.evaluate(() => {
        const host = document.getElementById('host')!
        return {
            defined: !!customElements.get('md-input'),
            rendered: (window as any).__chaos.rendered(host),
            host: host.innerHTML,
            plain: document.getElementById('plain')!.innerHTML
        }
    })
}

/**
 * The element works: one toolbar, one editor, the authored content as
 * its value, and a Bold button that does what `format()` does on the
 * bare twin, with one `input` event.
 */
async function assertWorks (page:Page, inside:Content) {
    const seen = await look(page)
    if (!seen.defined || !seen.rendered) {
        throw new Error(`not rendered: ${JSON.stringify(seen)}`)
    }
    const host:Use = await page.evaluate(useEditor, 'host')
    const twin:Use = await page.evaluate(useEditor, 'twin')
    assert.deepEqual(host, twin)
    assert.equal(host.value, inside.text)
    assert.equal(host.inputs, 1)
    assert.notEqual(host.bold, host.value)
}

/** A host that was not upgraded is as its author wrote it. */
function assertInert (seen:Look) {
    if (seen.host !== seen.plain) {
        throw new Error(`content changed: ${JSON.stringify(seen)}`)
    }
}

interface Delivery {
    script?:string;
    sut?:Reply;
    headers?:Record<string, string>;
}

const WRONG_HASH = 'sha384-' +
    createHash('sha384').update('another build').digest('base64')

const failures:Record<string, (cut:number)=>Delivery> = {
    'wrong-mime': () => ({ sut: reply(esm, { type: 'text/plain' }) }),
    'wrong-mime-nosniff': () => ({
        sut: reply(esm, {
            type: 'text/plain',
            headers: { 'x-content-type-options': 'nosniff' }
        })
    }),
    'html-error-page': () => ({ sut: { body: doc({ body: 'oops' }) } }),
    'html-body-as-script': () => ({ sut: reply(doc({ body: 'oops' })) }),
    'server-error': () => ({ sut: reply(esm, { status: 503 }) }),
    'empty-body': () => ({ sut: reply('') }),
    'bad-encoding': () => ({
        sut: reply(esm, { headers: { 'content-encoding': 'gzip' } })
    }),
    'redirect-loop': () => ({
        sut: { status: 302, headers: { location: './sut.js' } }
    }),
    reset: () => ({ sut: reply(esm, { fault: 'reset' }) }),
    short: cut => ({ sut: reply(esm, { fault: 'short', faultAt: cut }) }),
    truncate: cut => ({
        sut: reply(esm, { fault: 'truncate', faultAt: cut })
    }),
    integrity: () => ({
        script: '<script type="module" src="./sut.js" ' +
            `integrity="${WRONG_HASH}"></script>`
    }),
    'no-cors': () => ({
        script: '<script type="module" ' +
            `src="${other.url('/sut.js')}"></script>`
    }),
    'policy-blocks-script': () => ({
        headers: { 'content-security-policy': "script-src 'none'" }
    })
}

/**
 * All or nothing: the element either works or its authored content is
 * exactly as it was. Once the fault is gone, a reload gives a working
 * element. Returns whether the first load worked.
 */
function allOrNothing (bad:Delivery, inside:Content):Promise<boolean> {
    const inner = html(inside)
    return onPage(async (scope, page) => {
        if (bad.sut) scope.route('/sut.js', bad.sut)
        await page.goto(scope.route('/index.html', {
            body: twinDoc(inner, bad.script ?? MODULE),
            headers: bad.headers
        }))
        const first = await look(page)
        if (first.defined) await assertWorks(page, inside)
        else assertInert(first)

        scope.route('/sut.js', reply(esm))
        scope.route('/index.html', { body: twinDoc(inner, MODULE) })
        await page.reload()
        await assertWorks(page, inside)
        return first.defined
    })
}

// Ordinary expectations: an element that is never defined is inert, so
// a fallback stays usable, and a reload recovers.
property('a failed delivery changes nothing and a reload recovers', {
    id: 'wild-env-failed-delivery-inert',
    property: 'wild-env-failed-delivery-inert',
    cases: 100,
    timeoutMs: 1_800_000
}, async tc => {
    const kind = tc.draw(gs.sampledFrom(Object.keys(failures)), 'kind')
    const missing = tc.draw(gs.integers({
        minValue: 1,
        maxValue: esm.length
    }), 'bytesMissing')
    const inside = tc.draw(content, 'content')
    tc.event(kind)
    await allOrNothing(failures[kind](esm.length - missing), inside)
})

const cutOutcomes = new Set<string>()

// The same for a script cut near its end, where the bundle can be cut
// between whole statements and still parse. The browser then reports a
// good load whether or not the call that defines the element survived.
property('a script cut near its end works or does nothing', {
    id: 'wild-env-cut-script-all-or-nothing',
    property: 'wild-env-cut-script-all-or-nothing',
    cases: 60
}, async tc => {
    const missing = tc.draw(gs.oneOf(
        gs.integers({ minValue: 1, maxValue: 60 }),
        gs.integers({ minValue: 1, maxValue: 400 })
    ), 'bytesMissing')
    const inside = tc.draw(content, 'content')
    const worked = await allOrNothing(
        failures.truncate(esm.length - missing),
        inside
    )
    cutOutcomes.add(worked ? 'worked' : 'inert')
})

test('wild-env-cut-script-all-or-nothing reached both outcomes', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual([...cutOutcomes].sort(), ['inert', 'worked'])
})

const modes:Record<string, (scope:Scope)=>string> = {
    module: () => MODULE,
    'module-async': () => MODULE.replace(' src', ' async src'),
    'module-minified': () => MODULE.replace('sut.js', 'sut.min.js'),
    'module-query': () => MODULE.replace('sut.js', 'sut.js?v=2'),
    'module-inline': () => `<script type="module">${esm}</script>`,
    'dynamic-import': () => {
        return '<script type="module">await import("./sut.js")</script>'
    },
    'import-map': scope => {
        return '<script type="importmap">{"imports":{"md":"' +
            scope.url('/sut.js') + '"}}</script>' +
            '<script type="module">import "md"</script>'
    },
    redirected: scope => {
        scope.route('/old.js', {
            status: 302,
            headers: { location: './older.js' }
        })
        scope.route('/older.js', {
            status: 301,
            headers: { location: './sut.js' }
        })
        return MODULE.replace('sut.js', 'old.js')
    },
    classic: () => '<script src="./iife.js"></script>',
    'classic-defer': () => '<script defer src="./iife.js"></script>',
    'classic-async': () => '<script async src="./iife.js"></script>',
    'classic-inline': () => `<script>${iife}</script>`
}

// Every way to load the bundle gives the same element, and loading it
// several times is the same as loading it once: every copy finds the
// element defined and the signal engine registered. The scripts follow
// the element, so parsing order, which load-timing owns, plays no part.
property('every way to load the bundle gives the same element', {
    id: 'wild-env-load-modes-agree',
    property: 'wild-env-load-modes-agree',
    cases: 60
}, async tc => {
    // An import map must come before the first module, so it leads.
    const drawn = tc.draw(gs.arrays(
        gs.sampledFrom(Object.keys(modes)),
        { minSize: 1, maxSize: 3 }
    ), 'modes')
    const names = [...new Set(drawn)].sort((a, b) => {
        return Number(b === 'import-map') - Number(a === 'import-map')
    })
    const inside = tc.draw(content, 'content')

    await onPage(async (scope, page) => {
        scope.route('/iife.js', reply(iife))
        const scripts = names.map(name => modes[name](scope)).join('')
        await page.goto(scope.route('/index.html', {
            body: twinDoc(html(inside), scripts)
        }))
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await assertWorks(page, inside)
        const errors = await page.evaluate(() => {
            return (window as any).__chaos.errors
        })
        if (errors.length) {
            throw new Error(`errors: ${JSON.stringify(errors)}`)
        }
    })
})

function worker (body:string):string {
    return `
        self.addEventListener('install', () => self.skipWaiting())
        self.addEventListener('activate', ev => {
            ev.waitUntil(self.clients.claim())
        })
        self.addEventListener('fetch', ev => {
            if (!new URL(ev.request.url).pathname.endsWith('/sut.js')) {
                return
            }
            ev.respondWith(${body})
        })`
}

// A service worker that serves a cached, cut or failed copy of the
// script is one more delivery fault: all or nothing, and once the
// worker is gone a reload recovers.
property('a faulty service worker does no lasting harm', {
    id: 'wild-env-service-worker-delivery',
    property: 'wild-env-service-worker-delivery',
    cases: 40
}, async tc => {
    const kind = tc.draw(gs.sampledFrom([
        'pass',
        'cut',
        'error',
        'reject'
    ]), 'kind')
    const missing = tc.draw(gs.integers({
        minValue: 1,
        maxValue: 400
    }), 'bytesMissing')
    const inside = tc.draw(content, 'content')
    const type = "{ headers: { 'content-type': 'text/javascript' } }"
    const body = {
        pass: 'fetch(ev.request)',
        cut: 'fetch(ev.request).then(res => res.text()).then(text => ' +
            `new Response(text.slice(0, -${missing}), ${type}))`,
        error: 'Response.error()',
        reject: "Promise.reject(new Error('worker'))"
    }[kind]!

    // A context per case. In one shared context, WebKit let every second
    // case keep its unregistered worker for good, with or without the
    // component on the page.
    const own = await newContext(browser)
    await onPage(async (scope, page) => {
        scope.route('/sw.js', reply(worker(body)))
        scope.route('/start.html', { body: doc() })
        await page.goto(scope.url('/start.html'))
        await page.evaluate(async () => {
            await navigator.serviceWorker.register('./sw.js')
            await navigator.serviceWorker.ready
        })
        await page.goto(scope.route('/index.html', {
            body: twinDoc(html(inside), MODULE)
        }))
        const first = await look(page)
        if (first.defined) {
            await assertWorks(page, inside)
        } else {
            assertInert(first)
            assert.notEqual(kind, 'pass', 'a pass-through worker failed')
        }

        await page.evaluate(async () => {
            const all = await navigator.serviceWorker.getRegistrations()
            await Promise.all(all.map(reg => reg.unregister()))
        })
        await page.goto(scope.url('/start.html'))
        await page.goto(scope.url('/index.html'))
        assert.equal(await page.evaluate(() => {
            return !!navigator.serviceWorker.controller
        }), false, 'the unregistered worker is still in control')
        await assertWorks(page, inside)
    }, own).finally(() => own.close())
})

const NONCE = 'bm9uY2U'

// A strict policy that admits the script admits the component: it
// renders the same and asks for nothing the policy forbids. Styled and
// nonce'd content belongs to wild-dom, Trusted Types to host-env.
property('a strict policy that admits the script is enough', {
    id: 'wild-env-strict-policy',
    property: 'wild-env-strict-policy',
    cases: 60
}, async tc => {
    const source = tc.draw(gs.sampledFrom([
        "'self'",
        `'nonce-${NONCE}'`,
        `'nonce-${NONCE}' 'strict-dynamic'`
    ]), 'scriptSrc')
    const more = tc.draw(gs.subsequences([
        "style-src 'none'",
        "img-src 'none'",
        "connect-src 'none'",
        "base-uri 'none'",
        "object-src 'none'",
        "form-action 'none'"
    ]), 'directives')
    const inside = tc.draw(content, 'content')
    const { name, value } = tc.draw(write, 'write')
    const policy = ["default-src 'none'", `script-src ${source}`, ...more]

    await onPage(async (scope, page) => {
        await page.goto(scope.route('/index.html', {
            body: twinDoc(
                html(inside),
                MODULE.replace(' src', ` nonce="${NONCE}" src`)
            ),
            headers: { 'content-security-policy': policy.join('; ') }
        }))
        await assertWorks(page, inside)
        const seen = await page.evaluate(({ name, value }) => {
            const host = document.getElementById('host')!
            if (value === null) host.removeAttribute(name)
            else host.setAttribute(name, value)
            const editor = host.querySelector('markdown-area')!
            return {
                now: editor.getAttribute(name),
                errors: (window as any).__chaos.errors
            }
        }, { name, value })
        assert.deepEqual(seen, {
            // a flag is written as an empty attribute
            now: name === 'required' && value !== null ? '' : value,
            errors: []
        })
    })
})
