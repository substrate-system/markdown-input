import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import { ChaosServer, launch, property } from './harness/index.ts'
import { run, serContext } from './serialization/page.ts'
import type { SerHelpers, Spec } from './serialization/page.ts'
import * as trees from './serialization/trees.ts'

/**
 * Content that is inert as authored stays inert when the element
 * upgrades, and the editor reads it as the bare twin does.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await serContext(browser)
    page = await context.newPage()
    await page.goto(server.url('/defined.html'))
    await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
    })
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

const hiddenReached = new Set<string>()

interface Seen {
    /** Probes that ran. */
    fired:string[];
    /** Elements that can run script, once everything has settled. */
    active:number;
    /** Every such element that was in the page at any time. */
    ever:number;
    value:string|null;
    defaultValue:string|null;
}

/**
 * Show the content in an element that is not defined, in a bare
 * `<markdown-area>` and in an `<md-input>`, one after the other.
 */
function activates (
    source:{ spec:Spec }|{ markup:string }
):Promise<{ baseline:Seen, twin:Seen, host:Seen }> {
    return run(page, async source => {
        const ser = (window as any).__ser as SerHelpers
        const chaos = (window as any).__chaos

        async function go (tag:string):Promise<Seen> {
            chaos.fired.length = 0
            const place = document.createElement('div')
            document.body.replaceChildren(place)
            const watch = ser.watchActive(place)
            if ('spec' in source) {
                const el = document.createElement(tag)
                el.append(ser.build(source.spec))
                place.append(el)
            } else {
                // No end tag: open raw text would take it for content.
                place.innerHTML = `<${tag}>${source.markup}`
            }
            await ser.settle()
            const editor = place.querySelector('markdown-area') as any
            return {
                fired: chaos.fired.slice(),
                active: ser.active(place).length,
                ever: watch.stop(),
                value: editor?.value ?? null,
                defaultValue: editor?.defaultValue ?? null
            }
        }
        return {
            baseline: await go('md-twin'),
            twin: await go('markdown-area'),
            host: await go('md-input')
        }
    }, source)
}

/** What holds for any content, inert as authored or not. */
function assertNothingAdded (
    { baseline, twin, host }:Awaited<ReturnType<typeof activates>>
) {
    assert.ok(host.active <= baseline.active, 'no active element is added')
    assert.ok(host.ever <= baseline.ever,
        'no active element is there for a moment')
    assert.equal(typeof host.value, 'string', 'there is an editor')
    assert.equal(host.value, twin.value)
    assert.equal(host.defaultValue, twin.defaultValue)
}

async function staysInert (spec:Spec) {
    const seen = await activates({ spec })
    assert.deepEqual(seen.baseline.fired, [], 'inert as authored')
    if (spec.k === 'el') hiddenReached.add(spec.tag)
    assert.deepEqual(seen.host.fired, [], 'inert content ran')
    assertNothingAdded(seen)
}

// captured-content-reparse-adds-no-active-nodes. Evidence: the content
// is inert in the same page in any other element. A page that fills a
// node through `textContent` has done the safe thing.
property('text in a raw-text child stays inert', {
    id: 'captured-content-reparse-adds-no-active-nodes-raw-text',
    property: 'captured-content-reparse-adds-no-active-nodes',
    cases: 200
}, async tc => {
    await staysInert(tc.draw(trees.hiddenInRawText, 'child'))
})

// Only comment data is hostile.
property('comment data in a child stays inert', {
    id: 'captured-content-reparse-adds-no-active-nodes-comment',
    property: 'captured-content-reparse-adds-no-active-nodes',
    cases: 200
}, async tc => {
    await staysInert(tc.draw(trees.hiddenInComment, 'child'))
})

// Text and attributes that serialization escapes.
property('escaped text and attributes in a child stay inert', {
    id: 'captured-content-reparse-adds-no-active-nodes-escaped',
    property: 'captured-content-reparse-adds-no-active-nodes',
    cases: 200
}, async tc => {
    await staysInert(tc.draw(trees.hiddenInEscaped, 'child'))
})

// Page markup alone, with no DOM building. Some of this markup runs
// its probe as authored, so only what the baseline did not run counts.
property('markup that is inert as authored stays inert', {
    id: 'captured-content-reparse-adds-no-active-nodes-parsed',
    property: 'captured-content-reparse-adds-no-active-nodes',
    cases: 2000
}, async tc => {
    const markup = tc.draw(trees.mutationMarkup, 'markup')
    const seen = await activates({ markup })
    const inert = seen.baseline.fired.length === 0
    tc.event(inert ? 'inert' : 'active as authored')
    if (inert) {
        hiddenReached.add('parsed')
        assert.deepEqual(seen.host.fired, [], 'inert markup ran')
    }
    assertNothingAdded(seen)
})

test('hidden content of each kind was reached', t => {
    // A replay or a name filter keeps the properties from running.
    if (!hiddenReached.size || process.env.CHAOS_REPRO) {
        return t.skip('the properties did not run')
    }
    for (const kind of ['style', 'div', 'parsed']) {
        assert.ok(hiddenReached.has(kind), kind)
    }
})
