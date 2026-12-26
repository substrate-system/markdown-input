import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    REPO_ROOT,
    buildSut,
    doc,
    launch,
    newContext,
    property
} from './harness/index.ts'
import type { Reply } from './harness/index.ts'
import {
    children,
    debugValue,
    definedPage,
    exampleValue,
    installHost
} from './host-env/page.ts'
import type { ChaosWindow } from './host-env/page.ts'
import { buildDemo, serveDemo } from './host-env/demo.ts'
import type { Demo } from './host-env/demo.ts'
import { allKinds, broken, deliveries } from './host-env/delivery.ts'
import type { Delivery } from './host-env/delivery.ts'

/**
 * The demo page in `example/`, built the way it is deployed.
 *
 * Reveal is the removal of the `reduce-fouce` class from the root
 * element. Time in the page is virtual (Playwright's clock), so
 * "within the deadline" does not depend on how busy the machine is.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let deployed:Demo
let plain:Demo
let good:Reply

before(async () => {
    server = await ChaosServer.start()
    deployed = await buildDemo('deployed')
    plain = await buildDemo('plain')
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

// The page's own markup, before any script: what an author writes.
test('demo: the page is served with four hosts', async () => {
    serveDemo(server, deployed)
    const page = await context.newPage()
    try {
        await page.route(server.url(deployed.script), r => r.abort())
        await page.goto(server.url(deployed.page))
        const hosts = await page.evaluate(() => {
            return Array.from(document.querySelectorAll('md-input'), el => ({
                empty: el.childNodes.length === 0,
                text: el.childElementCount === 0 &&
                    el.textContent.trim() !== '',
                fallback: !!el.querySelector(':scope > textarea') &&
                    !!el.closest('form') && el.hasAttribute('name'),
                disabled: el.hasAttribute('disabled')
            }))
        })
        assert.equal(hosts.length, 4)
        const enabled = hosts.filter(host => !host.disabled)
        assert.equal(enabled.length, 3)
        assert.equal(enabled.filter(host => host.empty).length, 1)
        assert.equal(enabled.filter(host => host.text).length, 1)
        assert.equal(enabled.filter(host => host.fallback).length, 1)
    } finally {
        await page.close()
    }
})

test('demo: every host renders and the form has its text', async () => {
    serveDemo(server, deployed)
    const page = await context.newPage()
    try {
        await page.route(server.url(deployed.script), r => r.abort())
        await page.goto(server.url(deployed.page))
        const authored = await page.evaluate(() => {
            const area = document.querySelector<HTMLTextAreaElement>(
                'form > md-input textarea')
            return area?.value
        })
        assert.ok(authored)

        await page.unroute(server.url(deployed.script))
        await page.goto(server.url(deployed.page))
        const seen = await page.evaluate(() => {
            const { rendered } = (window as unknown as ChaosWindow).__chaos
            const hosts = Array.from(document.querySelectorAll('md-input'))
            const field = document.querySelector('form > md-input')!
            const data = new FormData(field.closest('form')!)
            return {
                rendered: hosts.map(rendered),
                buttonsMatch: hosts.map(el => {
                    const buttons = Array.from(el.querySelectorAll('button'))
                    return buttons.length > 0 && buttons.every(button => {
                        return button.disabled === el.hasAttribute('disabled')
                    })
                }),
                submitted: data.getAll(field.getAttribute('name')!)
            }
        })
        assert.deepEqual(seen, {
            rendered: [true, true, true, true],
            buttonsMatch: [true, true, true, true],
            submitted: [authored]
        })
    } finally {
        await page.close()
    }
})

/**
 * The page's inline guard reveals it after 2000 ms, whether or not the
 * component is defined. The page gets that and 3000 ms more, counted
 * from the moment the outcome of the script request is known.
 */
const DEADLINE_MS = 5000

const TT = "require-trusted-types-for 'script'"

type HostFault = 'none'|'setItem-throws'|'denied'|'trusted-types'

const reached = new Set<string>()

/** Break storage for the page before any of its scripts run. */
async function breakHost (page:Page, fault:HostFault) {
    if (fault === 'setItem-throws') {
        await page.addInitScript(() => {
            Storage.prototype.setItem = () => {
                throw new DOMException('injected', 'QuotaExceededError')
            }
        })
    } else if (fault === 'denied') {
        await page.addInitScript(() => {
            (window as unknown as ChaosWindow).__host
                .set({ kind: 'denied' })
        })
    }
}

function hidden (page:Page):Promise<boolean> {
    return page.evaluate(() => {
        return document.documentElement.classList.contains('reduce-fouce')
    })
}

/** Load the deployed demo and say whether it is still hidden later. */
async function demoStaysHidden (
    script:Delivery|null,
    host:HostFault
):Promise<boolean> {
    serveDemo(server, deployed)
    const intact = deployed.files.get(deployed.script)!
    if (script) server.route(deployed.script, broken(intact, script))
    if (host === 'trusted-types') {
        server.route(deployed.page, {
            ...deployed.files.get(deployed.page)!,
            headers: { 'content-security-policy': TT }
        })
    }
    const page = await context.newPage()
    try {
        await page.clock.install()
        await breakHost(page, host)
        const asked = page.waitForRequest(server.url(deployed.script))
        await page.goto(server.url(deployed.page), {
            waitUntil: script?.kind === 'hang' ? 'commit' : 'load'
        })
        await asked
        const defined = await page.evaluate(() => {
            return !!customElements.get('md-input')
        })
        if (!defined) reached.add('script failed')
        await page.clock.runFor(DEADLINE_MS)
        return await hidden(page)
    } finally {
        await page.close()
    }
}

const hostFault = gs.sampledFrom([
    'none', 'setItem-throws', 'denied', 'trusted-types'
] as HostFault[])

// Catalog, example-page-always-revealed: the example page is revealed
// within a bounded time even when the component never defines. Full
// domain: any delivery of the script, any host fault.
property('the demo is revealed whatever happens to its script', {
    id: 'example-page-always-revealed',
    property: 'example-page-always-revealed',
    cases: 40
}, async tc => {
    const script = tc.draw(
        gs.oneOf(gs.none(), deliveries(allKinds)),
        'script'
    )
    const host = tc.draw(hostFault, 'host')
    if (await demoStaysHidden(script, host)) {
        throw new Error(`still hidden after ${DEADLINE_MS} ms`)
    }
})

/**
 * A page for the deployed demo in which time stands still. The clock
 * belongs to the context, so the page gets a context of its own. Close
 * that when done.
 */
async function openFrozen ():Promise<Page> {
    serveDemo(server, deployed)
    const frozen = await newContext(browser)
    const page = await frozen.newPage()
    await page.clock.install({ time: 0 })
    await page.clock.pauseAt(1000)
    return page
}

test('demo: a blocked script delays the reveal by two seconds', async () => {
    const page = await openFrozen()
    try {
        await page.route(server.url(deployed.script), r => r.abort())
        await page.goto(server.url(deployed.page))
        await page.clock.runFor(1500)
        assert.equal(await hidden(page), true)
        await page.clock.runFor(1000)
        assert.equal(await hidden(page), false)
    } finally {
        await page.context().close()
    }
})

test('demo: a delivered script reveals the page at once', async () => {
    const page = await openFrozen()
    try {
        await page.goto(server.url(deployed.page))
        const defined = await page.evaluate(() => {
            return !!customElements.get('md-input')
        })
        assert.equal(defined, true)
        // No timer fires while time stands still.
        await page.waitForFunction(() => {
            return !document.documentElement.classList
                .contains('reduce-fouce')
        }, null, { polling: 20, timeout: 10_000 })
    } finally {
        await page.context().close()
    }
})

// No host fault: only the delivery of the script can hide the page.
property('the demo is revealed when its script does not arrive', {
    id: 'example-page-always-revealed-script-lost',
    property: 'example-page-always-revealed',
    cases: 40
}, async tc => {
    const script = tc.draw(deliveries(allKinds), 'script')
    if (await demoStaysHidden(script, 'none')) {
        throw new Error(`still hidden after ${DEADLINE_MS} ms`)
    }
})

// The script arrives intact: only a statement that throws before the
// reveal can hide the page.
property('the demo is revealed when the host rejects a statement', {
    id: 'example-page-always-revealed-module-throws',
    property: 'example-page-always-revealed',
    cases: 40
}, async tc => {
    const host = tc.draw(hostFault, 'host')
    if (await demoStaysHidden(null, host)) {
        throw new Error(`still hidden after ${DEADLINE_MS} ms`)
    }
})

// Steps around the reports: the script is intact but arrives in pieces
// behind gates, the stylesheet may fail, and `DEBUG` holds anything.
property('the demo is revealed once its script has run', {
    id: 'example-page-always-revealed-late-script',
    property: 'example-page-always-revealed',
    cases: 40
}, async tc => {
    const cut = tc.draw(gs.integers({ minValue: 1, maxValue: 999 }), 'cut')
    const css = tc.draw(gs.oneOf(
        gs.none(),
        deliveries(['status', 'reset', 'truncate', 'short'])
    ), 'css')
    const debug = tc.draw(gs.oneOf(gs.none(), debugValue), 'debug')
    const scope = server.scope()
    const gate = scope.prefix + '-script'
    serveDemo(server, deployed)
    const intact = deployed.files.get(deployed.script)!
    const size = Buffer.byteLength(intact.body!)
    server.route(deployed.script, {
        ...intact,
        splitAt: [Math.floor(size * cut / 1000)],
        pause: [gate]
    })
    if (css) {
        const sheet = deployed.files.get(deployed.css)!
        server.route(deployed.css, broken(sheet, css))
    }
    const page = await context.newPage()
    try {
        await page.goto(server.url('/blank.html'))
        await page.evaluate(value => {
            localStorage.clear()
            if (value !== null) localStorage.setItem('DEBUG', value)
        }, debug)
        await page.clock.install()
        const loading = page.goto(server.url(deployed.page))
        await server.gate(gate).arrived
        server.gate(gate).open()
        await loading
        await page.clock.runFor(DEADLINE_MS)
        assert.equal(await hidden(page), false)
    } finally {
        server.gate(gate).open()
        await page.close()
        scope.dispose()
    }
})

/**
 * The guard of the example page: the inline scripts in its `<head>`, as
 * written there.
 */
async function pageGuard ():Promise<string> {
    const html = await readFile(
        path.join(REPO_ROOT, 'example/index.html'),
        'utf8'
    )
    const head = html.slice(0, html.indexOf('</head>'))
    const scripts = head.match(/<script>[\s\S]*?<\/script>/g)
    assert.ok(scripts, 'the example page has an inline script in its head')
    return scripts.join('')
}

/** Load a page with the example's guard and a component script that fails. */
async function guardStaysHidden (
    fault:Delivery,
    guardFirst:boolean
):Promise<boolean> {
    const scope = server.scope()
    scope.route('/sut.js', broken(good, fault))
    const sut = '<script type="module" src="./sut.js"></script>'
    const guard = await pageGuard()
    const url = scope.route('/index.html', {
        body: doc({
            head: guardFirst ? guard + sut : sut + guard,
            body: '<md-input></md-input>'
        }).replace('<html>', '<html class="reduce-fouce">')
    })
    const hangs = fault.kind === 'hang'
    const page = await context.newPage()
    try {
        await page.clock.install()
        const asked = page.waitForRequest(scope.url('/sut.js'))
        await page.goto(url, { waitUntil: hangs ? 'commit' : 'load' })
        await asked
        // The guard is inline, so it has run once parsing is over.
        await page.waitForFunction(() => {
            return document.readyState !== 'loading'
        }, null, { polling: 20 })
        await page.clock.runFor(DEADLINE_MS)
        return await hidden(page)
    } finally {
        await page.close()
        scope.dispose()
    }
}

// The guard on a page whose component never arrives, next to the
// component's script in either order.
property('the page guard reveals a page without the component', {
    id: 'example-page-always-revealed-readme-guard',
    property: 'example-page-always-revealed',
    cases: 40
}, async tc => {
    const fault = tc.draw(deliveries(allKinds), 'script')
    const guardFirst = tc.draw(gs.booleans(), 'guardFirst')
    if (await guardStaysHidden(fault, guardFirst)) {
        throw new Error(`still hidden after ${DEADLINE_MS} ms`)
    }
})

// Steps around
// example-page-always-revealed--guard-waits-for-component.md: the guard
// comes before the component in the document.
property('the page guard works when it comes first', {
    id: 'example-page-always-revealed-readme-guard-first',
    property: 'example-page-always-revealed',
    cases: 40
}, async tc => {
    const fault = tc.draw(deliveries(allKinds), 'script')
    assert.equal(await guardStaysHidden(fault, true), false)
})

test('host-env anchor: the demo loaded while its script failed', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.ok(reached.has('script failed'))
})

/**
 * Seed `DEBUG`, open the demo, and read `DEBUG` back. One page serves
 * every case, because a stored value lives as long as the context.
 */
let visitor:Page|undefined
async function visit (demo:Demo, value:string) {
    serveDemo(server, demo)
    if (!visitor) {
        visitor = await context.newPage()
        await visitor.goto(server.url('/blank.html'))
    }
    const page = visitor
    const read = () => page.evaluate(() => localStorage.getItem('DEBUG'))
    await page.evaluate(value => {
        localStorage.setItem('DEBUG', value)
    }, value)
    const before = await read()
    await page.goto(server.url(demo.page))
    return { before, after: await read() }
}

// Catalog, demo-preserves-origin-debug-setting: loading the demo does
// not overwrite or delete a `DEBUG` value it did not create.
property('visiting the deployed demo keeps the DEBUG setting', {
    id: 'demo-preserves-origin-debug-setting',
    property: 'demo-preserves-origin-debug-setting',
    cases: 40
}, async tc => {
    const seen = await visit(deployed, tc.draw(debugValue, 'DEBUG'))
    assert.equal(seen.after, seen.before)
})

// The same for an ordinary `vite build`, which takes the production
// branch of any `import.meta.env` check.
property('visiting a production build keeps the DEBUG setting', {
    id: 'demo-preserves-origin-debug-setting-plain-build',
    property: 'demo-preserves-origin-debug-setting',
    cases: 40
}, async tc => {
    const seen = await visit(plain, tc.draw(debugValue, 'DEBUG'))
    assert.equal(seen.after, seen.before)
})

// Catalog, same entry: on a consumer page the component logs nothing
// while `DEBUG` is unset, whatever the page does with it.
property('the component is silent while DEBUG is unset', {
    id: 'demo-preserves-origin-debug-setting-silent',
    property: 'demo-preserves-origin-debug-setting',
    cases: 40
}, async tc => {
    const kids = tc.draw(children, 'children')
    const values = tc.draw(gs.arrays(exampleValue, { maxSize: 3 }), 'values')
    const lines:string[] = []
    const cleaner = await context.newPage()
    await cleaner.goto(server.url('/blank.html'))
    await cleaner.evaluate(() => { localStorage.clear() })
    await cleaner.close()
    const page = await definedPage(context, server.url('/defined.html'))
    try {
        page.on('console', message => { lines.push(message.text()) })
        await page.evaluate(async ({ kids, values }) => {
            const host = (window as unknown as ChaosWindow).__host
            const el = host.build(kids)
            document.body.append(el)
            for (const value of values) {
                if (value === null) el.removeAttribute('placeholder')
                else el.setAttribute('placeholder', value)
            }
            el.append(document.createElement('b'))
            el.remove()
            // Observer callbacks run before the next task.
            await new Promise(resolve => setTimeout(resolve, 0))
        }, { kids, values })
        assert.deepEqual(lines, [])
    } finally {
        await page.close()
    }
})
