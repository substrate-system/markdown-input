import { before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    launch,
    newContext,
    property
} from './harness/index.ts'
import { content, definedPage, installHost } from './host-env/page.ts'
import type { ChaosWindow, Content, View } from './host-env/page.ts'

/**
 * A `DEBUG` value that does not throw but keeps the page busy. This
 * has its own file and its own browser, because a case that finds the
 * fault leaves a renderer that never answers again.
 */

let server:ChaosServer
let browser:Browser

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
})

after(async () => {
    await browser?.close()
    await server?.close()
})

/**
 * How long one connect may take. An ordinary connect takes well under
 * a millisecond, so this is four orders of magnitude of slack for a
 * busy machine. The large draws below need hours, not seconds, in both
 * engines, so no case lands anywhere near the limit.
 */
const GIVE_UP_MS = 10_000

type Timed = View|'gave up'

/** Connect one element while `DEBUG` holds `value`, or is not set. */
async function connect (
    context:BrowserContext,
    inside:Content,
    value:string|null
):Promise<Timed> {
    const page = await definedPage(context, server.url('/defined.html'))
    let timer:NodeJS.Timeout|undefined
    const run = page.evaluate(({ inside, value }) => {
        const host = (window as unknown as ChaosWindow).__host
        if (value !== null) host.set({ kind: 'debug', value })
        const el = host.make(inside)
        document.body.append(el)
        host.clear()
        return host.view(el)
    }, { inside, value })
    // Closing the page rejects the evaluate that never came back.
    run.catch(() => {})
    try {
        return await Promise.race([
            run,
            new Promise<Timed>(resolve => {
                timer = setTimeout(() => resolve('gave up'), GIVE_UP_MS)
            })
        ])
    } finally {
        clearTimeout(timer)
        await page.close()
    }
}

// Catalog, shared-debug-storage-cannot-block-render, input class added
// by the reviewer. `*` is the documented wildcard of `DEBUG`, so a
// value made of wildcards and a name is well formed and has to be cheap
// to match against the eight characters of `md-input`. Each case first
// runs a control on clean storage under the same load.
property('a wildcard DEBUG value does not stall a connect', {
    id: 'shared-debug-storage-cannot-block-render-slow-pattern',
    property: 'shared-debug-storage-cannot-block-render',
    cases: 12
}, async tc => {
    const stars = tc.draw(gs.sampledFrom([1, 6, 120, 400]), 'stars')
    const name = tc.draw(gs.sampledFrom(['x', 'app', 'md-input:']), 'name')
    const inside = tc.draw(content, 'content')
    const context = await newContext(browser)
    try {
        await installHost(context)
        const control = await connect(context, inside, null)
        if (control === 'gave up') {
            throw new Error('the control connect did not return either')
        }
        const seen = await connect(
            context,
            inside,
            '*'.repeat(stars) + name
        )
        if (seen === 'gave up') {
            throw new Error(
                'one connect was still running after ' +
                `${GIVE_UP_MS} ms with ${stars} wildcards in DEBUG`
            )
        }
        assert.equal(seen.toolbars, 1)
        assert.equal(seen.editors, 1)
        assert.deepEqual(seen, control)
    } finally {
        await context.close()
    }
})
