import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext } from 'playwright'
import {
    ChaosServer,
    doc,
    launch,
    newContext,
    pointAt
} from './harness/index.ts'

/**
 * Checks of the fault injector itself. A chaos test only means
 * something if the fault it asked for really reached the browser, so
 * each delivery mode is observed from inside a page here.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

test('a gate holds the rest of a document until it is opened', async () => {
    const scope = server.scope()
    const body = '<i id="first"></i><i id="second"></i>'
    const html = doc({ body })
    const url = scope.route('/index.html', {
        body: html,
        splitAt: [html.indexOf('<i id="second">')],
        pause: ['go']
    })
    const page = await context.newPage()
    try {
        const loading = page.goto(url)
        await scope.gate('go').arrived
        await page.waitForSelector('#first', { state: 'attached' })
        const early = await page.evaluate(() => ({
            second: !!document.getElementById('second'),
            state: document.readyState
        }))
        assert.equal(early.second, false)
        assert.equal(early.state, 'loading')

        scope.gate('go').open()
        await loading
        const late = await page.evaluate(() => {
            return !!document.getElementById('second')
        })
        assert.equal(late, true)
    } finally {
        await page.close()
        scope.dispose()
    }
})

test('a scope can replace the script and count its requests', async () => {
    const scope = server.scope()
    scope.route('/sut.js', { fault: 'reset' })
    const url = scope.route('/index.html', {
        body: doc({
            head: '<script type="module" src="./sut.js"></script>',
            body: '<md-input></md-input>'
        })
    })
    const page = await context.newPage()
    try {
        await page.goto(url)
        const defined = await page.evaluate(() => {
            return !!customElements.get('md-input')
        })
        assert.equal(defined, false)
        assert.ok(scope.hits('/sut.js') >= 1)
    } finally {
        await page.close()
        scope.dispose()
    }
})

test('a truncated script is a complete response with a cut body', async () => {
    const scope = server.scope()
    const source = 'window.a = 1;\nwindow.b = 2;\n'
    scope.route('/cut.js', {
        type: 'text/javascript',
        body: source,
        fault: 'truncate',
        faultAt: source.indexOf('window.b')
    })
    const url = scope.route('/index.html', {
        body: doc({ head: '<script src="./cut.js"></script>' })
    })
    const page = await context.newPage()
    try {
        await page.goto(url)
        const seen = await page.evaluate(() => {
            const w = window as unknown as Record<string, unknown>
            return { a: w.a, b: w.b }
        })
        assert.deepEqual(seen, { a: 1, b: undefined })
    } finally {
        await page.close()
        scope.dispose()
    }
})

test('a press lands on the element that the mouse is pointed at', async () => {
    const page = await context.newPage()
    const place = (id:string, x:number, y:number) => {
        return `<button id="${id}" style="position:absolute;` +
            `left:${x}px;top:${y}px;width:40px;height:20px"></button>`
    }
    try {
        await page.setContent('<div style="height:3000px"></div>' +
            place('a', 0, 0) + place('b', 900, 500) + place('c', 300, 2500))
        await page.evaluate(() => {
            (window as any).landed = []
            document.addEventListener('click', ev => {
                (window as any).landed.push([
                    (ev.target as Element).id,
                    ev.isTrusted
                ])
            })
        })
        for (const id of ['a', 'b', 'c', 'a']) {
            await pointAt(page, '#' + id)
            await page.mouse.down()
            await page.mouse.up()
        }
        await page.waitForFunction(() => {
            return (window as any).landed.length === 4
        })
        assert.deepEqual(
            await page.evaluate(() => (window as any).landed),
            [['a', true], ['b', true], ['c', true], ['a', true]]
        )
    } finally {
        await page.close()
    }
})

test('the shared page defines and renders the component', async () => {
    const page = await context.newPage()
    try {
        await page.goto(server.url('/defined.html'))
        const state = await page.evaluate(async () => {
            await customElements.whenDefined('md-input')
            const el = document.createElement('md-input')
            document.body.append(el)
            const chaos = (window as any).__chaos

            // a host with another element in place of its toolbar
            const other = document.createElement('md-input')
            document.body.append(other)
            const stranger = document.createElement('span')
            stranger.setAttribute('role', 'toolbar')
            other.querySelector(':scope > md-toolbar')!
                .replaceWith(stranger)

            return {
                toolbars: el.querySelectorAll('md-toolbar').length,
                editors: el.querySelectorAll('markdown-area').length,
                rendered: chaos.rendered(el),
                bare: chaos.rendered(document.createElement('md-input')),
                stranger: chaos.rendered(other),
                errors: chaos.errors
            }
        })
        assert.deepEqual(state, {
            toolbars: 1,
            editors: 1,
            rendered: true,
            bare: false,
            stranger: false,
            errors: []
        })
    } finally {
        await page.close()
    }
})
