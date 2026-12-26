import { before, after } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    buildSut,
    launch,
    newContext,
    property
} from './harness/index.ts'
import {
    ASPECT_MARKUP,
    radioMarkup,
    sideMarkup
} from './editor-forms/beyond-page.ts'
import type {
    Aspect,
    EditorAspect,
    Op,
    Radio
} from './editor-forms/beyond-page.ts'
import type { Side } from './editor-forms/controls-page.ts'

/**
 * live-form-state-survives-render, beyond the catalog entry
 *
 * Two properties that the swarm's reviewer raised:
 *
 * - A render changes no radio button in the form around the element,
 *   even when the element has the name of the group.
 * - State other than the value survives a render: in the controls
 *   around the element a chosen file, `indeterminate`, a custom
 *   validity error and the selection, and in the editor the last two.
 *
 * Each runs over two routes, a late script and a reconnect, so that
 * one route failing cannot hide the other. The state around the element
 * stays as it was. The editor ends like its bare twin, a
 * `<markdown-area>` with the same content.
 */

const JS = 'text/javascript; charset=utf-8'
const SIDES:Side[] = ['left', 'right']

/** Every case loads a document. `CHAOS_CASES` still wins. */
const PER_DOCUMENT = Number(process.env.CHAOS_CASES ?? 40)

let server:ChaosServer
let browser:Browser
let context:BrowserContext

before(async () => {
    server = await ChaosServer.start()
    server.route('/beyond.js', {
        type: JS,
        body: await buildSut({
            entry: path.join(
                path.dirname(fileURLToPath(import.meta.url)),
                'editor-forms/beyond-page.ts'
            ),
            format: 'iife'
        })
    })
    browser = await launch()
    context = await newContext(browser)
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

type Route = 'late-script'|'reconnect'

/**
 * Load both sides, let `use` change them, then make the component
 * render. On the late route `use` runs before the definition and the
 * operations after it. On the other route the element has rendered
 * before anybody touches a control.
 */
async function drive (
    route:Route,
    controls:Parameters<typeof sideMarkup>[2],
    ops:Op[],
    use:(tab:Page)=>Promise<void>,
    check:(tab:Page, when:string)=>Promise<void>
) {
    const scope = server.scope()
    scope.route('/sut.js', {
        type: JS,
        body: await buildSut(),
        before: 'script'
    })
    const url = scope.route('/index.html', {
        body: '<!DOCTYPE html><html><head><meta charset="utf-8">' +
            '<script src="/beyond.js"></script>' +
            '<script type="module" async src="./sut.js"></script>' +
            '</head><body>' + sideMarkup('left', 'md-input', controls) +
            sideMarkup('right', 'markdown-area', controls) + '</body></html>'
    })
    const tab = await context.newPage()
    const upgrade = async () => {
        scope.gate('script').open()
        await tab.waitForFunction(() => window.__chaos.rendered(
            document.querySelector('#left [data-host]')!
        ), undefined, { polling: 50 })
    }
    try {
        await tab.goto(url, { waitUntil: 'domcontentloaded' })
        await scope.gate('script').arrived
        if (route !== 'late-script') await upgrade()
        await use(tab)
        await check(tab, 'before the render')
        if (route === 'late-script') {
            await upgrade()
            await check(tab, 'after the upgrade')
        }
        for (const [i, op] of ops.entries()) {
            await tab.evaluate(async ({ sides, op }) => {
                for (const side of sides) await window.__beyond.run(side, op)
            }, { sides: SIDES, op })
            await check(tab, `after operation ${i + 1} (${op})`)
        }
    } finally {
        await tab.close()
        scope.dispose()
    }
}

/** The operations that a route adds after the user's own action. */
function opsFor (route:Route) {
    if (route === 'late-script') return gs.just<Op[]>([])
    return gs.arrays(gs.sampledFrom<Op>([
        'move',
        'reinsert',
        'leaveAndReturn'
    ]), { minSize: 1, maxSize: 3 })
}

function differ (what:string, when:string, got:unknown, want:unknown) {
    if (JSON.stringify(got) === JSON.stringify(want)) return
    throw new Error(
        `${what} ${when}:\nmd-input: ${JSON.stringify(got)}\n` +
        `twin:     ${JSON.stringify(want)}`
    )
}

const radio = gs.record<Radio>({
    where: gs.sampledFrom(['before', 'after'] as const),
    checked: gs.booleans()
})

for (const route of ['late-script', 'reconnect'] as const) {
    property(`a render leaves radios outside alone (${route})`, {
        id: `live-form-state-survives-render-outside-radio-${route}`,
        property: 'live-form-state-survives-render',
        cases: PER_DOCUMENT
    }, async tc => {
        const radios = tc.draw(gs.arrays(radio, {
            minSize: 1,
            maxSize: 4
        }), 'radios')
        const click = tc.draw(gs.integers({
            minValue: 0,
            maxValue: radios.length - 1
        }), 'clicked')
        const ops = tc.draw(opsFor(route), 'operations')

        await drive(route, {
            before: radioMarkup(radios, 'before'),
            after: radioMarkup(radios, 'after')
        }, ops, async tab => {
            await tab.evaluate(({ sides, click }) => {
                for (const side of sides) {
                    document.querySelector<HTMLElement>(
                        `#${side} [data-r="${click}"]`
                    )!.click()
                }
            }, { sides: SIDES, click })
        }, async (tab, when) => {
            const seen = await tab.evaluate(() => ({
                left: window.__beyond.readRadios('left'),
                right: window.__beyond.readRadios('right')
            }))
            differ('the form differs', when, seen.left, seen.right)
            // the clicked one, and no other
            assert.deepEqual(
                seen.left.radios.flatMap(([value, checked]) => {
                    return checked ? [value] : []
                }),
                [`${radios[click].where}-${click}`],
                `the checked radios ${when}`
            )
        })
    })

    // No value is ever edited here, so a lost value cannot be what
    // makes this fail.
    property(`control state beyond the value survives (${route})`, {
        id: `live-form-state-survives-render-beyond-value-${route}`,
        property: 'live-form-state-survives-render',
        cases: PER_DOCUMENT
    }, async tc => {
        const aspects = tc.draw(gs.subsequences<Aspect>(
            ['file', 'indeterminate', 'validity', 'caret'],
            { minSize: 1 }
        ), 'state set')
        const own = tc.draw(gs.subsequences<EditorAspect>(
            ['validity', 'caret']
        ), 'state set on the editor')
        const ops = tc.draw(opsFor(route), 'operations')

        let first:string|undefined
        await drive(route, { before: ASPECT_MARKUP }, ops, async tab => {
            await tab.evaluate(({ sides, aspects, own }) => {
                for (const side of sides) {
                    for (const aspect of aspects) {
                        window.__beyond.setAspect(side, aspect)
                    }
                    for (const aspect of own) {
                        window.__beyond.setEditorAspect(side, aspect)
                    }
                }
            }, { sides: SIDES, aspects, own })
        }, async (tab, when) => {
            const seen = await tab.evaluate(() => ({
                left: window.__beyond.readAspects('left'),
                right: window.__beyond.readAspects('right')
            }))
            differ('state differs', when, seen.left, seen.right)
            const now = JSON.stringify(seen.left.controls)
            first ??= now
            assert.equal(now, first, `the controls outside ${when}`)
        })
    })
}
