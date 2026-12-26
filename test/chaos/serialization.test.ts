import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    doc,
    launch,
    property
} from './harness/index.ts'
import { run, serContext } from './serialization/page.ts'
import { anyValue } from './serialization/values.ts'

/**
 * Property writes and attribute writes on a forwarded name reach the
 * editor, however the element was made and whenever the definition
 * arrives.
 *
 * The authored children are in `serialization-tree.test.ts`.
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

/** A property value, including what JSON cannot carry. */
type Wire = { t:'string', v:string }|{ t:'number', v:number }|
    { t:'boolean', v:boolean }|{ t:'null' }|{ t:'undefined' }|{ t:'object' }

const wire = gs.oneOf<Wire>(
    gs.record({ t: gs.just('string' as const), v: anyValue }),
    gs.record({
        t: gs.just('number' as const),
        v: gs.integers({ minValue: -10, maxValue: 10 })
    }),
    gs.record({ t: gs.just('boolean' as const), v: gs.booleans() }),
    gs.sampledFrom<Wire>([
        { t: 'null' },
        { t: 'undefined' },
        { t: 'object' }
    ])
)

type Write = { name:string } & (
    { via:'property', value:Wire }|
    { via:'attribute', value:string }|
    { via:'remove' }
)

const FLAGS = ['required', 'disabled', 'readonly', 'autofocus']
const NAMES = [
    'name', 'minlength', 'maxlength', 'placeholder', 'aria-label',
    'aria-labelledby', 'aria-describedby', 'spellcheck', 'input-id',
    ...FLAGS
]

/** One or two names, so that writes to the same one follow each other. */
const someNames = gs.arrays(gs.sampledFrom(NAMES), {
    minSize: 1,
    maxSize: 2
})

function attributeWrites (names:string[]):gs.PrintableGenerator<Write[]> {
    return gs.arrays(attributeWrite(names), { maxSize: 4 })
}

function attributeWrite (names:string[]):gs.PrintableGenerator<Write> {
    const name = gs.sampledFrom(names)
    return gs.oneOf<Write>(
        gs.record({
            name,
            via: gs.just('attribute' as const),
            value: anyValue
        }),
        gs.record({ name, via: gs.just('remove' as const) })
    )
}

function anyWrites (names:string[]):gs.PrintableGenerator<Write[]> {
    return gs.arrays(gs.oneOf<Write>(
        gs.record({
            name: gs.sampledFrom(names),
            via: gs.just('property' as const),
            value: wire
        }),
        attributeWrite(names)
    ), { maxSize: 4 })
}

function decode (value:Wire):unknown {
    if (value.t === 'null') return null
    if (value.t === 'undefined') return undefined
    return value.t === 'object' ? {} : value.v
}

/**
 * What the writes to one name add up to. The last write counts, and
 * where an element that has both an attribute and a property is
 * upgraded or connected, the attribute counts. Once the element is set
 * up, a property write is written to the host's attribute too.
 */
class Model {
    readonly name:string
    attr:string|null = null
    /** A property set on an element that is not upgraded. */
    own:{ value:unknown }|null = null
    value:unknown = null
    /** Whether the element is on the page and upgraded. */
    isLive = false

    constructor (name:string) {
        this.name = name
    }

    write (w:Write, upgraded:boolean) {
        if (w.name !== this.name) return
        if (w.via !== 'property') {
            const next = w.via === 'remove' ? null : w.value
            // Removing an attribute that is not there changes nothing.
            const silent = next === null && this.attr === null
            this.attr = next
            if (!silent) this.value = this.read()
            return
        }
        const value = decode(w.value)
        if (upgraded) {
            this.value = value
            if (this.isLive) this.reflect()
        } else if (this.name === 'autofocus') {
            // This and `spellcheck` are properties of every HTML
            // element, and set the attribute.
            this.attr = value ? '' : null
        } else if (this.name === 'spellcheck') {
            this.attr = String(!!value)
        } else {
            this.own = { value }
        }
    }

    upgrade () {
        this.value = this.own ? this.own.value : null
        this.own = null
        this.connect()
    }

    connect () {
        if (this.attr !== null) this.value = this.read()
        this.isLive = true
        this.reflect()
    }

    /** A flag that is already there keeps the text it has. */
    reflect () {
        const { editor } = this.expected()
        const isKept = FLAGS.includes(this.name) &&
            editor !== null && this.attr !== null
        if (!isKept) this.attr = editor
        this.value = this.read()
    }

    /** What the attribute means. Any value of a flag is true. */
    read ():string|boolean|null {
        return FLAGS.includes(this.name) ? this.attr !== null : this.attr
    }

    /** The host's attribute, and the editor's attribute for it. */
    expected ():{ host:string|null, editor:string|null } {
        const { attr: host, value } = this
        if (FLAGS.includes(this.name)) {
            return { host, editor: value ? '' : null }
        }
        const isUnset = value === null || value === undefined
        return { host, editor: isUnset ? null : String(value) }
    }
}

/** Installed as `window.__write` and `window.__look`. */
function installWrite () {
    const w = window as any
    w.__write = (el:any, w:Write) => {
        if (w.via === 'remove') {
            el.removeAttribute(w.name)
        } else if (w.via === 'attribute') {
            el.setAttribute(w.name, w.value)
        } else if (w.value.t === 'null') {
            el[w.name] = null
        } else if (w.value.t === 'undefined') {
            el[w.name] = undefined
        } else {
            el[w.name] = w.value.t === 'object' ? {} : w.value.v
        }
    }
    w.__look = (el:Element, names:string[]) => {
        const editor = el.querySelector(':scope > markdown-area')!
        return names.map(name => ({
            host: el.getAttribute(name),
            editor: editor.getAttribute(name === 'input-id' ? 'id' : name)
        }))
    }
}

const UPGRADED = ['create', 'import-node', 'parse'] as const
const INERT = ['template-clone', 'dom-parser', 'inert-document'] as const
type Route = typeof UPGRADED[number]|typeof INERT[number]

const routesReached = new Set<string>()

/**
 * Write to an element before it is on the page and after, and read the
 * host and the editor after the first render and after each late write.
 */
async function mirror (route:Route, early:Write[], late:Write[]) {
    await page.evaluate(installWrite)
    const seen = await run(page, ({ route, early, late, names }) => {
        const write = (window as any).__write
        const look = () => (window as any).__look(el, names)
        const template = document.createElement('template')
        template.innerHTML = '<md-input></md-input>'
        const host = document.createElement('div')
        document.body.replaceChildren(host)

        const make:Record<string, ()=>any> = {
            create: () => document.createElement('md-input'),
            'import-node': () => {
                return document.importNode(template.content, true)
                    .firstElementChild
            },
            parse: () => {
                host.innerHTML = '<md-input></md-input>'
                return host.firstElementChild
            },
            'template-clone': () => {
                return (template.content.cloneNode(true) as DocumentFragment)
                    .firstElementChild
            },
            'dom-parser': () => new DOMParser()
                .parseFromString('<md-input></md-input>', 'text/html')
                .body.firstElementChild,
            'inert-document': () => document.implementation
                .createHTMLDocument('').createElement('md-input')
        }
        const el = make[route]()
        for (const w of early) write(el, w)
        if (!host.contains(el)) host.append(el)
        const states = [look()]
        for (const w of late) {
            write(el, w)
            states.push(look())
        }
        const upgraded = el.constructor === customElements.get('md-input')
        return { states, upgraded }
    }, { route, early, late, names: NAMES })
    routesReached.add(route)

    assert.equal(seen.upgraded, true)
    const isUpgraded = (UPGRADED as readonly string[]).includes(route)
    const models = NAMES.map(name => new Model(name))
    models.forEach(model => {
        // A parsed element is on the page before the writes.
        if (route === 'parse') model.connect()
        early.forEach(w => model.write(w, isUpgraded))
        if (!isUpgraded) model.upgrade()
        else if (route !== 'parse') model.connect()
    })
    seen.states.forEach((state:unknown, i:number) => {
        if (i > 0) models.forEach(m => m.write(late[i - 1], true))
        assert.deepEqual(
            state,
            models.map(m => m.expected()),
            `after ${early.length} early and ${i} late writes`
        )
    })
}

// property-write-survives-upgrade. Evidence: the spec, "A property
// assigned before upgrade counts, as microtags reads it". These routes
// need no timing.
property('a property write reaches the editor, however it was made', {
    id: 'property-write-survives-upgrade',
    property: 'property-write-survives-upgrade',
    cases: 300
}, async tc => {
    const names = tc.draw(someNames, 'names')
    await mirror(
        tc.draw(gs.sampledFrom([...UPGRADED, ...INERT]), 'route'),
        tc.draw(anyWrites(names), 'early'),
        tc.draw(anyWrites(names), 'late')
    )
})

// Every write goes to an element that is already upgraded.
property('writes on an upgraded element reach the editor', {
    id: 'property-write-survives-upgrade-upgraded',
    property: 'property-write-survives-upgrade',
    cases: 200
}, async tc => {
    const names = tc.draw(someNames, 'names')
    await mirror(
        tc.draw(gs.sampledFrom(UPGRADED), 'route'),
        tc.draw(anyWrites(names), 'early'),
        tc.draw(anyWrites(names), 'late')
    )
})

// The other half: attribute writes before the upgrade.
property('attribute writes before upgrade are kept', {
    id: 'property-write-survives-upgrade-attributes',
    property: 'property-write-survives-upgrade'
}, async tc => {
    const names = tc.draw(someNames, 'names')
    await mirror(
        tc.draw(gs.sampledFrom(INERT), 'route'),
        tc.draw(attributeWrites(names), 'early'),
        tc.draw(anyWrites(names), 'late')
    )
})

/**
 * Hold the component script at a gate, write from the driver while the
 * element is on the page and not upgraded, then let the script through.
 */
async function heldScript (early:Write[], late:Write[]) {
    const scope = server.scope()
    scope.route('/held.js', {
        type: 'text/javascript; charset=utf-8',
        body: '\n',
        before: 'go'
    })
    const url = scope.route('/index.html', {
        body: doc({
            head: '<script type="module">import "./held.js"; ' +
                'import "/sut.js"</script>',
            body: '<md-input></md-input>'
        })
    })
    const tab = await context.newPage()
    try {
        await tab.goto(url, { waitUntil: 'commit' })
        await scope.gate('go').arrived
        await tab.waitForSelector('md-input', { state: 'attached' })
        await tab.evaluate(installWrite)
        const pending = await run(tab, early => {
            const el = document.querySelector('md-input')
            for (const w of early) (window as any).__write(el, w)
            return !customElements.get('md-input')
        }, early)
        assert.equal(pending, true, 'the writes came before the definition')

        scope.gate('go').open()
        await tab.evaluate(async () => {
            await customElements.whenDefined('md-input')
        })
        const seen = await run(tab, ({ late, names }) => {
            const { __write: write, __look: look } = window as any
            const el = document.querySelector('md-input')
            const first = look(el, names)
            for (const w of late) write(el, w)
            return { first, last: look(el, names) }
        }, { late, names: NAMES })

        const models = NAMES.map(name => new Model(name))
        models.forEach(model => {
            early.forEach(w => model.write(w, false))
            model.upgrade()
        })
        assert.deepEqual(seen.first, models.map(m => m.expected()))
        models.forEach(m => late.forEach(w => m.write(w, true)))
        assert.deepEqual(seen.last, models.map(m => m.expected()))
    } finally {
        await tab.close()
        scope.dispose()
    }
}

// The delivery race of the same catalog entry. The gate makes the
// timing an input: the early writes always land before the definition.
property('a property write made while the script loads is kept', {
    id: 'property-write-survives-upgrade-held-script',
    property: 'property-write-survives-upgrade',
    cases: 40
}, async tc => {
    const names = tc.draw(someNames, 'names')
    await heldScript(
        tc.draw(anyWrites(names), 'early'),
        tc.draw(anyWrites(names), 'late')
    )
})

property('attribute writes made while the script loads are kept', {
    id: 'property-write-survives-upgrade-held-attributes',
    property: 'property-write-survives-upgrade',
    cases: 25
}, async tc => {
    const names = tc.draw(someNames, 'names')
    await heldScript(
        tc.draw(attributeWrites(names), 'early'),
        tc.draw(anyWrites(names), 'late')
    )
})

test('every creation route was reached', t => {
    // A replay or a name filter keeps the properties from running.
    if (!routesReached.size || process.env.CHAOS_REPRO) {
        return t.skip('the properties did not run')
    }
    for (const route of INERT) assert.ok(routesReached.has(route), route)
    for (const route of UPGRADED) assert.ok(routesReached.has(route), route)
})
