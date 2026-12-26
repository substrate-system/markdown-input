import { before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import * as gs from '@hegeldev/hegel/generators'
import {
    BROWSER_NAME,
    ChaosServer,
    launch,
    newContext,
    property
} from './harness/index.ts'
import { installLab } from './rerender/lab.ts'
import type {
    Attrs,
    Authored,
    Reading,
    Route,
    Spec
} from './rerender/lab.ts'

/**
 * Hazards outside the catalog that need no fresh document: hostile
 * characters, depth and scale, the place an instance lives, the route
 * by which it is built, and moves that promise to keep state.
 *
 * Every case runs in one page where `md-input` is already defined.
 * Where content is involved the oracle is the bare twin: a bare
 * `<markdown-area>` put through the same steps.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page

before(async () => {
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    await context.addInitScript(installLab)
    page = await context.newPage()
    await page.goto(server.url('/defined.html'))
    await page.evaluate(() => customElements.whenDefined('md-input'))
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

/**
 * Text with no markup-significant character and no line break. Those
 * belong to the `serialization` properties. NUL, lone surrogates,
 * bidi controls and zero-width characters are all in this domain.
 */
const HOSTILE = [
    '\0', '\u0001', '\u001b', '\u007f', '\u0085', '\u200b', '\u200d',
    '\u202e', '\u2066', '\u2028', '\ufeff', '\ufffd', '\ufffe',
    '\ud800', '\udfff', '\u0301'
]
const hostileText = gs.arrays(gs.oneOf(
    gs.sampledFrom(HOSTILE),
    gs.characters({ excludeCharacters: '<>&"\'\r\n' })
), { maxSize: 8 }).map(parts => parts.join(''))

const routes = gs.sampledFrom<Route>([
    'detached', 'html', 'upgrade', 'template'
])

/** The content as an author can write it: text, or a fallback. */
function authored (
    how:'text'|'textarea'|'element',
    text:string,
    attrs:Attrs,
    route:Route
):Authored {
    const inner:Spec = { kind: 'text', text }
    const tag = how === 'textarea' ? 'textarea' : 'b'
    const children:Spec[] = how === 'text' ?
        [inner] :
        [{ kind: 'element', tag, note: null, kids: [inner] }]
    return { children, attrs, route }
}

/**
 * Connect a host and its bare twin with the same content, write
 * `later` to an attribute of both, and read both editors.
 */
function besideTwin (inside:Authored, later:string) {
    return page.evaluate(({ inside, later }) => {
        const lab = window.__lab
        lab.reset()
        const blank = lab.blank(inside)
        const run = (tag:'md-input'|'markdown-area') => {
            const lane = lab.lane()
            // Not displayed: WebKit is slow to find fonts for characters
            // from all of Unicode, and layout is not under test.
            lane.a.hidden = true
            const el = lab.connect(lane, tag, inside)
            const first = lab.read(el)
            el.setAttribute('aria-label', later)
            return { el, first, last: lab.read(el) }
        }
        const twin = run('markdown-area')
        const host = run('md-input')
        return {
            blank,
            rendered: lab.rendered(host.el),
            errors: lab.errors(),
            host: [host.first, host.last],
            twin: [twin.first, twin.last]
        }
    }, { inside, later })
}

// An ordinary expectation: text a page writes between the tags, or in a
// forwarded attribute, reaches the editor as it reaches a bare one.
property('hostile characters reach the editor as they reach a twin', {
    id: 'wild-dom-child-characters-survive',
    property: 'wild-dom-child-characters-survive'
}, async tc => {
    const inside = authored(
        tc.draw(
            gs.sampledFrom(['text', 'textarea', 'element'] as const),
            'how'
        ),
        tc.draw(hostileText, 'text'),
        { placeholder: tc.draw(hostileText, 'placeholder') },
        tc.draw(routes, 'route')
    )
    const seen = await besideTwin(inside, tc.draw(hostileText, 'later'))
    tc.assume(!seen.blank)
    assert.deepEqual(seen.host, seen.twin)
    assert.equal(seen.rendered, true)
    assert.deepEqual(seen.errors, [])
})

// The same without NUL, which no parser route can carry. What is left
// has no character that the parser or the editor may change, so the
// text itself is a second oracle.
property('characters other than NUL survive in content and attributes', {
    id: 'wild-dom-characters-survive-no-nul',
    property: 'wild-dom-child-characters-survive',
    cases: 500
}, async tc => {
    const text = tc.draw(
        hostileText.map(value => value.replaceAll('\0', '')),
        'text'
    )
    const inside = authored(
        tc.draw(gs.sampledFrom(['text', 'textarea'] as const), 'how'),
        text,
        { placeholder: text },
        tc.draw(routes, 'route')
    )
    const seen = await besideTwin(inside, text)
    tc.assume(!seen.blank)
    assert.deepEqual(seen.host, seen.twin)
    assert.equal(seen.host[0].value, text)
    assert.equal(seen.host[0].attrs.placeholder, text)
    assert.equal(seen.host[1].attrs['aria-label'], text)
    assert.equal(seen.rendered, true)
    assert.deepEqual(seen.errors, [])
})

/** Every place a host can put an element with DOM calls. */
const PLACES = [
    'body', 'form', 'table', 'select', 'button', 'a', 'p', 'li',
    'dialog', 'popover', 'contenteditable', 'foreignObject', 'math',
    'open-shadow', 'closed-shadow', 'slotted', 'fragment-first'
] as const
type Place = typeof PLACES[number]
/** Text and a fallback are supported; the rest is read as text. */
const KIDS = [
    '#text', 'textarea', 'span', 'p', 'a', 'button', 'form', 'li', 'ul',
    'svg', 'math', 'details', 'label', 'h1', 'img', 'input'
] as const

/**
 * Render the same content in `body` and in `place`, and a bare twin in
 * `place` too.
 */
function placed (args:{ place:Place, kids:string[] }) {
    const lab = window.__lab
    lab.reset()
    const build = (host:'md-input'|'markdown-area') => {
        const el = document.createElement(host)
        el.setAttribute('name', 'body')
        args.kids.forEach((tag, i) => {
            if (tag === '#text') {
                el.append('t' + i)
                return
            }
            const ns = tag === 'svg' ?
                'http://www.w3.org/2000/svg' :
                tag === 'math' ?
                    'http://www.w3.org/1998/Math/MathML' :
                    'http://www.w3.org/1999/xhtml'
            const kid = document.createElementNS(ns, tag)
            kid.setAttribute('data-n', String(i))
            if (tag !== 'img' && tag !== 'input') kid.textContent = 't' + i
            el.append(kid)
        })
        return el
    }

    const put = (el:HTMLElement, place:Place) => {
        if (place === 'open-shadow' || place === 'closed-shadow') {
            const host = document.createElement('div')
            document.body.append(host)
            host.attachShadow({
                mode: place === 'open-shadow' ? 'open' : 'closed'
            }).append(el)
        } else if (place === 'slotted') {
            const host = document.createElement('div')
            host.attachShadow({ mode: 'open' }).innerHTML = '<slot></slot>'
            host.append(el)
            document.body.append(host)
        } else if (place === 'fragment-first') {
            const fragment = document.createDocumentFragment()
            fragment.append(el)
            document.body.append(fragment)
        } else if (place === 'foreignObject') {
            const ns = 'http://www.w3.org/2000/svg'
            const svg = document.createElementNS(ns, 'svg')
            const fo = document.createElementNS(ns, 'foreignObject')
            svg.append(fo)
            document.body.append(svg)
            fo.append(el)
        } else if (place === 'math') {
            const ns = 'http://www.w3.org/1998/Math/MathML'
            const parent = document.createElementNS(ns, 'mtext')
            document.body.append(parent)
            parent.append(el)
        } else {
            const plain = place === 'popover' || place === 'contenteditable'
            const parent = document.createElement(plain ? 'div' : place)
            document.body.append(parent)
            if (place === 'popover') {
                parent.setAttribute('popover', 'manual')
                parent.showPopover?.()
            } else if (place === 'contenteditable') {
                parent.setAttribute('contenteditable', 'true')
            } else if (parent instanceof HTMLDialogElement) {
                parent.showModal()
            }
            parent.append(el)
        }
        return {
            rendered: lab.rendered(el),
            html: el.outerHTML,
            read: lab.read(el)
        }
    }
    return {
        reference: put(build('md-input'), 'body'),
        placed: put(build('md-input'), args.place),
        twin: put(build('markdown-area'), args.place).read,
        errors: lab.errors()
    }
}

async function checkPlace (place:Place, kids:string[]) {
    const seen = await page.evaluate(placed, { place, kids })
    assert.deepEqual(seen.placed, seen.reference)
    assert.deepEqual(seen.placed.read, seen.twin)
    assert.equal(seen.placed.rendered, true)
    assert.deepEqual(seen.errors, [])
}

// An ordinary expectation: an element renders the same wherever the
// host puts it. README "Use": just use the tag in your HTML.
property('the output does not depend on the ancestors', {
    id: 'wild-dom-placement-independent',
    property: 'wild-dom-placement-independent',
    cases: 1500
}, async tc => {
    const place = tc.draw(gs.sampledFrom(PLACES), 'place')
    const kids = tc.draw(
        gs.arrays(gs.sampledFrom(KIDS), { maxSize: 4 }),
        'kids'
    )
    await checkPlace(place, kids)
})

// The same property without a form inside a form, which the parser
// drops: .scratch/archive/faults/wild-dom-placement-independent.md.
property('the output does not depend on ancestors, forms aside', {
    id: 'wild-dom-placement-independent-no-form',
    property: 'wild-dom-placement-independent',
    cases: 300
}, async tc => {
    const place = tc.draw(gs.sampledFrom(PLACES), 'place')
    const kids = tc.draw(gs.arrays(
        gs.sampledFrom(KIDS.filter(kid => kid !== 'form')),
        { maxSize: 4 }
    ), 'kids')
    await checkPlace(place, kids)
})

const ROUTES = [
    'innerHTML', 'upper-case', 'insertAdjacentHTML', 'setHTMLUnsafe',
    'contextual-fragment', 'template-import', 'template-adopt',
    'DOMParser', 'clone-ancestor', 'range-surround', 'replaceWith',
    'is-attribute'
] as const

// An ordinary expectation: two spellings of the same insertion agree.
// The reference is the fragment parser, `innerHTML` on a `<div>`.
property('every way of building an instance gives the same DOM', {
    id: 'wild-dom-build-routes-agree',
    property: 'wild-dom-build-routes-agree',
    cases: 300
}, async tc => {
    const route = tc.draw(gs.sampledFrom(ROUTES), 'route')
    const kids = tc.draw(gs.arrays(
        gs.sampledFrom([
            '#text', 'textarea', 'span', 'p', 'button', 'h1', 'section'
        ]),
        { maxSize: 4 }
    ), 'kids')
    const seen = await page.evaluate(({ route, kids }) => {
        const lab = window.__lab
        lab.reset()
        const inner = kids
            .map((tag, i) => {
                return tag === '#text' ? `t${i}` : `<${tag}>${i}</${tag}>`
            })
            .join('')
        const html = `<md-input>${inner}</md-input>`
        const reference = document.createElement('div')
        const host = document.createElement('div')
        document.body.replaceChildren(reference, host)
        reference.innerHTML = html

        const template = document.createElement('template')
        template.innerHTML = html
        if (route === 'innerHTML') {
            host.innerHTML = html
        } else if (route === 'upper-case') {
            host.innerHTML = `<MD-Input>${inner}</MD-INPUT>`
        } else if (route === 'is-attribute') {
            host.innerHTML = `<md-input is="x-other">${inner}</md-input>`
            host.firstElementChild!.removeAttribute('is')
        } else if (route === 'insertAdjacentHTML') {
            host.insertAdjacentHTML('beforeend', html)
        } else if (route === 'setHTMLUnsafe') {
            if (host.setHTMLUnsafe) host.setHTMLUnsafe(html)
            else host.innerHTML = html
        } else if (route === 'contextual-fragment') {
            const range = document.createRange()
            range.selectNodeContents(host)
            host.append(range.createContextualFragment(html))
        } else if (route === 'template-import') {
            host.append(document.importNode(template.content, true))
        } else if (route === 'template-adopt') {
            host.append(template.content)
        } else if (route === 'DOMParser') {
            const other = new DOMParser()
                .parseFromString(html, 'text/html')
            host.append(other.body.firstElementChild!)
        } else if (route === 'clone-ancestor') {
            const wrap = template.content.cloneNode(true)
            host.append(wrap)
        } else if (route === 'replaceWith') {
            const mark = document.createElement('i')
            host.append(mark)
            mark.replaceWith(template.content)
        } else {
            // Outside the document, because this call inserts the new
            // parent while it is empty and moves the content after that.
            // Nodes added to a rendered host stay the page's own.
            const apart = document.createElement('div')
            apart.innerHTML = inner
            const range = document.createRange()
            range.selectNodeContents(apart)
            range.surroundContents(document.createElement('md-input'))
            host.append(...apart.childNodes)
        }
        const view = (parent:Element) => ({
            html: parent.innerHTML,
            rendered: lab.rendered(parent.firstElementChild!),
            read: lab.read(parent.firstElementChild!)
        })
        const twin = document.createElement('markdown-area')
        const template2 = document.createElement('template')
        template2.innerHTML = inner
        twin.append(template2.content)
        document.body.append(twin)
        return {
            reference: view(reference),
            host: view(host),
            twin: lab.read(twin),
            errors: lab.errors()
        }
    }, { route, kids })
    assert.deepEqual(seen.host, seen.reference)
    assert.deepEqual(seen.host.read, seen.twin)
    assert.equal(seen.host.rendered, true)
    assert.deepEqual(seen.errors, [])
})

// An ordinary expectation, from the DOM standard: `moveBefore` moves
// a node without resetting it. A bare editor put through the same move
// is the twin. WebKit here has no `moveBefore`, so it is skipped there.
property('moveBefore keeps the state of the editor', {
    id: 'wild-dom-move-before-keeps-state',
    property: 'wild-dom-move-before-keeps-state',
    skip: BROWSER_NAME === 'chromium' ?
        undefined :
        'only the Chromium build here has moveBefore'
}, async tc => {
    const state = tc.draw(gs.sampledFrom([
        'none', 'focus', 'selection', 'scroll', 'popover', 'undo',
        'button-focus'
    ]), 'state')
    const moves = tc.draw(
        gs.integers({ minValue: 1, maxValue: 3 }),
        'moves'
    )
    const seen = await page.evaluate(({ state, moves }) => {
        const lab = window.__lab
        const run = (tag:'md-input'|'markdown-area') => {
            lab.reset()
            const lane = lab.lane()
            const el = lab.connect(lane, tag, {
                children: [{
                    kind: 'text',
                    text: 'some words\n'.repeat(40)
                }],
                route: 'detached'
            })
            const editor = lab.editor(el)
            if (state === 'focus') editor.focus()
            if (state === 'selection') {
                editor.focus()
                editor.setSelectionRange(2, 7)
            }
            if (state === 'scroll') {
                editor.style.cssText =
                    'display:block;height:20px;overflow:auto'
                editor.scrollTop = 100
            }
            if (state === 'popover') {
                el.setAttribute('popover', 'manual')
                el.showPopover()
            }
            if (state === 'undo') lab.type(el, 'typed')
            // The twin has no toolbar. What it does with focus on
            // itself is what the host has to do for a button.
            if (state === 'button-focus') {
                (el.querySelector('button') ?? editor).focus()
            }
            const focused = document.activeElement
            const read = () => ({
                focus: document.activeElement === focused,
                onBody: document.activeElement === document.body,
                start: editor.selectionStart,
                end: editor.selectionEnd,
                scroll: editor.scrollTop,
                popover: el.matches(':popover-open'),
                value: editor.value
            })
            const first = read()
            for (let i = 0; i < moves; i++) {
                lab.move(lane, el, 'move-before')
            }
            const last = read()
            if (state === 'undo') {
                editor.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'z',
                    ctrlKey: true,
                    bubbles: true,
                    cancelable: true
                }))
            }
            const undone = editor.value
            return { first, last, undone, rendered: lab.rendered(el) }
        }
        const twin = run('markdown-area')
        const { rendered, ...host } = run('md-input')
        return {
            rendered,
            host,
            twin: {
                first: twin.first,
                last: twin.last,
                undone: twin.undone
            }
        }
    }, { state, moves })
    assert.equal(seen.rendered, true)
    assert.deepEqual(seen.host, seen.twin)
    if (state === 'undo') {
        assert.notEqual(seen.host.undone, seen.host.last.value)
    }
})

/** What an XML case puts between the tags. */
interface XmlContent {
    kids:string[];
    text:string;
}

type Stage = 'html'|'xml'|'page'

/**
 * Put a host and its bare twin through the same documents: `html` and
 * `xml` are new ones of that kind, `page` is this page. In the page the
 * text can be edited, so there `edit` types into it and makes it bold.
 */
async function throughDocuments (args:{
    inside:XmlContent,
    stages:Stage[],
    edit:boolean,
    wait:boolean
}) {
    const XHTML = 'http://www.w3.org/1999/xhtml'
    const { inside, stages, edit, wait } = args
    const lab = window.__lab
    lab.reset()
    const tree = (window.__chaos as unknown as {
        tree (node:Node):unknown;
    }).tree
    const make = (tag:'md-input'|'markdown-area') => {
        const el = document.createElement(tag)
        el.setAttribute('placeholder', 'a & b')
        for (const name of inside.kids) {
            if (name === '#text') {
                el.append(inside.text)
                continue
            }
            const kid = document.createElementNS(
                name === 'svg' ? 'http://www.w3.org/2000/svg' : XHTML,
                name
            )
            if (['span', 'b', 'textarea'].includes(name)) {
                kid.textContent = inside.text
            }
            el.append(kid)
        }
        return el
    }
    const run = async (tag:'md-input'|'markdown-area') => {
        const el = make(tag)
        const seen:{ arrived:Reading, left:Reading }[] = []
        for (const stage of stages) {
            const parent = stage === 'page' ?
                lab.lane().a :
                stage === 'html' ?
                    document.implementation.createHTMLDocument('').body :
                    document.implementation
                        .createDocument(XHTML, 'html').documentElement
            if (wait) {
                // Only a removal that lasts tears a setup down.
                el.remove()
                await lab.settle()
            }
            parent.append(el)
            const arrived = lab.read(el)
            if (stage === 'page' && edit) {
                lab.type(el, 'typed')
                const editor = lab.editor(el)
                editor.setSelectionRange(0, editor.value.length)
                if (tag === 'markdown-area') editor.format('bold')
                else {
                    el.querySelector<HTMLElement>(
                        '[data-command="bold"]'
                    )!.click()
                }
            }
            seen.push({ arrived, left: lab.read(el) })
        }
        return { seen, rendered: lab.rendered(el), tree: tree(el) }
    }
    const twin = await run('markdown-area')
    const host = await run('md-input')
    await lab.settle()
    return { twin, host, errors: lab.errors() }
}

/** A host drops content that is only whitespace, and its twin does not. */
function isBlank ({ kids, text }:XmlContent):boolean {
    return kids.every(kid => kid === '#text') &&
        !text.replaceAll('\u00a0', 'x').trim()
}

function checkStages (
    { host, twin, errors }:Awaited<ReturnType<typeof throughDocuments>>
) {
    assert.deepEqual(errors, [])
    assert.equal(host.rendered, true)
    assert.deepEqual(host.seen, twin.seen)
    // A move changes nothing that the editor holds.
    host.seen.slice(1).forEach(({ arrived }, i) => {
        assert.deepEqual(arrived, host.seen[i].left)
    })
}

// An ordinary expectation: moving a rendered element into an XML
// document and back throws nothing, and its editor keeps what it holds.
//
// The first property has everything between the tags, the second leaves
// out void elements and no-break spaces, which HTML serializes to what
// is not XML, and the third has only supported content.
const xmlAdoption = (id:string, tags:string[], alphabet:string) => {
    property('adoption into an XML document keeps the value', {
        id,
        property: 'wild-dom-xml-adoption'
    }, async tc => {
        const inside = {
            kids: tc.draw(gs.arrays(
                gs.sampledFrom(tags),
                { maxSize: 4 }
            ), 'kids'),
            text: tc.draw(gs.text({ alphabet, maxSize: 5 }), 'text')
        }
        tc.assume(!isBlank(inside) || !inside.kids.length)
        const back = tc.draw(gs.booleans(), 'back')
        const stages:Stage[] = back ?
            ['page', 'xml', 'page'] :
            ['page', 'xml']
        checkStages(await page.evaluate(throughDocuments, {
            inside,
            stages,
            edit: tc.draw(gs.booleans(), 'edit'),
            wait: tc.draw(gs.booleans(), 'wait')
        }))
    })
}
xmlAdoption(
    'wild-dom-xml-adoption',
    ['#text', 'textarea', 'span', 'br', 'img', 'input', 'svg'],
    'ab &<>\u00a0'
)
xmlAdoption(
    'wild-dom-xml-adoption-wellformed',
    ['#text', 'textarea', 'span', 'svg'],
    'ab &<>'
)
xmlAdoption(
    'wild-dom-xml-adoption-html-only',
    ['#text', 'textarea'],
    'ab &<>'
)

// The other direction: an element that connects in an XML document first
// is rendered there, by an XML parser. An ordinary expectation: it is
// what an HTML document gives, and it works once it is in the page.
property('an element connected in an XML document first', {
    id: 'wild-dom-xml-first-connect',
    property: 'wild-dom-xml-first-connect'
}, async tc => {
    const inside = {
        kids: tc.draw(gs.arrays(
            gs.sampledFrom(['#text', 'textarea', 'span', 'br', 'svg']),
            { maxSize: 4 }
        ), 'kids'),
        text: tc.draw(gs.text({ alphabet: 'ab &<>', maxSize: 8 }), 'text')
    }
    tc.assume(!isBlank(inside) || !inside.kids.length)
    const wait = tc.draw(gs.booleans(), 'wait')
    const connect = (stages:Stage[]) => page.evaluate(
        throughDocuments,
        { inside, stages, edit: true, wait }
    )
    const inXml = await connect(['xml'])
    checkStages(inXml)
    assert.deepEqual(inXml.host, (await connect(['html'])).host)
    checkStages(await connect(['xml', 'page']))
})

/** Forwarded attributes to write, and the values to give them. */
const STRINGS = [
    'name', 'placeholder', 'minlength', 'maxlength', 'aria-label',
    'aria-labelledby', 'aria-describedby', 'input-id'
]
const FLAGS = ['required', 'disabled', 'readonly']

interface Write {
    name:string;
    /** Null removes the attribute. */
    value:string|null;
}

/** What one write did below the host. */
interface Effect {
    /** The attribute had this value already. */
    equal:boolean;
    records:number;
    sameNodes:boolean;
    selectionKept:boolean;
    /** The editor has the value now. */
    arrived:boolean;
}

const write:gs.PrintableGenerator<Write> = gs.oneOf(
    gs.record({
        name: gs.sampledFrom(STRINGS),
        value: gs.oneOf(gs.none(), gs.sampledFrom(['', '1', '2']))
    }),
    gs.record({
        name: gs.sampledFrom(FLAGS),
        value: gs.oneOf(gs.none(), gs.just(''))
    })
)

/**
 * Write forwarded attributes one by one, with the editor's text
 * selected, and report what each write did below the host.
 */
async function writeSequence (args:{
    writes:Write[],
    via:'attribute'|'property',
    flags:string[]
}) {
    const lab = window.__lab
    lab.reset()
    const el = lab.connect(lab.lane(), 'md-input', {
        children: [{ kind: 'text', text: '**some** words' }],
        route: 'detached'
    })
    const editor = lab.editor(el)
    const settle = async () => {
        await new Promise(resolve => requestAnimationFrame(resolve))
        await lab.settle()
    }
    await settle()

    let records:MutationRecord[] = []
    const observer = new MutationObserver(list => { records.push(...list) })
    observer.observe(el, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true
    })
    const current:Record<string, string|null> = {}
    const out:Effect[] = []
    for (const { name, value } of args.writes) {
        const equal = value === (current[name] ?? null)
        const nodes = Array.from(editor.childNodes)
        getSelection()!.selectAllChildren(editor)
        const selected = String(getSelection())
        await settle()
        records = []
        if (args.via === 'property') {
            const isFlag = args.flags.includes(name)
            Reflect.set(el, name, isFlag ? value !== null : value)
        } else if (value === null) {
            el.removeAttribute(name)
        } else {
            el.setAttribute(name, value)
        }
        await settle()
        out.push({
            equal,
            // `setAttribute` records the page's own write on the host,
            // on any element, also when the value is the same.
            records: records.filter(({ type, target }) => {
                return type !== 'attributes' || target !== el
            }).length,
            sameNodes: nodes.every((node, i) => {
                return node === editor.childNodes[i]
            }),
            selectionKept: String(getSelection()) === selected,
            arrived: editor.getAttribute(
                name === 'input-id' ? 'id' : name
            ) === value
        })
        current[name] = value
    }
    observer.disconnect()
    getSelection()!.removeAllRanges()
    return out
}

// A write that changes nothing causes no mutation in the toolbar or
// the editor, and keeps the text and the selection in it.
property('writing the current value again mutates nothing', {
    id: 'wild-dom-equal-write-mutates-nothing',
    property: 'wild-dom-equal-write-mutates-nothing'
}, async tc => {
    // Each write is made one to three times in a row.
    const drawn = tc.draw(gs.arrays(gs.record({
        write,
        times: gs.integers({ minValue: 1, maxValue: 3 })
    }), { minSize: 1, maxSize: 4 }), 'writes')
    const via = tc.draw(
        gs.sampledFrom(['attribute', 'property'] as const),
        'via'
    )
    const writes = drawn.flatMap(({ write, times }) => {
        return Array<Write>(times).fill(write)
    })
    const seen = await page.evaluate(
        writeSequence,
        { writes, via, flags: FLAGS }
    )
    for (const step of seen) {
        assert.equal(step.arrived, true)
        if (!step.equal) {
            // the observer sees what a write that counts does
            assert.ok(step.records > 0)
            continue
        }
        assert.equal(step.records, 0)
        assert.equal(step.sameNodes, true)
        assert.equal(step.selectionKept, true)
    }
})

// The same, seen from a page that keeps an attribute in sync: an
// observer of the toolbar and the editor that writes its value back to
// the host must settle. The counter stops it, so a loop cannot hang
// the page.
property('an observer that writes an attribute back settles', {
    id: 'wild-dom-observer-write-back-settles',
    property: 'wild-dom-equal-write-mutates-nothing'
}, async tc => {
    const { name, value } = tc.draw(write, 'write')
    const kept = tc.draw(
        FLAGS.includes(name) ?
            gs.sampledFrom([null, '']) :
            gs.sampledFrom([null, '', '1', '2']),
        'kept'
    )
    const seen = await page.evaluate(async ({ name, value, kept }) => {
        const LIMIT = 50
        const lab = window.__lab
        lab.reset()
        const el = lab.connect(lab.lane(), 'md-input', {
            children: [{ kind: 'text', text: 'words' }],
            route: 'detached'
        })
        const put = (value:string|null) => {
            if (value === null) el.removeAttribute(name)
            else el.setAttribute(name, value)
        }
        let calls = 0
        const observer = new MutationObserver(() => {
            calls++
            if (calls >= LIMIT) observer.disconnect()
            else put(kept)
        })
        // Not the host itself: a write there is recorded on any
        // element, so writing back would loop without a component.
        for (const part of el.children) {
            observer.observe(part, {
                attributes: true,
                childList: true,
                subtree: true
            })
        }
        put(value)
        // Observer callbacks are microtasks, so a task runs after all
        // of them, whether they settled or hit the limit.
        await lab.settle()
        observer.disconnect()
        const editor = lab.editor(el)
        return {
            calls,
            now: editor.getAttribute(name === 'input-id' ? 'id' : name)
        }
    }, { name, value, kept })
    // One call for the page's write, one for the write back.
    assert.ok(seen.calls <= 2, `the observer ran ${seen.calls} times`)
    assert.equal(seen.now, seen.calls ? kept : value)
})
