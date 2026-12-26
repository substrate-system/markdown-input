import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import { ChaosServer, launch, property } from './harness/index.ts'
import {
    blankAt,
    children,
    contentMatchesTwin,
    drawSplit,
    eagerForm,
    insideChild,
    layout,
    matchesTwin,
    prerendered,
    run,
    timingContext
} from './load-timing/lib.ts'
import type {
    Child,
    Form,
    Observed,
    Schedule
} from './load-timing/lib.ts'

/**
 * When the definition arrives relative to the bytes of the document.
 * The oracle is a bare `<markdown-area>` with the same content under
 * the same timing.
 *
 * Properties: definition-timing-confluence and
 * mid-parse-upgrade-conserves-content.
 */

/** The machine may be shared, so only a real hang should time out. */
const SLOW = 3_600_000

let server:ChaosServer
let browser:Browser
let context:BrowserContext

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await timingContext(browser)
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

/** Parse states that some case has really visited. */
const reached = new Set<string>()

/**
 * Classify a case from the offset that was sent, and cross-check with
 * what the page saw when the definition ran.
 */
function anchor (s:Schedule, seen:Observed):string {
    assert.equal(seen.definitions.length, 1)
    const [def] = seen.definitions
    const label = s.define === 'before' ?
        'before-tag' :
        s.define === 'after' ?
            'after-parse' :
            s.split < s.markup.hostOpen ?
                'before-tag' :
                insideChild(s.markup, s.split) ?
                    'inside-child' :
                    'between-children'
    assert.equal(def.host, label !== 'before-tag')
    assert.equal(def.sentinel, label === 'after-parse')
    assert.equal(def.readyState === 'loading', label !== 'after-parse')
    reached.add(label)
    return label
}

/** Run a case beside its bare twin, and classify it. */
async function parity (kids:Child[], s:Schedule):Promise<string> {
    return anchor(s, await contentMatchesTwin(server, context, kids, s))
}

// Catalog: definition-timing-confluence. Full domain: any split, any
// load form, bare text and comments between the children.
property('the editor matches its twin whenever the definition arrives', {
    id: 'definition-timing-confluence',
    property: 'definition-timing-confluence',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const define = tc.draw(
        gs.sampledFrom(['before', 'split', 'after'] as const),
        'define'
    )
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => {
        return define !== 'split' || !blankAt(markup, at)
    })
    tc.event(await parity(kids, { markup, form, split, define }))
})

// The host exists and at least one complete child was parsed when the
// definition runs, and no child is open.
property('a definition between two children matches the twin', {
    id: 'definition-timing-confluence-between-children',
    property: 'definition-timing-confluence',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children({ minSize: 2 }), 'children')
    const form = tc.draw(eagerForm, 'form')
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => {
        return at >= markup.spans[0].end && !insideChild(markup, at)
    })
    tc.event(await parity(kids, { markup, form, split, define: 'split' }))
})

// Once parsing is over, neither the load form nor the chunking may
// matter. The deferred form is included with its script delivered at
// any point.
property('after parsing, load form and chunking do not matter', {
    id: 'definition-timing-confluence-after-parse',
    property: 'definition-timing-confluence',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(gs.sampledFrom<Form>([
        'deferred', 'import', 'injected', 'async'
    ]), 'form')
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup)
    const define = form === 'deferred' ?
        tc.draw(
            gs.sampledFrom(['after', 'before', 'split'] as const),
            'delivered'
        ) :
        'after'

    const seen = await contentMatchesTwin(server, context, kids, {
        markup, form, split, define
    })
    assert.equal(seen.definitions[0].sentinel, true)
})

// A saved or server-rendered page contains the component's own output.
// The twin is the served editor without the element around it.
property('rendered markup served again upgrades in place', {
    id: 'definition-timing-confluence-prerendered',
    property: 'definition-timing-confluence',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const define = tc.draw(
        gs.sampledFrom(['before', 'split', 'after'] as const),
        'define'
    )
    const plain = layout(kids, { form: 'deferred' })
    const first = await run(server, context, {
        markup: plain,
        form: 'deferred',
        split: plain.hostStart,
        define: 'after'
    })
    const served = prerendered(form, first.html)
    const split = drawSplit(tc, served.markup)
    const s = { markup: served.markup, form, split, define }
    const seen = await matchesTwin(
        server, context, s, served.twinOf(s)
    )
    assert.equal(seen.servedEditor, true, 'the served editor was replaced')
    tc.event(anchor(s, seen))
})

// Catalog: mid-parse-upgrade-conserves-content. The definition arrives
// anywhere in the host, a half-parsed child included.
property('an upgrade during parsing matches the bare twin', {
    id: 'mid-parse-upgrade-conserves-content',
    property: 'mid-parse-upgrade-conserves-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => !blankAt(markup, at))
    tc.event(await parity(kids, { markup, form, split, define: 'split' }))
})

// The definition is there before the host's tag is parsed, or it
// arrives while none of the children is open.
property('an upgrade with no child open matches the bare twin', {
    id: 'mid-parse-upgrade-conserves-content-no-open-child',
    property: 'mid-parse-upgrade-conserves-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const define = tc.draw(
        gs.sampledFrom(['before', 'split'] as const),
        'define'
    )
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => {
        return !insideChild(markup, at) &&
            (define === 'before' || !blankAt(markup, at))
    })
    tc.event(await parity(kids, { markup, form, split, define }))
})

// The catalog's `Sometimes` anchors.
test('every definition order was visited', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual([...reached].sort(), [
        'after-parse', 'before-tag', 'between-children', 'inside-child'
    ])
})
