import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContext, Page } from 'playwright'
import type { TestCase } from '@hegeldev/hegel'
import * as gs from '@hegeldev/hegel/generators'
import {
    BROWSER_NAME,
    ChaosServer,
    buildSut,
    launch,
    newContext,
    property
} from './harness/index.ts'
import {
    EDITOR,
    formMarkup,
    hostMarkup
} from './editor-forms/controls-page.ts'
import type {
    Around,
    FormState,
    HostTag,
    Kind,
    Side
} from './editor-forms/controls-page.ts'

/**
 * live-form-state-survives-render
 *
 * An `<md-input>` that renders, reconnects or moves leaves the state of
 * the form around it alone: `value`, `checked`, `selectedIndex`, focus
 * and so on. Its own editor keeps what the user typed whenever a bare
 * `<markdown-area>` in the same place does.
 *
 * What a user types into the fallback textarea is not carried over by
 * the bare twin, which takes the textarea's default value. So a late
 * upgrade is run from two starts: from the fallback, where the twin is
 * the oracle, and from served markup whose editor works before
 * `md-input` arrives, where nothing may be lost.
 *
 * Evidence: the catalog entry of the same name, the rewrite spec, and
 * the ordinary expectation that an element does not change what the
 * user typed elsewhere in the form.
 */

const FIXTURES = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    'editor-forms'
)
const EDITOR_ENTRY = path.join(
    FIXTURES,
    '../load-timing/markdown-area.entry.ts'
)
const SIDES:Side[] = ['left', 'right']
const JS = 'text/javascript; charset=utf-8'

/**
 * WebKit runs no animation frame while a document is stalled, and that
 * is what `waitForFunction` polls on unless it is given an interval.
 */
const POLL = { polling: 50 }

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page
/** The hosts as a server renders them, by tag. */
let served:Record<HostTag, string>

before(async () => {
    server = await ChaosServer.start()
    server.route('/controls.js', {
        type: JS,
        body: await buildSut({
            entry: path.join(FIXTURES, 'controls-page.ts'),
            format: 'iife'
        })
    })
    server.route('/editor.js', {
        type: JS,
        body: await buildSut({ entry: EDITOR_ENTRY })
    })
    server.route('/controls.html', {
        body: '<!DOCTYPE html><meta charset="utf-8">' +
            '<script src="/controls.js"></script>' +
            '<script type="module" src="/sut.js"></script><body></body>'
    })
    browser = await launch()
    context = await newContext(browser)
    page = await context.newPage()
    await page.goto(server.url('/controls.html'))
    served = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        const render = (tag:string) => {
            const { render } = customElements.get(tag) as unknown as {
                render:(props:object, options:object)=>string;
            }
            return render({ name: 'body' }, {
                children: 'authored',
                attrs: { name: 'body', 'data-host': '' }
            })
        }
        return {
            'md-input': render('md-input'),
            'markdown-area': render('markdown-area')
        }
    })
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

const reached = new Set<string>()

/** For properties that load a document per case. */
const PER_DOCUMENT = Number(process.env.CHAOS_CASES ?? 40)

function mark (tc:TestCase, label:string) {
    reached.add(label)
    tc.event(label)
}

const KINDS:Kind[] = [
    'text',
    'textarea',
    'number',
    'range',
    'checkbox',
    'radio',
    'select',
    'multiple',
    'file'
]

/** At least one control, so that there is something to keep. */
function around (from:Kind[]) {
    const some = gs.arrays(gs.sampledFrom(from), { maxSize: 2 })
    return gs.record<Around>({ before: some, after: some })
        .filter(({ before, after }) => before.length + after.length > 0)
}

/** A write that a script (host code, autofill, a framework) makes. */
const edit = gs.record({
    control: gs.integers({ minValue: 0, maxValue: 3 }),
    text: gs.text({ maxSize: 8 }),
    pick: gs.integers({ minValue: 0, maxValue: 7 })
})
const edits = gs.arrays(edit, { minSize: 1, maxSize: 4 })

const moves = gs.arrays(gs.sampledFrom([
    'move',
    'reinsert',
    'leaveAndReturn',
    'adopt-and-back'
] as const), { minSize: 1, maxSize: 3 })

type Seen = Record<Side, FormState>

function judge (seen:Seen, when:string) {
    const got = JSON.stringify(seen.left)
    const want = JSON.stringify(seen.right)
    if (got !== want) {
        throw new Error(
            `form state differs ${when}:\n` +
            `md-input: ${got}\ntwin:     ${want}`
        )
    }
}

// Reconnect: the form is edited after the first render, then the page
// moves the element.
property('an edited form survives a reconnect', {
    id: 'live-form-state-survives-render-reconnect',
    property: 'live-form-state-survives-render'
}, async tc => {
    const which = tc.draw(around(KINDS), 'controls')
    const changes = tc.draw(edits, 'edits')
    const typed = tc.draw(keys, 'typed')
    const how = tc.draw(moves, 'moves')
    await page.evaluate(({ which, changes }) => {
        const c = window.__controls
        c.build('md-input', which)
        for (const side of ['left', 'right'] as const) {
            for (const change of changes) c.edit(side, change)
        }
    }, { which, changes })
    for (const side of SIDES) await typeAt(page, side, EDITOR, typed)
    const before = await readBoth(page)
    judge(before, 'before any move')
    assert.equal(before.left.editor?.value, 'authored' + typed)

    const seen = await page.evaluate(async how => {
        const c = window.__controls
        const out:Seen[] = []
        for (const one of how) {
            await c.move('left', one)
            await c.move('right', one)
            await c.settle()
            out.push({ left: c.read('left'), right: c.read('right') })
        }
        return out
    }, how)
    seen.forEach((pair, i) => {
        judge(pair, `after move ${i + 1}`)
        assert.deepEqual(pair.left, before.left, `after move ${i + 1}`)
    })
})

// First render: a page or a framework creates the form, sets the live
// properties of its controls, then connects it. Nothing is late and
// nothing moves. Building a subtree first and inserting it last is an
// ordinary way to create DOM.
property('controls set before the first connect keep their state', {
    id: 'live-form-state-survives-render-first-connect',
    property: 'live-form-state-survives-render'
}, async tc => {
    const which = tc.draw(around(KINDS), 'controls')
    const changes = tc.draw(edits, 'edits')
    const seen = await page.evaluate(async ({ which, changes }) => {
        const c = window.__controls
        c.build('md-input', which, form => {
            for (const change of changes) c.editIn(form, change)
        })
        await c.settle()
        return { left: c.read('left'), right: c.read('right') }
    }, { which, changes })
    judge(seen, 'after the first render')
})

/** An index among the controls, or the editor. */
function drawTarget (tc:TestCase, { before, after }:Around):number {
    return tc.draw(gs.sampledFrom([
        EDITOR,
        ...[...before, ...after].keys()
    ]), 'focus')
}

// `moveBefore` exists to move a node without resetting it: focus, a
// caret and control state all stay.
property('moveBefore keeps focus and the state of the form', {
    id: 'live-form-state-survives-render-move-before',
    property: 'live-form-state-survives-render'
}, async tc => {
    const which = tc.draw(around(KINDS), 'controls')
    const target = drawTarget(tc, which)
    const seen = await page.evaluate(async ({ which, target }) => {
        const c = window.__controls
        if (!('moveBefore' in Element.prototype)) return null
        c.build('md-input', which)
        const run = async (side:Side) => {
            c.focus(side, target)
            await c.move(side, 'moveBefore')
            await c.settle()
            return { focus: c.focused(side), state: c.read(side) }
        }
        // One at a time: a document has a single focused element.
        return { left: await run('left'), right: await run('right') }
    }, { which, target })
    if (!seen) return
    mark(tc, 'moveBefore ran')
    assert.deepEqual(seen.left, seen.right)
    assert.equal(seen.left.focus, target, 'focus stayed where it was')
})

const START = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<script src="/controls.js"></script>'
const SCRIPT = '<script type="module" async src="./sut.js"></script>'

/**
 * What is there before `md-input` is defined: a fallback textarea, or
 * served markup with an editor that already works.
 */
type Start = 'fallback'|'served'
const start = gs.sampledFrom<Start>(['fallback', 'served'])

function pageMarkup (from:Start, which:Around, script = SCRIPT):string {
    const editor = from === 'served' ?
        '<script type="module" src="/editor.js"></script>' :
        ''
    const host = (tag:HostTag) => {
        return from === 'served' ? served[tag] : hostMarkup(tag)
    }
    return START + editor + script + '</head><body>' +
        formMarkup('left', which, host('md-input')) +
        formMarkup('right', which, host('markdown-area')) +
        '</body></html>'
}

async function rendered (on:Page) {
    await on.waitForFunction(() => {
        const host = document.querySelector('#left [data-host]')
        return !!host && !!customElements.get('md-input') &&
            window.__chaos.rendered(host)
    }, undefined, POLL)
}

function readBoth (on:Page):Promise<Seen> {
    return on.evaluate(async () => {
        await window.__controls.settle()
        return {
            left: window.__controls.read('left'),
            right: window.__controls.read('right')
        }
    })
}

/** Type at the end of a control, or of the editor. */
async function typeAt (on:Page, side:Side, target:number, text:string) {
    await on.evaluate(({ side, target }) => {
        window.__controls.focus(side, target)
    }, { side, target })
    // One key at a time, because what WebKit writes for a space depends
    // on whether the editor has restyled its text.
    for (const letter of text) {
        await on.keyboard.type(letter)
        await on.evaluate(() => window.__controls.settle())
    }
}

/**
 * What a person can do to a control with a keyboard. Playwright's own
 * `click` waits for animation frames, which WebKit may not run here.
 */
async function useControl (
    on:Page,
    side:Side,
    kind:Kind,
    i:number,
    text:string
) {
    if (kind === 'text' || kind === 'textarea') {
        await typeAt(on, side, i, text)
        return
    }
    if (kind === 'select') {
        await on.locator(`#${side} [data-c="${i}"]`).selectOption('o2')
        return
    }
    await on.evaluate(({ side, i }) => {
        window.__controls.focus(side, i)
    }, { side, i })
    await on.keyboard.press(kind === 'number' ? 'ArrowUp' : 'Space')
}

/** Use every control of both forms, then type into both editors. */
async function useForms (on:Page, which:Around, text:string) {
    const all = [...which.before, ...which.after]
    for (const side of SIDES) {
        for (const [i, kind] of all.entries()) {
            await useControl(on, side, kind, i, text)
        }
        await typeAt(on, side, EDITOR, text)
    }
}

/** The kinds `useControl` can change the way a person does. */
const typable = around([
    'text',
    'textarea',
    'number',
    'checkbox',
    'radio',
    'select'
])

const keys = gs.text({ alphabet: 'abc123', minSize: 1, maxSize: 4 })

async function editorDefined (on:Page) {
    await on.waitForFunction(() => {
        return !!customElements.get('markdown-area')
    }, undefined, POLL)
}

/** A document whose component script waits at the gate `script`. */
async function lateDocument (from:Start, which:Around) {
    const scope = server.scope()
    scope.route('/sut.js', {
        type: JS,
        body: await buildSut(),
        before: 'script'
    })
    const url = scope.route('/index.html', {
        body: pageMarkup(from, which)
    })
    const tab = await context.newPage()
    await tab.goto(url, { waitUntil: 'domcontentloaded' })
    await scope.gate('script').arrived
    if (from === 'served') await editorDefined(tab)
    return {
        tab,
        async upgrade () {
            scope.gate('script').open()
            await rendered(tab)
        },
        async close () {
            await tab.close()
            scope.dispose()
        }
    }
}

// Chaos: the script is late, and a person fills in the form before the
// upgrade.
property('what a user typed survives the upgrade', {
    id: 'live-form-state-survives-render-late-script',
    property: 'live-form-state-survives-render',
    cases: PER_DOCUMENT
}, async tc => {
    const from = tc.draw(start, 'start')
    const which = tc.draw(typable, 'controls')
    const text = tc.draw(keys, 'typed')
    const { tab, upgrade, close } = await lateDocument(from, which)
    try {
        await useForms(tab, which, text)
        const before = await readBoth(tab)
        judge(before, 'before definition')
        assert.equal(before.left.editor?.value, 'authored' + text)
        mark(tc, `edited before definition: ${from}`)

        await upgrade()
        const after = await readBoth(tab)
        judge(after, 'after the upgrade')
        assert.deepEqual(after.left.controls, before.left.controls)
        if (from === 'served') {
            assert.deepEqual(after.left.editor, before.left.editor)
        }
    } finally {
        await close()
    }
})

// Nothing is edited. A control or the editor only has keyboard focus
// when the script lands.
property('keyboard focus survives the upgrade', {
    id: 'live-form-state-survives-render-upgrade-focus',
    property: 'live-form-state-survives-render',
    cases: PER_DOCUMENT
}, async tc => {
    const from = tc.draw(start, 'start')
    const which = tc.draw(around(KINDS), 'controls')
    const target = drawTarget(tc, which)

    // A document each, because only one element has focus.
    const run = async (side:Side) => {
        const { tab, upgrade, close } = await lateDocument(from, which)
        try {
            const held = await tab.evaluate(({ side, target }) => {
                window.__controls.focus(side, target)
                return window.__controls.focused(side)
            }, { side, target })
            assert.equal(held, target, 'the target took focus')
            await upgrade()
            return await tab.evaluate(async side => {
                await window.__controls.settle()
                return window.__controls.focused(side)
            }, side)
        } finally {
            await close()
        }
    }
    const [left, right] = await Promise.all(SIDES.map(run))
    mark(tc, target === EDITOR ?
        `the editor had focus at definition: ${from}` :
        'a control had focus at definition')
    // WebKit gives the focus of a removed node to the editable element
    // around it, so there the bare twin has it after its textarea goes.
    // `microtags` takes the textarea out of an `<md-input>` before the
    // editor is around it, so that focus is lost.
    const isHandedOn = BROWSER_NAME === 'webkit' &&
        target === EDITOR && from === 'fallback'
    if (!isHandedOn) {
        assert.equal(left, right, 'the same focus as with the twin')
    }
    if (target !== EDITOR || from === 'served') {
        assert.equal(left, target, 'focus stayed where it was')
    }
})

// Chaos: the user edits the form, follows a link and comes back. The
// browser restores the form, and only then does the component script
// arrive. The gate opens once the restored values are visible in the
// forms, so the order is fixed. On the first visit the script either
// arrived before the user typed, or failed.
//
// One case is not judged: from the fallback, with the script on the
// first visit, the browser saved the text of an editor that is not in
// the page yet when it comes back. A bare twin gets that text when it
// upgrades. An `<md-input>` that renders this late does not, because
// `microtags` copies its rendered markup with `importNode`. That
// upgrades the editor before it is in the document, and browsers
// restore no such element.
property('values restored by the browser survive the upgrade', {
    id: 'live-form-state-survives-render-back-navigation',
    property: 'live-form-state-survives-render',
    cases: PER_DOCUMENT
}, async tc => {
    const from = tc.draw(start, 'start')
    const which = tc.draw(typable, 'controls')
    const text = tc.draw(keys, 'typed')
    const drawn = tc.draw(gs.booleans(), 'upgraded on the first visit')
    // WebKit does not restore a control that comes after a served
    // element which upgraded on the first visit. Any custom element
    // does that, an empty class too, so there is nothing to keep.
    const upgraded = drawn &&
        !(BROWSER_NAME === 'webkit' && from === 'served')
    const judged = from === 'served' || !upgraded
    const scope = server.scope()
    const source = await buildSut()
    let visits = 0
    scope.route('/sut.js', async (_req, res) => {
        if (visits > 1) await scope.gate('second').wait()
        else if (!upgraded) {
            // It fails, and does not hang: WebKit saves the state of a
            // form only when the document has finished loading.
            res.writeHead(503)
            res.end()
            return
        }
        res.writeHead(200, {
            'content-type': JS,
            'cache-control': 'no-store'
        })
        res.end(source)
    })
    // A new script URL per visit: WebKit reuses the script of the first
    // visit from memory in spite of `no-store`.
    const url = scope.route('/index.html', (_req, res) => {
        res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store'
        })
        res.end(pageMarkup(from, which, SCRIPT.replace(
            './sut.js',
            `./sut.js?visit=${++visits}`
        )))
    })
    const away = scope.route('/away.html', { body: '<p>away</p>' })
    const tab = await context.newPage()
    try {
        await tab.goto(url)
        if (from === 'served') await editorDefined(tab)
        if (upgraded) await rendered(tab)
        const authored = await readBoth(tab)
        await useForms(tab, which, text)
        const typed = await readBoth(tab)
        judge(typed, 'before leaving')

        await tab.goto(away)
        await tab.goBack({ waitUntil: 'commit' })
        await scope.gate('second').arrived
        // The editor of the case that is not judged is never restored
        // here, so then only the controls are waited for.
        await tab.waitForFunction(({ wanted, judged }) => {
            const c = window.__controls
            if (!c || document.readyState === 'loading') return false
            const { left, right } = wanted
            const same = (side:'left'|'right', want:object) => {
                const { controls, editor } = c.read(side)
                const now = judged ? { controls, editor } : { controls }
                return JSON.stringify(now) === JSON.stringify(want)
            }
            return same('left', left) && same('right', right)
        }, {
            judged,
            wanted: judged ? typed : {
                left: { controls: typed.left.controls },
                right: { controls: typed.right.controls }
            }
        }, POLL)
        if (from === 'served') await editorDefined(tab)
        const restored = await readBoth(tab)
        judge(restored, `restored, from ${from}, upgraded: ${upgraded}`)
        const isRestored = JSON.stringify(restored.left.controls) !==
            JSON.stringify(authored.left.controls)
        if (isRestored) {
            mark(tc, 'restored values were present at definition')
        }
        const { value, defaultValue } = restored.left.editor!
        if (judged && value !== defaultValue) {
            mark(tc, `restored text was in the editor: ${from}`)
        }
        scope.gate('second').open()
        await rendered(tab)
        const after = await readBoth(tab)
        assert.deepEqual(after.left.controls, restored.left.controls)
        if (judged) judge(after, 'after the upgrade')
        if (from === 'served') {
            assert.deepEqual(after.left.editor, restored.left.editor)
        }
    } finally {
        await tab.close()
        scope.dispose()
    }
})

// The catalog's `Sometimes` anchors for this property.
test('live-form-state-survives-render-anchors', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    const wanted = [
        'edited before definition: fallback',
        'edited before definition: served',
        'a control had focus at definition',
        'the editor had focus at definition: fallback',
        'the editor had focus at definition: served',
        'restored values were present at definition',
        'restored text was in the editor: fallback',
        'restored text was in the editor: served'
    ]
    if (BROWSER_NAME === 'chromium') wanted.push('moveBefore ran')
    for (const label of wanted) {
        assert.ok(reached.has(label), `never reached: ${label}`)
    }
})
