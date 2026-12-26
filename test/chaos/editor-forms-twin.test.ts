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
import { FORWARDED } from './editor-forms/twin-page.ts'
import type {
    Content,
    HostOp,
    HostTag,
    Reading,
    SetAttribute,
    Side
} from './editor-forms/twin-page.ts'

/**
 * wrapped-editor-matches-bare-twin
 *
 * The editor inside an `<md-input>` behaves as a bare `<markdown-area>`
 * does: with the same content and the same forwarded attributes, the
 * same steps leave the two in the same state. The twin is the oracle,
 * so whatever `markdown-area` does by itself cancels out, right or
 * wrong. Only the wrapper can cause a difference.
 *
 * One difference is accepted: a host that holds only whitespace counts
 * as empty, and its bare twin keeps the whitespace. No case draws that.
 *
 * Evidence: the catalog entry of the same name, the rewrite spec, and
 * the `markdown-area` README sections "Default value" and "Forms".
 */

type Step = HostOp|{ op:'type', text:string }|{ op:'undoAll' }

const FIXTURES = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    'editor-forms'
)
const JS = 'text/javascript; charset=utf-8'
const SIDES:Side[] = ['left', 'right']

/**
 * WebKit runs no animation frame while a document is stalled, and that
 * is what `waitForFunction` polls on unless it is given an interval.
 */
const POLL = { polling: 50 }

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page

before(async () => {
    server = await ChaosServer.start()
    server.route('/twin.js', {
        type: JS,
        body: await buildSut({
            entry: path.join(FIXTURES, 'twin-page.ts'),
            format: 'iife'
        })
    })
    server.route('/twin.html', {
        body: '<!DOCTYPE html><meta charset="utf-8">' +
            '<script src="/twin.js"></script>' +
            '<script type="module" src="/sut.js"></script><body></body>'
    })
    browser = await launch()
    context = await newContext(browser)
    page = await context.newPage()
    await page.goto(server.url('/twin.html'))
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

/** Which situations the cases really visited, see the anchors below. */
const reached = new Set<string>()

function mark (tc:TestCase, label:string) {
    reached.add(label)
    tc.event(label)
}

/** Text that a script or the markup supplies: any string at all. */
const anyText = gs.oneOf(
    gs.text({ maxSize: 12 }),
    gs.text({ alphabet: 'ab *_`#<>&"\'\n\r\t-1.', maxSize: 12 })
)

/**
 * Text between the tags. Text that is only whitespace is left out: see
 * the accepted difference above. A no-break space is not whitespace
 * here, because it is an entity in the host's HTML.
 */
const hostText = gs.oneOf(
    anyText,
    // NUL, common enough for a default run to draw it
    gs.text({ alphabet: 'ab\0\n', maxSize: 6 })
).filter(text => {
    return text === '' || text.replaceAll('\u00a0', 'x').trim() !== ''
})

/** Text, or a fallback textarea, which may hold any text. */
const content = gs.oneOf(
    gs.record<Content>({ as: gs.just('text' as const), text: hostText }),
    gs.record<Content>({ as: gs.just('fallback' as const), text: anyText })
)

/** Text that a person types: Markdown markers, newlines, non-ASCII. */
const typedText = gs.text({
    alphabet: 'abc *_`#-1.\n<&\u00e9\u4e16',
    minSize: 1,
    maxSize: 6
})

function textStep<K extends string> (op:K, text = anyText) {
    return gs.record({ op: gs.just(op), text })
}

function bareStep<K extends string> (op:K) {
    return gs.record({ op: gs.just(op) })
}

const flag = gs.sampledFrom([null, ''])
const size = gs.sampledFrom([null, '', '0', '1', '3', '20', '-1', 'x'])
const words = gs.optional(gs.sampledFrom(['', 'a b', '\u4e16', '<&"\'']))

/** Values for each forwarded attribute. Null takes it off the host. */
const VALUES:Record<
    typeof FORWARDED[number],
    gs.PrintableGenerator<string|null>
> = {
    name: gs.optional(gs.sampledFrom(['', 'body', 'renamed', '\u4e16'])),
    required: flag,
    minlength: size,
    maxlength: size,
    disabled: flag,
    readonly: flag,
    placeholder: words,
    'aria-label': words,
    'aria-labelledby': words,
    'aria-describedby': words,
    spellcheck: gs.sampledFrom([null, '', 'true', 'false']),
    autofocus: flag,
    'input-id': gs.optional(gs.sampledFrom(['one', 'two']))
}

const setAttribute = gs.oneOf(...FORWARDED.map(name => gs.record({
    op: gs.just('setAttribute' as const),
    name: gs.just(name),
    value: VALUES[name]
})))

/**
 * What the hosts are built with. A few attributes, so that a later step
 * often changes or removes one that is there.
 */
const attributes = gs.arrays(setAttribute, { maxSize: 4 })

/** What can also be done to a host that is not defined yet. */
const anyTime:gs.PrintableGenerator<Step>[] = [
    textStep('type', typedText),
    textStep('setValue'),
    textStep('setDefault'),
    textStep('setRange'),
    setAttribute,
    bareStep('toggleFieldset'),
    bareStep('reset')
]

/** Steps that leave the host where it is in the document. */
const inPlace = [...anyTime, bareStep('undoAll')]

/** Steps that connect the host again. */
const reconnect:gs.PrintableGenerator<Step>[] = [
    bareStep('move'),
    bareStep('reinsert'),
    bareStep('moveIntoFieldset'),
    bareStep('moveBefore'),
    bareStep('leaveAndReturn')
]

/**
 * A property that loads a document per case is slower, so it runs
 * fewer cases by default. `CHAOS_CASES` still wins.
 */
const PER_DOCUMENT = Number(process.env.CHAOS_CASES ?? 40)

const RECONNECT = [
    'move', 'reinsert', 'moveIntoFieldset', 'moveBefore', 'leaveAndReturn'
]

function steps (from:gs.PrintableGenerator<Step>[], minSize = 1) {
    return gs.arrays(gs.oneOf(...from), { minSize, maxSize: 7 })
}

async function perform (on:Page, side:Side, step:Step) {
    if (step.op !== 'type' && step.op !== 'undoAll') {
        await on.evaluate(({ side, step }) => {
            return window.__twin.apply(side, step)
        }, { side, step })
        return
    }

    const ready = await on.evaluate(side => {
        return window.__twin.focusEnd(side)
    }, side)
    if (!ready) return
    if (step.op === 'type') {
        // One key at a time. WebKit writes a typed space as a no-break
        // space or as a plain one, and which it is depends on whether
        // the editor restyled its text since the last key.
        for (const key of step.text) {
            await on.keyboard.type(key)
            if (BROWSER_NAME === 'webkit') {
                await on.evaluate(() => window.__twin.settle())
            }
        }
        return
    }

    // How keystrokes group into undo steps depends on the clock, so
    // the comparable operation is to undo until nothing changes.
    let last:string|null = null
    for (let i = 0; i < 60; i++) {
        const now = await on.evaluate(side => {
            return window.__twin.read(side).value
        }, side)
        if (now === last) return
        last = now
        await on.keyboard.press('ControlOrMeta+z')
    }
}

interface Seen extends Record<Side, Reading> {
    broken:number;
    errors:{ kind:string, message:string }[];
}

async function readBoth (on:Page):Promise<Seen> {
    return on.evaluate(async () => {
        await window.__twin.settle()
        return {
            left: window.__twin.read('left'),
            right: window.__twin.read('right'),
            broken: window.__twin.broken(),
            errors: window.__chaos.errors
        }
    })
}

/** The right side is the twin, so it supplies the expected values. */
function judge (seen:Seen, when:string) {
    for (const key of Object.keys(seen.right) as (keyof Reading)[]) {
        const got = JSON.stringify(seen.left[key])
        const want = JSON.stringify(seen.right[key])
        if (got !== want) {
            throw new Error(
                `${key} differs ${when}:\n` +
                `md-input: ${got}\ntwin:     ${want}`
            )
        }
    }
    assert.equal(seen.broken, 0, `one toolbar and one editor ${when}`)
    assert.deepEqual(seen.errors, [], `no uncaught error ${when}`)
}

/**
 * Run the steps on both sides, compare after each one, and finish with
 * a form reset, since what a reset restores is part of the property.
 */
async function run (tc:TestCase, on:Page, sequence:Step[]) {
    let last = await readBoth(on)
    judge(last, 'before any step')
    const all:Step[] = [...sequence, { op: 'reset' }]
    for (const [i, step] of all.entries()) {
        const { value, defaultValue } = last.right
        if (step.op === 'setAttribute' && step.value === null &&
            step.name in last.right.attributes) {
            mark(tc, 'removed an attribute that the editor had')
        }
        if (RECONNECT.includes(step.op) && value !== defaultValue) {
            mark(tc, 'moved with unsaved text')
        }
        for (const side of SIDES) await perform(on, side, step)
        last = await readBoth(on)
        judge(last, `after step ${i + 1} (${step.op})`)
        if (step.op === 'reset' && value !== defaultValue) {
            mark(tc, 'compared after a reset of edited text')
        }
    }
}

async function build (
    left:HostTag,
    content:Content,
    attributes:SetAttribute[]
) {
    await page.evaluate(({ left, content, attributes }) => {
        window.__chaos.errors.length = 0
        const tags = { left, right: 'markdown-area' as const }
        window.__twin.build(tags, content, attributes)
    }, { left, content, attributes })
}

// The oracle itself: two bare editors must never disagree. If this one
// fails, no failure below means anything.
property('two bare editors agree (control)', {
    id: 'wrapped-editor-matches-bare-twin-control',
    property: 'wrapped-editor-matches-bare-twin'
}, async tc => {
    const drawn = tc.draw(content, 'content')
    const attrs = tc.draw(attributes, 'attributes')
    const sequence = tc.draw(steps([...inPlace, ...reconnect]), 'steps')
    await build('markdown-area', drawn, attrs)
    await run(tc, page, sequence)
})

// The full domain: any sequence of typing and host operations.
property('a wrapped editor behaves like its bare twin', {
    id: 'wrapped-editor-matches-bare-twin-any-steps',
    property: 'wrapped-editor-matches-bare-twin'
}, async tc => {
    const drawn = tc.draw(content, 'content')
    const attrs = tc.draw(attributes, 'attributes')
    const sequence = tc.draw(steps([...inPlace, ...reconnect]), 'steps')
    await build('md-input', drawn, attrs)
    await run(tc, page, sequence)
})

// The plainest case of the property above, on its own so that it is
// not hidden by simpler counterexamples: a person types, the page moves
// the host, nothing else happens.
property('typed text survives a move of the host', {
    id: 'wrapped-editor-matches-bare-twin-typed-then-moved',
    property: 'wrapped-editor-matches-bare-twin'
}, async tc => {
    const drawn = tc.draw(content, 'content')
    const attrs:SetAttribute[] = []
    const typed = tc.draw(typedText, 'typed')
    const moves = tc.draw(steps(reconnect), 'moves')
    await build('md-input', drawn, attrs)
    await run(tc, page, [{ op: 'type', text: typed }, ...moves])
})

// The host is connected once, so the first render is all there is. What
// the user and the page do in place must still agree.
property('a wrapped editor that stays put matches its bare twin', {
    id: 'wrapped-editor-matches-bare-twin-in-place',
    property: 'wrapped-editor-matches-bare-twin'
}, async tc => {
    const drawn = tc.draw(content, 'content')
    const attrs = tc.draw(attributes, 'attributes')
    const sequence = tc.draw(steps(inPlace), 'steps')
    await build('md-input', drawn, attrs)
    await run(tc, page, sequence)
})

function escape (text:string):string {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
}

function hostMarkup (tag:HostTag, { as, text }:Content):string {
    // The parser drops one newline after `<textarea>`.
    const inner = as === 'text' ?
        escape(text) :
        `<textarea>\n${escape(text)}</textarea>`
    return `<${tag} data-host name="body">${inner}</${tag}>`
}

function twinForm (side:Side, tag:HostTag, content:Content):string {
    return `<form id="${side}"><div data-place="home">` +
        hostMarkup(tag, content) +
        '</div><div data-place="other"></div>' +
        '<fieldset data-place="fieldset"></fieldset></form>'
}

const HEAD = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<script src="/twin.js"></script>'

/** The page helpers at once, the component whenever it arrives. */
const LATE_HEAD = HEAD +
    '<script type="module" async src="./sut.js"></script></head><body>'

/**
 * One document per case, with the component script parked at a gate.
 * It defines both elements, so the twin is upgraded just as late.
 * `early` runs before that, on the fallback textarea if there is one,
 * and `late` runs after it.
 */
async function lateCase (
    tc:TestCase,
    content:Content,
    early:Step[],
    late:Step[]
) {
    const scope = server.scope()
    scope.route('/sut.js', {
        type: JS,
        body: await buildSut(),
        before: 'script'
    })
    const url = scope.route('/index.html', {
        body: LATE_HEAD + twinForm('left', 'md-input', content) +
            twinForm('right', 'markdown-area', content) + '</body></html>'
    })
    const tab = await context.newPage()
    try {
        await tab.goto(url, { waitUntil: 'domcontentloaded' })
        await scope.gate('script').arrived
        for (const [i, step] of early.entries()) {
            for (const side of SIDES) await perform(tab, side, step)
            judge(await readBoth(tab), `before definition, step ${i + 1}`)
        }
        const { value, defaultValue } = (await readBoth(tab)).right
        if (value !== defaultValue) {
            mark(tc, 'defined after the fallback was edited')
        }

        scope.gate('script').open()
        await tab.waitForFunction(() => {
            return !!customElements.get('md-input')
        }, undefined, POLL)
        judge(await readBoth(tab), 'once the elements were defined')
        await run(tc, tab, late)
    } finally {
        await tab.close()
        scope.dispose()
    }
}

// Chaos: the component script is slow, and the user is already typing
// in the fallback textarea.
property('a late definition leaves the twins in the same state', {
    id: 'wrapped-editor-matches-bare-twin-late-script',
    property: 'wrapped-editor-matches-bare-twin',
    cases: PER_DOCUMENT
}, async tc => {
    const drawn = tc.draw(content, 'content')
    const early = tc.draw(steps([...anyTime, ...reconnect], 0), 'early')
    const late = tc.draw(steps([...inPlace, ...reconnect], 0), 'late')
    await lateCase(tc, drawn, early, late)
})

// The plainest late case, on its own for the same reason as above:
// nobody touches the hosts before the definition.
property('a late definition of untouched hosts matches', {
    id: 'wrapped-editor-matches-bare-twin-late-untouched',
    property: 'wrapped-editor-matches-bare-twin',
    cases: PER_DOCUMENT
}, async tc => {
    const drawn = tc.draw(content, 'content')
    const late = tc.draw(steps(inPlace, 0), 'late')
    await lateCase(tc, drawn, [], late)
})

/**
 * Load a form whose response is parked inside the text of its host,
 * and define the elements there. Returns what the form holds once it is
 * parsed, and again after a reset.
 */
async function midParse (tag:HostTag, head:string, tail:string) {
    const scope = server.scope()
    const text = head + tail
    const html = HEAD + '</head><body>' +
        twinForm('left', tag, { as: 'text', text }) +
        '<i id="end"></i></body></html>'
    const url = scope.route('/index.html', {
        body: html,
        splitAt: [html.indexOf(text) + head.length],
        pause: ['cut']
    })
    const tab = await context.newPage()
    try {
        const loading = tab.goto(url, { waitUntil: 'domcontentloaded' })
        await scope.gate('cut').arrived
        await tab.waitForFunction(head => {
            const host = document.querySelector('[data-host]')
            return host?.textContent === head
        }, head, POLL)
        // Injected, because WebKit does not run a parser-inserted
        // async module before the document has ended.
        await tab.evaluate(() => {
            const script = document.createElement('script')
            script.type = 'module'
            script.src = '/sut.js'
            document.head.append(script)
        })
        await tab.waitForFunction(() => {
            return !!customElements.get('md-input')
        }, undefined, POLL)
        const parsing = await tab.evaluate(() => {
            return document.readyState === 'loading'
        })
        scope.gate('cut').open()
        await loading
        await tab.waitForSelector('#end', { state: 'attached' })
        const states = await tab.evaluate(async () => {
            const t = window.__twin
            await t.settle()
            const parsed = t.read('left')
            t.apply('left', { op: 'reset' })
            await t.settle()
            return {
                parsed,
                reset: t.read('left'),
                broken: t.broken(),
                errors: window.__chaos.errors
            }
        })
        return { parsing, states }
    } finally {
        await tab.close()
        scope.dispose()
    }
}

// Chaos: the document arrives in pieces, cut inside the text of the
// host, and the elements are defined while the host is half parsed. The
// twin needs a page of its own to be cut at the same point.
property('a definition in the middle of the text matches the twin', {
    id: 'wrapped-editor-matches-bare-twin-mid-parse',
    property: 'wrapped-editor-matches-bare-twin',
    cases: PER_DOCUMENT
}, async tc => {
    // Plain letters, so that a cut never lands inside a character
    // reference or a multi-byte sequence. The first is never a space,
    // so that the host is not blank when it is defined.
    const letters = gs.text({ alphabet: 'abc ', minSize: 1, maxSize: 8 })
    const head = 'x' + tc.draw(letters, 'text before the cut')
    const tail = tc.draw(letters, 'text after the cut')
    const [seen, want] = await Promise.all([
        midParse('md-input', head, tail),
        midParse('markdown-area', head, tail)
    ])
    if (seen.parsing && want.parsing) {
        mark(tc, 'defined while the host was half parsed')
    }
    assert.deepEqual(seen.states, want.states)
    assert.equal(seen.states.broken, 0)
    assert.deepEqual(seen.states.errors, [])
})

// The properties above only mean something if they visited the risky
// states. These are the catalog's `Sometimes` anchors.
test('wrapped-editor-matches-bare-twin-anchors', {
    skip: !!process.env.CHAOS_REPRO
}, () => {
    for (const label of [
        'moved with unsaved text',
        'removed an attribute that the editor had',
        'defined after the fallback was edited',
        'compared after a reset of edited text',
        'defined while the host was half parsed'
    ]) {
        assert.ok(reached.has(label), `never reached: ${label}`)
    }
})
