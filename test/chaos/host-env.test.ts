import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
import * as gs from '@hegeldev/hegel/generators'
import {
    buildSut,
    ChaosServer,
    doc,
    launch,
    newContext,
    property
} from './harness/index.ts'
import {
    content,
    contentHtml,
    debugValue,
    definedPage,
    installHost,
    wildcardList
} from './host-env/page.ts'
import type {
    ChaosWindow,
    Content,
    StorageState,
    View
} from './host-env/page.ts'

/**
 * Host environment properties: debug storage and Trusted Types.
 *
 * The component reads no storage. The oracle is a second instance:
 * the same operations run first on one that sees clean storage, then
 * on one that sees the drawn storage states, and a page has to observe
 * the same thing at every step.
 */

const TT = "require-trusted-types-for 'script'"
/** The policies the element has to work under. */
const POLICIES = [TT, `${TT}; trusted-types microtags markdown-area`]

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page
/** A page for each of `POLICIES`, component defined. */
let enforcing:Page[]

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    await installHost(context)
    page = await definedPage(context, server.url('/defined.html'))
    server.route('/sut.iife.js', {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut({ format: 'iife' })
    })
    enforcing = await Promise.all(POLICIES.map((csp, i) => {
        const path = `/enforcing-${i}.html`
        server.route(path, {
            headers: { 'content-security-policy': csp },
            body: doc({
                head: '<script type="module" src="/sut.js"></script>'
            })
        })
        return definedPage(context, server.url(path))
    }))
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

type Op =
    |{ op:'storage', state:StorageState }
    |{ op:'clear' }
    |{ op:'connect' }
    |{ op:'remove' }
    |{ op:'settle' }
    |{ op:'attribute', name:string, value:string|null }

interface Seen extends View {
    connected:boolean;
    /** Uncaught errors so far. A connect reports its errors there. */
    errors:number;
}

interface Step {
    op:string;
    clean:Seen;
    seen:Seen;
}

/**
 * Run the operations on both instances and return what a page can
 * observe after each one.
 */
function twins (inside:Content, ops:Op[]):Promise<Step[]> {
    return page.evaluate(async ({ inside, ops }) => {
        const w = window as unknown as ChaosWindow
        const host = w.__host
        const run = async (faulty:boolean) => {
            host.clear()
            document.body.replaceChildren()
            const before = w.__chaos.errors.length
            const el = host.make(inside)
            const seen:Seen[] = []
            for (const o of ops) {
                if (o.op === 'storage') {
                    if (faulty) host.set(o.state)
                } else if (o.op === 'clear') {
                    host.clear()
                } else if (o.op === 'connect') {
                    document.body.append(el)
                } else if (o.op === 'remove') {
                    el.remove()
                } else if (o.op === 'settle') {
                    // Only a removal that lasts tears the setup down.
                    await new Promise(resolve => setTimeout(resolve, 0))
                } else if (o.value === null) {
                    el.removeAttribute(o.name)
                } else {
                    el.setAttribute(o.name, o.value)
                }
                seen.push({
                    ...host.view(el),
                    connected: el.isConnected,
                    errors: w.__chaos.errors.length - before
                })
            }
            host.clear()
            document.body.replaceChildren()
            return seen
        }
        const clean = await run(false)
        const seen = await run(true)
        return ops.map((o, i) => ({
            op: o.op,
            clean: clean[i],
            seen: seen[i]
        }))
    }, { inside, ops })
}

function sameSteps (steps:Step[]) {
    steps.forEach((step, i) => {
        const at = `after step ${i + 1} (${step.op})`
        assert.deepEqual(step.seen, step.clean, at)
        assert.equal(step.seen.errors, 0, at)
        if (!step.seen.connected) return
        assert.equal(step.seen.toolbars, 1, at)
        assert.equal(step.seen.editors, 1, at)
    })
}

const debugState = gs.record({
    kind: gs.just('debug' as const),
    value: debugValue
})

const blockedState = gs.sampledFrom([
    { kind: 'denied' },
    { kind: 'getItem-throws' }
] as StorageState[])

const quietState = gs.oneOf(
    gs.record({ kind: gs.just('debug' as const), value: wildcardList }),
    gs.just({ kind: 'null' } as StorageState)
)

function opsWith (state:gs.PrintableGenerator<StorageState>) {
    return gs.arrays(gs.oneOf<Op>(
        gs.record({ op: gs.just('connect' as const) }),
        gs.record({ op: gs.just('storage' as const), state }),
        gs.record({ op: gs.just('clear' as const) }),
        gs.record({ op: gs.just('remove' as const) }),
        gs.record({ op: gs.just('settle' as const) }),
        gs.record({
            op: gs.just('attribute' as const),
            name: gs.sampledFrom(['placeholder', 'disabled', 'input-id']),
            value: gs.oneOf(gs.none(), gs.text({ maxSize: 6 }))
        })
    ), { minSize: 1, maxSize: 8 })
}

// Catalog, shared-debug-storage-cannot-block-render: a connected
// md-input renders the same whatever the debug storage state. This is
// the full domain: every state, every operation order.
property('an instance does not depend on debug storage', {
    id: 'shared-debug-storage-cannot-block-render',
    property: 'shared-debug-storage-cannot-block-render'
}, async tc => {
    const inside = tc.draw(content, 'content')
    const ops = tc.draw(opsWith(gs.oneOf(
        debugState,
        blockedState,
        quietState
    )), 'ops')
    sameSteps(await twins(inside, ops))
})

// The same property with storage that can always be read. Here only
// the text of `DEBUG` varies.
property('an instance does not depend on the DEBUG string', {
    id: 'shared-debug-storage-cannot-block-render-debug-string',
    property: 'shared-debug-storage-cannot-block-render'
}, async tc => {
    const inside = tc.draw(content, 'content')
    const ops = tc.draw(opsWith(debugState), 'ops')
    sameSteps(await twins(inside, ops))
})

// `DEBUG` is a short, well formed list of names and wildcards, or
// storage is absent. Turning logging on or off must not change what an
// instance renders.
property('valid logging settings do not change an instance', {
    id: 'shared-debug-storage-cannot-block-render-valid-setting',
    property: 'shared-debug-storage-cannot-block-render'
}, async tc => {
    const inside = tc.draw(content, 'content')
    const ops = tc.draw(opsWith(quietState), 'ops')
    sameSteps(await twins(inside, ops))
})

const injected = new Set<string>()

// Catalog, same entry: "md-input recovered by reconnect after debug
// storage fault cleared". The connect under the fault renders already,
// and a reconnect on clean storage changes nothing.
property('an instance outlives a storage fault', {
    id: 'shared-debug-storage-cannot-block-render-recovery',
    property: 'shared-debug-storage-cannot-block-render'
}, async tc => {
    const inside = tc.draw(content, 'content')
    const state = tc.draw(gs.oneOf(debugState, blockedState), 'state')
    const lasting = tc.draw(gs.booleans(), 'lasting')
    const out = await page.evaluate(async ({ inside, state, lasting }) => {
        const w = window as unknown as ChaosWindow
        const host = w.__host
        const run = async (faulty:boolean) => {
            host.clear()
            document.body.replaceChildren()
            const before = w.__chaos.errors.length
            const el = host.make(inside)
            if (faulty) host.set(state)
            const probe = host.probe()
            document.body.append(el)
            const connected = host.view(el)
            host.clear()
            el.remove()
            if (lasting) {
                await new Promise(resolve => setTimeout(resolve, 0))
            }
            document.body.append(el)
            const reconnected = host.view(el)
            document.body.replaceChildren()
            const errors = w.__chaos.errors.length - before
            return { probe, connected, reconnected, errors }
        }
        return { clean: await run(false), seen: await run(true) }
    }, { inside, state, lasting })
    const { clean, seen } = out
    // What a script on the page got from storage at the connect.
    assert.deepEqual(seen.probe, state)
    injected.add(seen.probe.kind)
    assert.equal(seen.errors, 0)
    for (const view of [seen.connected, seen.reconnected]) {
        assert.equal(view.toolbars, 1)
        assert.equal(view.editors, 1)
    }
    assert.deepEqual(seen.connected, clean.connected)
    assert.deepEqual(seen.reconnected, clean.reconnected)
})

test('host-env anchor: every storage fault covered a connect', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    assert.deepEqual(
        [...injected].sort(),
        ['debug', 'denied', 'getItem-throws']
    )
})

/** A classic script that gives the page a pass-through default policy. */
const DEFAULT_POLICY = '<script>trustedTypes.createPolicy("default", ' +
    '{ createHTML: html => html })</script>'

/**
 * When the element is defined: before the parser reaches the hosts, or
 * after it finished with them.
 */
const TIMINGS = ['before', 'after'] as const

interface TtCase {
    inside:Content;
    timing:typeof TIMINGS[number];
    csp?:string;
    head?:string;
}

/** Server markup of a host and of a bare editor with this text. */
function serverMarkup (text:string):Promise<string[]> {
    return page.evaluate(text => {
        return ['md-input', 'markdown-area'].map(tag => {
            const element = customElements.get(tag) as unknown as {
                render (props:object, opts:{ children:string }):string;
            }
            return element.render({}, { children: text })
        })
    }, text)
}

/**
 * Load a document that holds an empty host, a host with content, server
 * markup and a host made by a script, each beside a bare twin. Read
 * every pair, make its text bold and type into it.
 */
async function ttPage (c:TtCase) {
    const inner = contentHtml(c.inside)
    const [servedHost, servedTwin] = await serverMarkup(c.inside.text)
    const pairs = [
        '<md-input></md-input><markdown-area></markdown-area>',
        `<md-input>${inner}</md-input>` +
            `<markdown-area>${inner}</markdown-area>`,
        servedHost + servedTwin
    ].map(pair => `<section>${pair}</section>`).join('')
    const script = c.timing === 'before' ?
        '<script src="/sut.iife.js"></script>' :
        '<script type="module" src="/sut.js"></script>'
    const scope = server.scope()
    const tt = await context.newPage()
    try {
        await tt.goto(scope.route('/index.html', {
            headers: c.csp ? { 'content-security-policy': c.csp } : {},
            body: doc({ head: (c.head ?? '') + script, body: pairs })
        }))
        return await tt.evaluate(async inside => {
            const w = window as unknown as ChaosWindow
            await customElements.whenDefined('md-input')
            const settle = async () => {
                await new Promise(resolve => requestAnimationFrame(resolve))
                await new Promise(resolve => setTimeout(resolve, 0))
            }
            const section = document.createElement('section')
            const made = document.createElement('markdown-area')
            made.append(...w.__host.make(inside).childNodes)
            section.append(w.__host.make(inside), made)
            document.body.append(section)
            await settle()

            const seen = Array.from(
                document.querySelectorAll('section'),
                ({ children: [host, twin] }) => {
                    const area = twin as MarkdownAreaElement
                    const bold = host.querySelector<HTMLElement>(
                        '[data-command="bold"]'
                    )!
                    return {
                        rendered: w.__chaos.rendered(host) &&
                            host.childNodes.length === 2,
                        host: w.__host.use(
                            host.querySelector('markdown-area')!,
                            () => bold.click()
                        ),
                        twin: w.__host.use(area, () => area.format('bold'))
                    }
                }
            )
            // Violation events are queued as tasks.
            await settle()
            return { seen, errors: w.__chaos.errors }
        }, c.inside)
    } finally {
        await tt.close()
        scope.dispose()
    }
}

/** What the page has to hold, with or without a policy. */
function worksAsTwin ({ seen, errors }:Awaited<ReturnType<typeof ttPage>>) {
    assert.deepEqual(errors, [])
    assert.equal(seen.length, 4)
    for (const pair of seen) {
        assert.equal(pair.rendered, true)
        assert.deepEqual(pair.host, pair.twin)
        const [first, bold, typed] = pair.host
        assert.notEqual(bold.value, first.value)
        assert.notEqual(typed.value, bold.value)
    }
}

/**
 * Content for a page's own markup. A parser drops NUL, and what is left
 * can be only whitespace.
 */
const parsedContent = content.map(({ kind, text }) => ({
    kind,
    text: text.replaceAll('\0', '').trim()
}))

// Catalog, renders-under-trusted-types: on an enforcing page every kind
// of host renders, takes its content, formats and edits, throws nothing
// and causes no violation. One oracle is the bare twin beside each host,
// the other is the same document without the header.
property('a page that enforces Trusted Types gets a working element', {
    id: 'renders-under-trusted-types',
    property: 'renders-under-trusted-types',
    cases: 30
}, async tc => {
    const c = {
        inside: tc.draw(parsedContent, 'content'),
        timing: tc.draw(gs.sampledFrom(TIMINGS), 'timing')
    }
    const csp = tc.draw(gs.sampledFrom(POLICIES), 'csp')
    const plain = await ttPage(c)
    const seen = await ttPage({ ...c, csp })
    worksAsTwin(seen)
    assert.deepEqual(seen, plain)
})

// Steps around renders-under-trusted-types.md: the host installs a
// default policy that passes HTML through. It changes nothing.
property('a default policy does not get in the way', {
    id: 'renders-under-trusted-types-default-policy',
    property: 'renders-under-trusted-types',
    cases: 30
}, async tc => {
    const c = {
        inside: tc.draw(parsedContent, 'content'),
        timing: tc.draw(gs.sampledFrom(TIMINGS), 'timing')
    }
    const csp = tc.draw(gs.sampledFrom([
        TT,
        `${TT}; trusted-types microtags markdown-area default`
    ]), 'csp')
    const plain = await ttPage(c)
    const seen = await ttPage({ ...c, csp, head: DEFAULT_POLICY })
    worksAsTwin(seen)
    assert.deepEqual(seen, plain)
})

// The content stays what the bare twin has when the page goes on to
// edit, change attributes and move the element under the policy.
property('content survives use under Trusted Types', {
    id: 'renders-under-trusted-types-content-survives',
    property: 'renders-under-trusted-types'
}, async tc => {
    const inside = tc.draw(content, 'content')
    const steps = tc.draw(gs.arrays(gs.sampledFrom([
        'use', 'move', 'reconnect', 'attribute', 'clone'
    ] as const), { maxSize: 5 }), 'steps')
    const target = enforcing[tc.draw(
        gs.integers({ minValue: 0, maxValue: POLICIES.length - 1 }),
        'policy'
    )]
    const out = await target.evaluate(async ({ inside, steps }) => {
        const w = window as unknown as ChaosWindow
        const run = async (tag:'md-input'|'markdown-area') => {
            const isTwin = tag === 'markdown-area'
            let el:HTMLElement = document.createElement(tag)
            el.append(...w.__host.make(inside).childNodes)
            document.body.replaceChildren(el)
            const editor = () => (isTwin ?
                el :
                el.querySelector('markdown-area')
            ) as MarkdownAreaElement
            const read = () => ({
                value: editor().value,
                defaultValue: editor().defaultValue,
                placeholder: editor().getAttribute('placeholder'),
                whole: isTwin || w.__chaos.rendered(el)
            })
            const seen = [read()]
            for (const step of steps) {
                if (step === 'use') {
                    w.__host.use(editor(), () => {
                        if (isTwin) editor().format('bold')
                        else {
                            el.querySelector<HTMLElement>(
                                '[data-command="bold"]'
                            )!.click()
                        }
                    })
                } else if (step === 'attribute') {
                    el.setAttribute('placeholder', 'p')
                } else if (step === 'clone') {
                    const copy = el.cloneNode(true) as HTMLElement
                    el.replaceWith(copy)
                    el = copy
                } else {
                    el.remove()
                    // Only a removal that lasts tears the setup down.
                    if (step === 'reconnect') {
                        await new Promise(resolve => setTimeout(resolve, 0))
                    }
                    document.body.append(el)
                }
                seen.push(read())
            }
            return seen
        }
        const twin = await run('markdown-area')
        const host = await run('md-input')
        // Violation events are queued as tasks.
        await new Promise(resolve => setTimeout(resolve, 0))
        return { twin, host, errors: w.__chaos.errors.splice(0) }
    }, { inside, steps })
    assert.deepEqual(out.errors, [])
    assert.deepEqual(out.host, out.twin)
})

// Without this the properties could pass on a page that enforces
// nothing, or beside a twin that does not work either.
test('host-env anchor: Trusted Types was enforced', {
    skip: !!process.env.CHAOS_REPRO
}, async () => {
    for (const target of enforcing) {
        const seen = await target.evaluate(async () => {
            const w = window as unknown as ChaosWindow
            const twin = document.createElement(
                'markdown-area'
            ) as MarkdownAreaElement
            twin.append('words')
            document.body.replaceChildren(twin)
            twin.setSelectionRange(0, 5)
            twin.format('bold')
            await new Promise(resolve => setTimeout(resolve, 0))
            const errors = w.__chaos.errors.splice(0)
            let isBlocked = false
            try {
                document.createElement('div').innerHTML = '<b>x</b>'
            } catch {
                isBlocked = true
            }
            await new Promise(resolve => setTimeout(resolve, 0))
            const reported = w.__chaos.errors.splice(0).map(e => e.kind)
            return { value: twin.value, errors, isBlocked, reported }
        })
        assert.deepEqual(seen, {
            value: '**words**',
            errors: [],
            isBlocked: true,
            reported: ['csp']
        })
    }
})
