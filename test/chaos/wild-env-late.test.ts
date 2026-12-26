import { before, after } from 'node:test'
import type { Browser, BrowserContext, Page } from 'playwright'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
import * as gs from '@hegeldev/hegel/generators'
import {
    BROWSER_NAME,
    ChaosServer,
    doc,
    launch,
    newContext,
    pointAt,
    property
} from './harness/index.ts'
import type { Scope } from './harness/index.ts'
import {
    content,
    html,
    order,
    runLate,
    word,
    words,
    write
} from './wild-env/kit.ts'
import type { Tag } from './wild-env/kit.ts'

/**
 * What a slow script costs the reader.
 *
 * The page is usable before the component script arrives: the reader
 * follows a deep link, selects text, presses a button. The browser ties
 * each of those to node identity, so an upgrade that moves or replaces
 * nodes can lose them.
 *
 * Every property compares `<md-input>` with its bare twin, a
 * `<markdown-area>` that goes through the same steps on a page of its
 * own. The wrapper costs the reader nothing that the bare editor does
 * not cost.
 *
 * Moves are left out. A move resets the same state in a plain `<div>`.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

/** Run one step list for the twin and the component. */
async function twins<T> (
    run:(tag:Tag, scope:Scope, page:Page)=>Promise<T>
):Promise<{ twin:T, host:T }> {
    const seen:T[] = []
    for (const tag of ['markdown-area', 'md-input'] as const) {
        const scope = server.scope()
        const page = await context.newPage()
        try {
            seen.push(await run(tag, scope, page))
        } finally {
            await page.close()
            scope.dispose()
        }
    }
    return { twin: seen[0], host: seen[1] }
}

function same (what:string, seen:{ twin:unknown, host:unknown }) {
    const twin = JSON.stringify(seen.twin)
    const host = JSON.stringify(seen.host)
    if (twin !== host) {
        throw new Error(`${what}: twin ${twin}, md-input ${host}`)
    }
}

const writes = gs.arrays(write, { maxSize: 2 })

/** The state of the page that a reader or a link can set. */
interface Reader {
    target:string|null;
    selected:string;
}

function readPage (page:Page):Promise<Reader> {
    return page.evaluate(() => ({
        target: document.querySelector(':target')?.id ?? null,
        selected: String(getSelection())
    }))
}

// Deep links: the element that the URL fragment names stays the
// document's target element when the script arrives.
property('a late script keeps the target of a deep link', {
    id: 'wild-env-deep-link-target',
    property: 'wild-env-deep-link-target',
    cases: 40
}, async tc => {
    const hash = tc.draw(gs.sampledFrom([
        '#host', '#beside', '#inside'
    ]), 'hash')
    const when = tc.draw(order, 'order')
    const later = tc.draw(writes, 'writes')
    const inner = html(tc.draw(content, 'content')) +
        (tc.draw(gs.booleans(), 'nested') ? '<b id="inside">x</b>' : '')

    const seen = await twins((tag, scope, page) => runLate({
        scope,
        page,
        tag,
        order: when,
        writes: later,
        lead: '<h2 id="beside">x</h2><div style="height:3000px"></div>',
        inner,
        // Follow the link in the page, as a reader does. `:target` is
        // then set before the next statement runs.
        enter: page => page.evaluate(hash => {
            location.hash = hash
        }, hash),
        look: readPage
    }))
    same('page state', seen)
    // An element that is not part of the content is never lost.
    if (hash !== '#inside' && '#' + seen.host.target !== hash) {
        throw new Error(`${hash} is not the target: ${seen.host.target}`)
    }
})

// Selection: text the reader selected stays selected, also when the
// selection starts or ends outside of the element. The first oracle is
// the text itself: a bare editor whose content starts with a line break
// drops that line break, and then has the wrong characters selected.
property('a late script keeps the text the reader selected', {
    id: 'wild-env-text-selection',
    property: 'wild-env-text-selection',
    cases: 80
}, async tc => {
    const text = tc.draw(word, 'text')
    const start = tc.draw(gs.integers({
        minValue: 0,
        maxValue: text.length - 1
    }), 'start')
    const end = tc.draw(gs.integers({
        minValue: start + 1,
        maxValue: text.length
    }), 'end')
    const from = tc.draw(gs.sampledFrom(['spot', 'before']), 'from')
    const to = tc.draw(gs.sampledFrom(['spot', 'after']), 'to')
    const backward = tc.draw(gs.booleans(), 'backward')
    const when = tc.draw(order, 'order')
    const later = tc.draw(writes, 'writes')
    const around = tc.draw(gs.record({
        // A line break at the start is not part of the default value.
        lead: gs.sampledFrom(['', '\n', '\n\n', '**x** ']),
        tail: gs.sampledFrom(['', '\n', ' **x**'])
    }), 'around')
    const wrap = tc.draw(gs.booleans(), 'wrap')
    const inner = around.lead +
        (wrap ? `<b>${text}</b>` : text) +
        around.tail

    const seen = await twins((tag, scope, page) => runLate({
        scope,
        page,
        tag,
        order: when,
        writes: later,
        lead: '<p id="before">before</p>',
        tail: '<p id="after">after</p>',
        inner,
        enter: page => page.evaluate((
            { text, start, end, from, to, backward }
        ) => {
            // The text node that holds the word, wherever it is now.
            const find = (id:string) => {
                const root = document
                    .getElementById(id === 'spot' ? 'host' : id)!
                const walk = document.createTreeWalker(root, 4)
                while (walk.nextNode()) {
                    const node = walk.currentNode as Text
                    if (node.parentElement!.closest('[role=toolbar]')) {
                        continue
                    }
                    const at = node.data.indexOf(id === 'spot' ? text : id)
                    if (at >= 0) return { node, at }
                }
                throw new Error(`no text in ${id}`)
            }
            const a = find(from)
            const b = find(to)
            const ends = [
                [a.node, a.at + (from === 'spot' ? start : 1)],
                [b.node, b.at + (to === 'spot' ? end : 1)]
            ] as [Node, number][]
            if (backward) ends.reverse()
            getSelection()!.setBaseAndExtent(...ends[0], ...ends[1])
        }, { text, start, end, from, to, backward }),
        look: page => page.evaluate(isWebkit => {
            // Leave out the names of the toolbar's buttons, if a browser
            // counts them, by reading each part on its own.
            const range = getSelection()!.getRangeAt(0)
            const part = (el:Element) => {
                const own = document.createRange()
                own.selectNodeContents(el)
                if (range.compareBoundaryPoints(
                    Range.END_TO_END,
                    own
                ) < 0) {
                    own.setEnd(range.endContainer, range.endOffset)
                }
                if (range.compareBoundaryPoints(
                    Range.START_TO_START,
                    own
                ) > 0) {
                    own.setStart(range.startContainer, range.startOffset)
                }
                return String(own)
            }
            return {
                before: part(document.getElementById('before')!),
                text: part(document.querySelector('markdown-area')!),
                after: part(document.getElementById('after')!),
                // WebKit focuses an editor that gets a selection.
                focus: isWebkit ? '' : document.activeElement!.localName
            }
        }, BROWSER_NAME === 'webkit')
    }))
    const value = around.lead.replace('\n', '') + text + around.tail
    const at = value.indexOf(text)
    const want = {
        before: from === 'before' ? 'efore' : '',
        text: value.slice(
            from === 'spot' ? at + start : 0,
            to === 'spot' ? at + end : value.length
        ),
        after: to === 'after' ? 'a' : '',
        focus: seen.twin.focus
    }
    // All of it, or else what the twin keeps: a browser may not let a
    // selection cross the edge of an editor. Within the text, all of it.
    const within = from === 'spot' && to === 'spot'
    if (!within && JSON.stringify(seen.host) !== JSON.stringify(want)) {
        same('selected text', seen)
    } else {
        same('selected text', { twin: want, host: seen.host })
    }
})

/** One of two elements that a selection runs between. */
interface Side {
    text:string;
    isFallback:boolean;
    /** The child node the boundary is in, or null for the element. */
    child:number|null;
    offset:number;
    /** How much of the text is before the boundary. */
    at:number;
}

const side:gs.PrintableGenerator<Side> = gs.composite(tc => {
    const text = tc.draw(word, 'text')
    const isFallback = tc.draw(gs.booleans(), 'isFallback')
    const child = tc.draw(gs.sampledFrom(
        isFallback ? [null, 0, 2] : [null, 0]
    ), 'child')
    // A fallback textarea has a line break on either side of it.
    const size = child === null ?
        (isFallback ? 3 : 1) :
        (isFallback ? 1 : text.length)
    const offset = tc.draw(gs.integers({
        minValue: 0,
        maxValue: size
    }), 'offset')
    const isAfter = isFallback ?
        child === 2 || (child === null && offset > 1) :
        offset > 0
    const at = !isFallback && child === 0 ?
        offset :
        (isAfter ? text.length : 0)
    return { text, isFallback, child, offset, at }
})

function sideHtml ({ text, isFallback }:Side):string {
    return isFallback ? `\n<textarea>${text}</textarea>\n` : text
}

// Selection: a reader can select from one element into the next, and a
// boundary can be on the element itself, for example beside a fallback
// textarea. The text between the two stays selected, and restoring it
// never stops the module. A bare editor with a fallback textarea replaces
// its nodes and loses its place, so it is no oracle for that one.
property('a late script keeps a selection across two elements', {
    id: 'wild-env-selection-across-elements',
    property: 'wild-env-text-selection',
    cases: 60
}, async tc => {
    const first = tc.draw(side, 'first')
    const last = tc.draw(side, 'last')
    const backward = tc.draw(gs.booleans(), 'backward')

    const seen = await twins((tag, scope, page) => runLate({
        scope,
        page,
        tag,
        order: 'state-first',
        inner: sideHtml(first),
        tail: `<p id="mid">mid</p><${tag} id="last">` +
            `${sideHtml(last)}</${tag}>`,
        enter: page => page.evaluate(({ first, last, backward }) => {
            const place = (id:string, side:typeof first) => {
                const el = document.getElementById(id)!
                const node = side.child === null ?
                    el :
                    el.childNodes[side.child]
                return [node, side.offset] as [Node, number]
            }
            const ends = [place('host', first), place('last', last)]
            if (backward) ends.reverse()
            getSelection()!.setBaseAndExtent(...ends[0], ...ends[1])
        }, { first, last, backward }),
        look: page => page.evaluate(() => {
            const selection = getSelection()!
            const range = selection.rangeCount ?
                selection.getRangeAt(0) :
                document.createRange()
            const part = (el:Element) => {
                return Array.from(textNodes(el)).map(node => {
                    if (!range.intersectsNode(node)) return ''
                    return node.data.slice(
                        node === range.startContainer ?
                            range.startOffset :
                            0,
                        node === range.endContainer ?
                            range.endOffset :
                            node.length
                    )
                }).join('')
            }
            function * textNodes (el:Element):Generator<Text> {
                const walk = document.createTreeWalker(el, 4)
                while (walk.nextNode()) yield walk.currentNode as Text
            }
            const [one, two] = document.querySelectorAll('markdown-area')
            return {
                errors: (window as any).__chaos.errors.length,
                first: part(one),
                mid: part(document.getElementById('mid')!),
                last: part(two),
                focus: document.activeElement!.localName
            }
        })
    }))
    const want = {
        errors: 0,
        first: first.text.slice(first.at),
        mid: 'mid',
        last: last.text.slice(0, last.at),
        focus: 'body'
    }
    if (!first.isFallback && !last.isFallback) {
        same('selected text', { twin: seen.twin, host: want })
    }
    same('selected text', { twin: want, host: seen.host })
})

/** Count the clicks on an element that come from a press on it. */
function countClicks (page:Page, selector:string):Promise<void> {
    return page.evaluate(selector => {
        (window as any).landed = 0
        document.addEventListener('click', ev => {
            const el = ev.target as Element
            // The label's own click on its checkbox is no press.
            if (ev.detail && el.closest(selector)) (window as any).landed++
        })
    }, selector)
}

/**
 * How often a press on the text of a plain element clicks, when a script
 * moves that text into a new child before the mouse is released.
 */
async function clicksOnMovedText (text:string):Promise<number> {
    const page = await context.newPage()
    try {
        await page.setContent(doc({ body: `<b id="host">${text}</b>` }))
        await countClicks(page, '#host')
        await pointAt(page, '#host')
        await page.mouse.down()
        await page.evaluate(() => {
            const host = document.getElementById('host')!
            const child = document.createElement('i')
            child.append(...host.childNodes)
            host.append(child)
        })
        await pointAt(page, '#host > i')
        await page.mouse.up()
        return await page.evaluate(() => (window as any).landed)
    } finally {
        await page.close()
    }
}

// Input: a press that began before the script arrived still clicks when
// the mouse is released. WebKit clicks nothing when the pressed text was
// moved in between, by any script. The upgrade has to move the host's
// text into the editor, and the twin's text stays where it is, so for a
// press on that text the oracle is a plain element with moved text.
property('a click that straddles definition still lands', {
    id: 'wild-env-click-straddles-definition',
    property: 'wild-env-click-straddles-definition',
    cases: 40
}, async tc => {
    const pressed = tc.draw(gs.sampledFrom([
        '#link', '#button', '#label', '#host'
    ]), 'pressed')
    const when = tc.draw(order, 'order')
    const later = tc.draw(writes, 'writes')
    const text = tc.draw(word, 'text')
    const rest = tc.draw(words, 'rest')

    const seen = await twins((tag, scope, page) => runLate({
        scope,
        page,
        tag,
        order: when,
        writes: later,
        lead: '<a id="link" href="#went">go</a>' +
            '<button id="button">go</button>' +
            '<label id="label"><input type="checkbox">go</label><br>',
        inner: text + '\n' + rest,
        enter: async page => {
            await countClicks(page, pressed)
            await pointAt(page, pressed)
            await page.mouse.down()
        },
        leave: async page => {
            // On the text again. The toolbar may be where it was.
            const at = pressed === '#host' ? 'markdown-area' : pressed
            await pointAt(page, at)
            await page.mouse.up()
        },
        look: page => page.evaluate(() => ({
            landed: (window as any).landed,
            hash: location.hash,
            checked: document.querySelector('input')!.checked
        }))
    }))
    if (seen.twin.landed < 1) throw new Error('the click did not land')
    const isTextMoved = pressed === '#host' && when === 'state-first'
    const want = isTextMoved ?
        { ...seen.twin, landed: await clicksOnMovedText(text + '\n' + rest) } :
        seen.twin
    same('clicks', { twin: want, host: seen.host })
})

// Once the element is defined and the page has settled, an update to a
// forwarded attribute disturbs nothing: not the link target, not the
// selection, not focus, not the text or its undo history.
property('attribute updates leave a settled page alone', {
    id: 'wild-env-settled-page-state',
    property: 'wild-env-settled-page-state',
    cases: 40
}, async tc => {
    const later = tc.draw(gs.arrays(write, {
        minSize: 1,
        maxSize: 5
    }), 'writes')
    const inside = tc.draw(content, 'content')
    const typed = tc.draw(word, 'typed')
    const seen = await twins((tag, scope, page) => runLate({
        scope,
        page,
        tag,
        order: 'define-first',
        writes: later,
        inner: html(inside),
        enter: page => page.evaluate(typed => {
            location.hash = 'host'
            const editor = document
                .querySelector<MarkdownAreaElement>('markdown-area')!
            editor.focus()
            editor.setSelectionRange(0, 0)
            document.execCommand('insertText', false, typed)
            editor.setSelectionRange(0, typed.length)
        }, typed),
        look: async page => {
            const reader = await readPage(page)
            return page.evaluate(({ reader }) => {
                const editor = document
                    .querySelector<MarkdownAreaElement>('markdown-area')!
                const state = {
                    ...reader,
                    focused: document.activeElement === editor,
                    value: editor.value
                }
                editor.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'z',
                    ctrlKey: true,
                    bubbles: true,
                    cancelable: true
                }))
                return { ...state, undone: editor.value }
            }, { reader })
        }
    }))
    same('page state', seen)
    const want = {
        target: 'host',
        selected: typed,
        focused: true,
        value: typed + inside.text,
        undone: inside.text
    }
    same('page state', { twin: want, host: seen.host })
})
