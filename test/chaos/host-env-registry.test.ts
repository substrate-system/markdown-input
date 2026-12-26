import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContext } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    buildSut,
    doc,
    launch,
    newContext,
    property
} from './harness/index.ts'
import { FOREIGN } from './host-env/foreign.ts'
import type { Foreign } from './host-env/foreign.ts'
import type { ChaosWindow } from './host-env/page.ts'

/**
 * exported-class-matches-registry: one copy of the module exports the
 * registered class, and a copy that finds the name taken is inert.
 * A definition lasts as long as its document, so every case loads a
 * new one.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    context.setDefaultTimeout(180_000)
    const type = 'text/javascript; charset=utf-8'
    const entry = fileURLToPath(
        new URL('./host-env/v2.ts', import.meta.url)
    )
    server.route('/v1.js', { type, body: await buildSut() })
    server.route('/v2.js', { type, body: await buildSut({ entry }) })
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

type Build = 'v1'|'v2'

const reached = new Set<string>()

interface Imported {
    outcome:string;
    /** Uncaught errors during the import. */
    errors:number;
    exportsClass:boolean;
    exportIsRegistered:boolean;
    registryChanged:boolean;
    domChanged:boolean;
    records:number;
}

/**
 * Load a document whose head may already define `md-input`, then
 * import the builds one after the other, each from its own URL. An
 * element is added before each import, so there is always one to
 * disturb.
 */
async function importAll (foreign:Foreign, builds:Build[]) {
    const scope = server.scope()
    const url = scope.route('/index.html', {
        body: doc({
            head: `<script>${FOREIGN[foreign]}</script>`,
            body: '<md-input>hi</md-input>'
        })
    })
    const page = await context.newPage()
    try {
        await page.goto(url)
        return await page.evaluate(async ({ builds }) => {
            const taken = (window as any).__taken === true
            const errors = (window as unknown as ChaosWindow)
                .__chaos.errors
            const out:Imported[] = []
            for (const [i, build] of builds.entries()) {
                document.body.append(document.createElement('md-input'))
                const before = customElements.get('md-input')
                const errorsBefore = errors.length
                const nodes = [...document.body.children]
                const html = document.body.innerHTML
                const observer = new MutationObserver(() => {})
                observer.observe(document.body, {
                    subtree: true,
                    childList: true,
                    attributes: true,
                    characterData: true
                })
                let outcome = 'fulfilled'
                let mod:any = null
                try {
                    mod = await import(`/${build}.js?copy=${i}`)
                } catch (err) {
                    outcome = 'rejected with ' + (err as Error).name
                }
                const records = observer.takeRecords().length
                observer.disconnect()
                const now = customElements.get('md-input')
                out.push({
                    outcome,
                    errors: errors.length - errorsBefore,
                    exportsClass: typeof mod?.MdInput === 'function',
                    exportIsRegistered: !!mod && mod.MdInput === now,
                    registryChanged: before !== now,
                    domChanged: html !== document.body.innerHTML ||
                        nodes.some((n, at) => {
                            return n !== document.body.children[at]
                        }),
                    records
                })
            }
            return { taken, out }
        }, { builds })
    } finally {
        await page.close()
        scope.dispose()
    }
}

function judge (taken:boolean, out:Imported[]) {
    out.forEach((seen, i) => {
        const first = i === 0 && !taken
        // The first copy registers and upgrades what is on the page.
        // Every later one finds the name taken and touches nothing.
        assert.deepEqual(seen, first ?
            {
                outcome: 'fulfilled',
                errors: 0,
                exportsClass: true,
                exportIsRegistered: true,
                registryChanged: true,
                domChanged: true,
                records: seen.records
            } :
            {
                outcome: 'fulfilled',
                errors: 0,
                exportsClass: true,
                exportIsRegistered: false,
                registryChanged: false,
                domChanged: false,
                records: 0
            }, `import ${i + 1}`)
    })
}

const builds = gs.arrays(gs.sampledFrom(['v1', 'v2'] as Build[]), {
    minSize: 1,
    maxSize: 4
})

// Catalog: microtags skips `customElements.define` when the tag is
// taken, so the first registration wins silently. Full domain: every
// way an earlier script can have taken the name.
property('an import never disturbs an earlier definition', {
    id: 'exported-class-matches-registry',
    property: 'exported-class-matches-registry',
    cases: 50
}, async tc => {
    const foreign = tc.draw(
        gs.sampledFrom(Object.keys(FOREIGN) as Foreign[]),
        'foreign'
    )
    const copies = tc.draw(builds, 'copies')
    const { taken, out } = await importAll(foreign, copies)
    judge(taken, out)
})

// No earlier definition, or one whose instances report a constructor
// of their own. The first copy on a clean page exports the registered
// class.
property('copies and class-based foreign definitions are left alone', {
    id: 'exported-class-matches-registry-visible-definition',
    property: 'exported-class-matches-registry',
    cases: 50
}, async tc => {
    const foreign = tc.draw(gs.sampledFrom([
        'none', 'benign', 'constructor-throws', 'connected-throws'
    ] as Foreign[]), 'foreign')
    const copies = tc.draw(builds, 'copies')
    const { taken, out } = await importAll(foreign, copies)
    assert.equal(taken, foreign !== 'none')
    reached.add(foreign)
    if (!taken && copies[0] === 'v1' && copies.includes('v2')) {
        reached.add('older build first')
    }
    judge(taken, out)
})

test('host-env anchor: foreign winners and version skew were reached', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    for (const label of [
        'benign', 'constructor-throws', 'connected-throws',
        'older build first'
    ]) {
        assert.ok(reached.has(label), label)
    }
})
