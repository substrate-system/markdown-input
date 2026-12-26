import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import { ChaosServer, launch, property } from './harness/index.ts'
import {
    RECONNECTS,
    blankAt,
    children,
    contentMatchesTwin,
    drawSplit,
    eagerForm,
    insideChild,
    layout,
    missing,
    op,
    run,
    timingContext
} from './load-timing/lib.ts'
import type { Child, Op, Schedule } from './load-timing/lib.ts'

/**
 * host-operations-during-streaming-conserve-content.
 *
 * The response is parked at a drawn byte offset, the host element is
 * operated on, and then the rest of the document is sent. The bare twin
 * goes through the same steps, and the two editors have to agree. The
 * original element is compared, since a clone would hide a loss.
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

const reached = new Set<string>()

const ops = gs.arrays(op, { maxSize: 3 })
const someOps = gs.arrays(op, { minSize: 1, maxSize: 3 })
const quiet = gs.arrays(gs.sampledFrom<Op>([
    'attribute', 'clone', 'type', 'remove'
]), { maxSize: 3 })

function noteReached (s:Schedule, hostAtSplit:boolean) {
    const live = s.define === 'before' ?
        [...s.pre ?? [], ...s.post ?? []] :
        s.define === 'split' ? s.post ?? [] : []
    if (!hostAtSplit || !live.length) return
    reached.add('operation after upgrade, before the end tag')
    if (insideChild(s.markup, s.split) &&
        live.some(name => RECONNECTS.has(name))) {
        reached.add('reconnect while a child was half parsed')
    }
}

async function parity (kids:Child[], s:Schedule) {
    const seen = await contentMatchesTwin(server, context, kids, s)
    noteReached(s, seen.hostAtSplit)
}

// Catalog: the full domain of schedules.
property('host operations during streaming match the twin', {
    id: 'host-operations-during-streaming-conserve-content',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const define = tc.draw(
        gs.sampledFrom(['after', 'before', 'split'] as const),
        'define'
    )
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => {
        return define !== 'split' || !blankAt(markup, at)
    })
    const pre = tc.draw(ops, 'pre')
    const post = tc.draw(ops, 'post')
    const late = tc.draw(ops, 'late')
    await parity(kids, { markup, form, define, split, pre, post, late })
})

// The park is never inside a child, and the definition comes before
// the tag.
property('operations between two children match the twin', {
    id: 'host-operations-during-streaming-conserve-content-between',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children({ minSize: 1 }), 'children')
    const form = tc.draw(eagerForm, 'form')
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => !insideChild(markup, at))
    const post = tc.draw(someOps, 'post')
    const late = tc.draw(ops, 'late')
    await parity(kids, { markup, form, define: 'before', split, post, late })
})

// The other way to a partial capture: the definition itself arrives
// between two children, and the host is moved later.
property('operations after an upgrade between children match', {
    id: 'host-operations-during-streaming-conserve-content-upgraded',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children({ minSize: 2 }), 'children')
    const form = tc.draw(eagerForm, 'form')
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => {
        return at >= markup.spans[0].end && !insideChild(markup, at)
    })
    const post = tc.draw(ops, 'post')
    const late = tc.draw(ops, 'late')
    await parity(kids, { markup, form, define: 'split', split, post, late })
})

// Nothing connects the host again while the document streams or later.
property('operations that do not reconnect match the twin', {
    id: 'host-operations-during-streaming-conserve-content-quiet',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const define = tc.draw(
        gs.sampledFrom(['after', 'before', 'split'] as const),
        'define'
    )
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup, at => {
        return define !== 'split' || !blankAt(markup, at)
    })
    const pre = tc.draw(quiet, 'pre')
    const post = tc.draw(quiet, 'post')
    const late = tc.draw(quiet, 'late')
    await parity(kids, { markup, form, define, split, pre, post, late })
})

// Control: the same operations after the response has finished. If this
// fails, a difference above does not need streaming.
property('operations after the response finished match the twin', {
    id: 'host-operations-during-streaming-conserve-content-late',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const define = tc.draw(
        gs.sampledFrom(['after', 'before'] as const),
        'define'
    )
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup)
    const late = tc.draw(someOps, 'late')
    await parity(kids, { markup, form, define, split, late })
})

// Control: the same schedules on an element that is never defined. If
// this fails, the operations themselves lose content.
property('an undefined element keeps every child', {
    id: 'host-operations-during-streaming-conserve-content-inert',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const form = tc.draw(eagerForm, 'form')
    const markup = layout(kids, { form })
    const split = drawSplit(tc, markup)
    const pre = tc.draw(ops, 'pre')
    const late = tc.draw(ops, 'late')
    const seen = await run(server, context, {
        markup, form, define: 'never', split, pre, late
    })
    assert.deepEqual(missing(markup.tokens, seen.hostText), [])
})

const ONE_CHILD:Child[] = [
    { sep: '', node: { tag: 'b', pad: '', kids: [] } }
]

test('a node the page adds after loading stays in the host', async () => {
    const markup = layout(ONE_CHILD, { form: 'import' })
    const s:Schedule = {
        markup, form: 'import', split: markup.hostStart, define: 'before'
    }
    const plain = await run(server, context, s)
    const added = await run(server, context, {
        ...s, late: ['append-child']
    })
    assert.equal(plain.nodes, 2)
    assert.equal(added.nodes, 3)
    assert.equal(added.value, plain.value)
})

test('a host removed while loading moves no more nodes', async () => {
    const markup = layout(ONE_CHILD, { form: 'import' })
    const seen = await run(server, context, {
        markup,
        form: 'import',
        split: markup.hostOpen,
        define: 'before',
        post: ['remove']
    })
    assert.equal(seen.hostAtSplit, true)
    // the toolbar, the editor and the child the parser added later
    assert.equal(seen.detachedNodes, 3)
})

/** A child that moves its host, once per document, when it connects. */
const MOVER = `<script>customElements.define('x-mover',
class extends HTMLElement {
    connectedCallback () {
        const host = this.closest('md-input')
        if (window.moved || !host) return
        // upgraded, and nothing inside this child is parsed yet
        window.moved = host.matches(':defined') &&
            !this.childNodes.length
        document.getElementById('other').append(host)
    }
})</script>`

// Unsupported content, so nothing is said about its text. No chunking
// is needed: the parser connects a custom element at its start tag, so a
// child that moves its host is always open.
property('a child that moves its host leaves one of each part', {
    id: 'host-operations-during-streaming-conserve-content-mover',
    property: 'host-operations-during-streaming-conserve-content',
    timeoutMs: SLOW
}, async tc => {
    const kids = tc.draw(children(), 'children')
    const at = tc.draw(
        gs.integers({ minValue: 0, maxValue: kids.length }),
        'moverAt'
    )
    const form = tc.draw(eagerForm, 'form')
    const mover = {
        sep: '',
        node: { tag: 'x-mover', pad: '', kids: [] }
    }
    const all = [...kids.slice(0, at), mover, ...kids.slice(at)]
    const markup = layout(all, { form, head: MOVER })
    const seen = await run(server, context, {
        markup, form, split: markup.hostStart, define: 'before'
    })
    assert.deepEqual(seen.errors, [])
    assert.equal(seen.allRendered, true)
    assert.equal(seen.moved, true)
    reached.add('child moved the host while open')
})

// The catalog's `Sometimes` anchors.
test('every risky interleaving was visited', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual([...reached].sort(), [
        'child moved the host while open',
        'operation after upgrade, before the end tag',
        'reconnect while a child was half parsed'
    ])
})
