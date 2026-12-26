import { before, after } from 'node:test'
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
    property,
    type Scope
} from './harness/index.ts'

/**
 * Hazards outside the catalog that need a fresh document per case:
 * what the page looks like when the component module evaluates, its
 * style policy, and the document kind.
 *
 * One page is reused, and each case navigates it.
 */

let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page
/** Server markup of a host and of a bare editor, with content. */
let served:string

before(async () => {
    server = await ChaosServer.start()
    server.route('/sut.iife.js', {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut({ format: 'iife' })
    })
    browser = await launch()
    context = await newContext(browser)
    page = await context.newPage()
    await page.goto(server.url('/defined.html'))
    served = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        const render = (tag:string, props:object, attrs:object) => {
            const element = customElements.get(tag) as unknown as {
                render (props:object, opts:object):string;
            }
            return element.render(props, { attrs, children: 'a & <b>' })
        }
        return render('md-input', { name: 'host-2' }, {}) +
            render('markdown-area', {}, { name: 'twin-2' })
    })
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
})

/** Run one case against its own routes. */
async function scoped (run:(scope:Scope)=>Promise<void>) {
    const scope = server.scope()
    try {
        await run(scope)
    } finally {
        scope.dispose()
    }
}

/** An empty host, one with text, and a bare twin with the same text. */
const HOSTS = '<md-input></md-input><md-input>words</md-input>' +
    '<markdown-area>words</markdown-area>'

/**
 * What the page holds once the component script has finished. Then it
 * makes the text bold, on the host with its button and on the twin with
 * `format()`, and writes and removes some forwarded attributes.
 */
function outcome () {
    // Not `document.querySelector`: a case may have clobbered it.
    const [empty, host] = document.getElementsByTagName('md-input')
    const twin = document.getElementsByTagName('markdown-area')
        .item(2) as MarkdownAreaElement
    const seen = {
        defined: !!customElements.get('md-input'),
        rendered: [empty, host].map(el => window.__chaos.rendered(el)),
        same: [] as boolean[],
        mirrored: [] as boolean[],
        errors: [] as string[]
    }
    // An editor whose setup failed has no `format`.
    if (seen.rendered.every(Boolean) && twin.format) {
        const editor = host
            .querySelector<MarkdownAreaElement>('markdown-area')!
        const compare = () => {
            seen.same.push(!!twin.value && editor.value === twin.value)
        }
        compare()
        for (const area of [editor, twin]) area.setSelectionRange(0, 5)
        host.querySelector<HTMLElement>('[data-command="bold"]')!.click()
        twin.format('bold')
        compare()
        for (const name of ['name', 'placeholder', 'disabled']) {
            host.setAttribute(name, 'x')
            seen.mirrored.push(editor.hasAttribute(name))
            host.removeAttribute(name)
            seen.mirrored.push(!editor.hasAttribute(name))
        }
    }
    seen.errors = window.__chaos.errors.map(err => err.message)
    return seen
}
const HEALTHY = {
    defined: true,
    rendered: [true, true],
    same: [true, true],
    mirrored: Array(6).fill(true),
    errors: []
}
const SCRIPT = '<script type="module" src="./sut.js"></script>'

// README "Use": just import, then use the tag in your HTML. HTML lets
// named elements shadow members of `document`, so an author's `name`
// is hostile input. An ordinary expectation: it cannot stop the
// element from being defined.
const NAMES = [
    'title', 'createElement', 'querySelector', 'querySelectorAll',
    'documentElement', 'body',
    'head', 'defaultView', 'createRange', 'importNode', 'addEventListener',
    'customElements', 'HTMLElement', 'localStorage', 'MutationObserver'
]
property('a named element on the page does not stop definition', {
    id: 'wild-dom-named-element-clobbering',
    property: 'wild-dom-named-element-clobbering',
    cases: 150
}, async tc => {
    const tag = tc.draw(
        gs.sampledFrom(['img', 'form', 'embed', 'object', 'iframe']),
        'tag'
    )
    const attr = tc.draw(gs.sampledFrom(['name', 'id']), 'attr')
    const name = tc.draw(gs.sampledFrom(NAMES), 'name')
    await scoped(async scope => {
        const body = `<${tag} ${attr}="${name}"></${tag}>` +
            HOSTS + SCRIPT
        await page.goto(scope.route('/index.html', { body: doc({ body }) }))
        assert.deepEqual(await page.evaluate(outcome), HEALTHY)
    })
})

// Host scripts that ran before the component. Each wrapper behaves as
// the original does for every caller that only constructs or extends
// it. An ordinary expectation: the element is still defined, or the
// import says why it is not.
const WRAPPERS = {
    none: '',
    HTMLElement: `
        const Native = window.HTMLElement
        window.HTMLElement = function HTMLElement () {
            return Reflect.construct(Native, [], new.target)
        }
        Object.setPrototypeOf(window.HTMLElement, Native)
        window.HTMLElement.prototype = Native.prototype`,
    MutationObserver: `
        const Native = window.MutationObserver
        window.MutationObserver = class extends Native {}`,
    define: `
        const define = customElements.define
        customElements.define = function (...args) {
            return define.apply(this, args)
        }`,
    innerHTML: `
        const real = Object.getOwnPropertyDescriptor(
            Element.prototype, 'innerHTML')
        Object.defineProperty(Element.prototype, 'innerHTML', {
            ...real,
            set (value) { real.set.call(this, String(value)) }
        })`,
    createElement: `
        const create = Document.prototype.createElement
        Document.prototype.createElement = function (...args) {
            return create.apply(this, args)
        }`
}
type Wrapper = keyof typeof WRAPPERS
property('transparent wrappers around globals are tolerated', {
    id: 'wild-dom-wrapped-globals',
    property: 'wild-dom-wrapped-globals'
}, async tc => {
    const wrapped = tc.draw(gs.subsequences(
        Object.keys(WRAPPERS) as Wrapper[]
    ), 'wrapped')
    await scoped(async scope => {
        const head = wrapped
            .map(name => `<script>{${WRAPPERS[name]}}</script>`)
            .join('')
        const body = HOSTS + SCRIPT
        await page.goto(scope.route('/index.html', {
            body: doc({ head, body })
        }))
        assert.deepEqual(await page.evaluate(outcome), HEALTHY)
    })
})

// The same property without the wrapped `HTMLElement`, reported in
// .scratch/archive/faults/wild-dom-wrapped-globals.md.
property('transparent wrappers around globals are tolerated, base aside', {
    id: 'wild-dom-wrapped-globals-others',
    property: 'wild-dom-wrapped-globals'
}, async tc => {
    const wrapped = tc.draw(gs.subsequences(
        (Object.keys(WRAPPERS) as Wrapper[])
            .filter(name => name !== 'HTMLElement')
    ), 'wrapped')
    await scoped(async scope => {
        const head = wrapped
            .map(name => `<script>{${WRAPPERS[name]}}</script>`)
            .join('')
        const body = HOSTS + SCRIPT
        await page.goto(scope.route('/index.html', {
            body: doc({ head, body })
        }))
        assert.deepEqual(await page.evaluate(outcome), HEALTHY)
    })
})

// An enumerable property on `Object.prototype` is what old libraries
// and prototype-pollution bugs leave behind. An ordinary expectation:
// one on a common name does not stop the element from being defined.
// The README names four keys as unsupported, `value`, `writable`, `get`
// and `set`, because every property descriptor inherits them.
property('a polluted Object.prototype does not stop definition', {
    id: 'wild-dom-polluted-prototype',
    property: 'wild-dom-polluted-prototype'
}, async tc => {
    const key = tc.draw(gs.sampledFrom([
        'extend', 'name', 'enumerable', 'disabled', 'bubbles',
        'children', 'attrs', 'childList', 'subtree', 'length'
    ]), 'key')
    const value = tc.draw(gs.sampledFrom([1, 'x', true, null]), 'value')
    await scoped(async scope => {
        const head = '<script>Object.prototype[' + JSON.stringify(key) +
            '] = ' + JSON.stringify(value) + '</script>'
        const body = HOSTS + SCRIPT
        await page.goto(scope.route('/index.html', {
            body: doc({ head, body })
        }))
        assert.deepEqual(await page.evaluate(outcome), HEALTHY)
    })
})

interface Styled {
    violations:string[];
    rendered:boolean;
    /** Uncaught errors that are not violations. */
    errors:string[];
}

/**
 * Load a page with a strict style policy and one `tag` in it, use the
 * element, and return every policy violation of the page.
 */
async function underPolicy (
    scope:Scope,
    tag:'md-input'|'markdown-area',
    policy:string,
    style:'none'|'cssom'|'nonce'
):Promise<Styled> {
    const kid = '<i class="kid">kid</i>' + (style === 'nonce' ?
        '<style nonce="n1">.kid { color: red }</style>' :
        '')
    const cssom = '<script nonce="n1">' +
        'document.querySelector(".kid").style.color = "red"</script>'
    const listen = '<script>window.violations = [];' +
        'document.addEventListener("securitypolicyviolation", ev => {' +
        'violations.push([ev.effectiveDirective, ev.blockedURI,' +
        'ev.sample].join(" ")) })</script>'
    // The blocked attribute shows that the listener hears violations.
    const body = `<b style="color: red"></b><${tag}>words ${kid}</${tag}>` +
        (style === 'cssom' ? cssom : '') + SCRIPT
    await page.goto(scope.route(`/${tag}.html`, {
        headers: { 'content-security-policy': policy },
        body: doc({ head: listen, body })
    }))
    return page.evaluate(async tag => {
        const el = document.querySelector<HTMLElement>(tag)!
        const editor = document
            .querySelector<MarkdownAreaElement>('markdown-area')!
        const settle = async () => {
            await new Promise(resolve => requestAnimationFrame(resolve))
            await new Promise(resolve => setTimeout(resolve, 0))
        }
        await settle()
        for (const command of ['bold', 'heading', 'task-list'] as const) {
            editor.focus()
            editor.setSelectionRange(0, 5)
            if (tag === 'markdown-area') editor.format(command)
            else {
                el.querySelector<HTMLElement>(
                    `[data-command="${command}"]`
                )!.click()
            }
            await settle()
        }
        for (const name of ['disabled', 'required', 'placeholder']) {
            el.setAttribute(name, '')
            el.removeAttribute(name)
        }
        el.remove()
        await settle()
        document.body.append(el)
        await settle()
        return {
            violations: (window as unknown as { violations:string[] })
                .violations,
            rendered: tag === 'markdown-area' ||
                window.__chaos.rendered(el),
            errors: window.__chaos.errors
                .filter(err => err.kind !== 'csp')
                .map(err => err.message)
        }
    }, tag)
}

// An ordinary expectation: under a strict style policy the wrapper
// causes no violation that a bare editor on the same page does not.
const CSP_GROUPS = [
    ['wild-dom-csp-styled-child', ['none', 'cssom', 'nonce']],
    ['wild-dom-csp-nonce-style-child', ['none', 'nonce']]
] as const
for (const [id, styles] of CSP_GROUPS) {
    property('the wrapper adds no violation of a strict style policy', {
        id,
        property: id
    }, async tc => {
        const style = tc.draw(gs.sampledFrom(styles), 'style')
        // A policy that allows the style. One that the page's own content
        // breaks is broken again when that content moves.
        const policy = tc.draw(gs.sampledFrom([
            "style-src 'self' 'nonce-n1'",
            "style-src 'nonce-n1'",
            ...(style === 'nonce' ? [] : ["style-src 'none'"])
        ]), 'policy')
        await scoped(async scope => {
            const twin = await underPolicy(
                scope, 'markdown-area', policy, style
            )
            const host = await underPolicy(scope, 'md-input', policy, style)
            assert.ok(twin.violations.length > 0)
            const added = [...host.violations]
            for (const known of twin.violations) {
                const at = added.indexOf(known)
                if (at >= 0) added.splice(at, 1)
            }
            assert.deepEqual(added, [])
            assert.equal(host.rendered, true)
            assert.deepEqual(host.errors, twin.errors)
        })
    })
}

// An XHTML page is still a page. The component is loaded as a classic
// script, since module scripts do not run in XML documents. Each case
// loads the same markup, valid in both syntaxes, as XHTML and as HTML.
const DOCUMENTS = {
    html: {
        type: 'text/html',
        page: (head:string, body:string) => doc({ head, body })
    },
    xhtml: {
        type: 'application/xhtml+xml',
        page: (head:string, body:string) => {
            return '<html xmlns="http://www.w3.org/1999/xhtml">' +
                `<head><title>t</title>${head}</head>` +
                `<body>${body}</body></html>`
        }
    }
}

/**
 * WebKit may turn a no-break space into a plain one when a key is typed
 * beside it, in any editor. So after typing the two count as the same.
 */
function plainSpaces<T> (seen:T):T {
    return JSON.parse(JSON.stringify(seen).replaceAll('\u00a0', ' '))
}

/**
 * Load a form with an empty host, a host with `inner` and server markup,
 * each beside a bare twin. Then read, type into and format all of them,
 * and submit the form.
 */
async function xmlPage (
    scope:Scope,
    kind:keyof typeof DOCUMENTS,
    inner:string,
    timing:'before'|'after'
) {
    const { type, page: wrap } = DOCUMENTS[kind]
    const script = '<script src="/sut.iife.js"></script>'
    const pairs = ['', inner].map((content, i) => {
        return `<p><md-input name="host-${i}">${content}</md-input>` +
            `<markdown-area name="twin-${i}">${content}</markdown-area></p>`
    }).join('')
    const action = scope.route('/submitted.html', { body: doc() })
    const body = `<form action="${action}">${pairs}<p>${served}</p></form>`
    await page.goto(scope.route(`/page.${kind}`, {
        type,
        body: wrap(
            timing === 'before' ? script : '',
            body + (timing === 'after' ? script : '')
        )
    }))

    const read = () => page.evaluate(() => {
        const hosts = Array.from(document.querySelectorAll('md-input'))
        const values = (selector:string) => Array.from(
            document.querySelectorAll<MarkdownAreaElement>(selector),
            area => [area.value, area.defaultValue]
        )
        return {
            rendered: hosts.map(el => {
                return el.childNodes.length === 2 &&
                    window.__chaos.rendered(el)
            }),
            hosts: values('md-input > markdown-area'),
            twins: values('p > markdown-area'),
            errors: window.__chaos.errors.map(err => err.message)
        }
    })
    // The editor styles its first text in a frame, and that can put the
    // caret back to the start, on the bare twin as well.
    await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve))
        await new Promise(resolve => requestAnimationFrame(resolve))
        await new Promise(resolve => setTimeout(resolve, 0))
    })
    const first = await read()

    // Only one element has focus, so they take turns.
    for (const selector of ['md-input > markdown-area', 'p > markdown-area']) {
        for (let i = 0; i < first.rendered.length; i++) {
            await page.evaluate(([selector, i]) => {
                const area = document.querySelectorAll<MarkdownAreaElement>(
                    selector as string
                )[i as number]
                area.focus()
                area.setSelectionRange(area.value.length, area.value.length)
            }, [selector, i])
            await page.keyboard.type('xy')
        }
    }
    const typed = plainSpaces(await read())

    await page.evaluate(() => {
        for (const host of document.querySelectorAll('md-input')) {
            const editor = host
                .querySelector<MarkdownAreaElement>('markdown-area')!
            const twin = host.nextElementSibling as MarkdownAreaElement
            const end = editor.value.length
            editor.setSelectionRange(end - 2, end)
            host.querySelector<HTMLElement>('[data-command="bold"]')!.click()
            twin.setSelectionRange(end - 2, end)
            twin.format('bold')
        }
    })
    const bold = plainSpaces(await read())

    await Promise.all([
        page.waitForURL(url => url.pathname.endsWith('/submitted.html')),
        page.evaluate(() => document.querySelector('form')!.requestSubmit())
    ])
    const sent = plainSpaces([...new URL(page.url()).searchParams])
    return { first, typed, bold, sent }
}

async function checkXmlPage (inner:string, timing:'before'|'after') {
    await scoped(async scope => {
        const html = await xmlPage(scope, 'html', inner, timing)
        const xhtml = await xmlPage(scope, 'xhtml', inner, timing)
        for (const { first, typed, bold, sent } of [xhtml, html]) {
            for (const seen of [first, typed, bold]) {
                assert.deepEqual(seen.rendered, [true, true, true])
                assert.deepEqual(seen.hosts, seen.twins)
                assert.deepEqual(seen.errors, [])
            }
            first.hosts.forEach(([value], i) => {
                const want = plainSpaces(value) + 'xy'
                assert.equal(typed.hosts[i][0], want)
                assert.notEqual(bold.hosts[i][0], want)
            })
            // A form sends line breaks as CRLF.
            assert.deepEqual(
                sent.map(([name, value]) => {
                    return [name, value.replaceAll('\r\n', '\n')]
                }),
                bold.hosts.flatMap(([value], i) => [
                    [`host-${i}`, value],
                    [`twin-${i}`, value]
                ])
            )
        }
        // Only the values. On an HTML page WebKit gives a bare editor
        // from server markup no default value when it is defined early.
        assert.deepEqual(xhtml.sent, html.sent)
        for (const step of ['first', 'typed'] as const) {
            const values = [xhtml, html].map(seen => {
                return seen[step].hosts.map(([value]) => value)
            })
            assert.deepEqual(values[0], values[1])
        }
    })
}

const timings = gs.sampledFrom(['before', 'after'] as const)

// An ordinary expectation: the element renders, takes its content, edits
// and submits on an XHTML page as it does on an HTML page.
property('an element on an XHTML page works as on an HTML page', {
    id: 'wild-dom-xhtml-page',
    property: 'wild-dom-xhtml-page',
    cases: 30
}, async tc => {
    const text = tc.draw(gs.arrays(gs.sampledFrom([
        'words', '# one\n\n- two', '**x**', 'a &amp; b', '&lt;b&gt;',
        '&amp;nbsp;', ']]&gt;', '&#160;'
    ]), { maxSize: 3 }), 'text').join('')
    const isTextarea = tc.draw(gs.booleans(), 'textarea')
    // A host drops content that is only whitespace. microtags looks for
    // it in `innerHTML`, where only HTML writes a no-break space as an
    // entity, so in XML that counts as whitespace too.
    tc.assume(isTextarea || !/^(&#160;)+$/.test(text))
    const inner = isTextarea ? `<textarea>${text}</textarea>` : text
    await checkXmlPage(inner, tc.draw(timings, 'timing'))
})

// The same with other elements between the tags, which the editor reads
// as text.
property('an XHTML page reads elements between the tags as HTML does', {
    id: 'wild-dom-xhtml-page-children',
    property: 'wild-dom-xhtml-page',
    cases: 30
}, async tc => {
    const kids = tc.draw(gs.arrays(gs.sampledFrom([
        '<b>x</b>', '<br/>', '<i>a &amp; b</i>', '<i>&#160;</i>',
        '<svg xmlns="http://www.w3.org/2000/svg"><g></g></svg>'
    ]), { maxSize: 3 }), 'kids')
    await checkXmlPage(kids.join(''), tc.draw(timings, 'timing'))
})

// `document.write` and `document.open` after load are legacy but
// legal. An ordinary expectation: markup written after the element is
// defined renders what the same markup in the served page renders.
//
// Both sides go through the page parser. Comparing with `innerHTML`
// instead only shows that the parser connects the element before its
// children exist, which is catalog property
// definition-timing-confluence.
property('document.write after load renders as served markup does', {
    id: 'wild-dom-document-write',
    property: 'wild-dom-document-write'
}, async tc => {
    const kids = tc.draw(gs.arrays(
        gs.sampledFrom(['#text', 'textarea', 'b']),
        { maxSize: 3 }
    ), 'kids')
    const rounds = tc.draw(
        gs.integers({ minValue: 1, maxValue: 3 }),
        'rounds'
    )
    const inner = kids.map((tag, i) => {
        return tag === '#text' ? `t${i} ` : `<${tag}>${i}</${tag}>`
    }).join('')
    const html = `<md-input>${inner}</md-input>` +
        `<markdown-area>${inner}</markdown-area>`
    await scoped(async scope => {
        await page.goto(scope.route('/index.html', {
            body: doc({
                head: '<script src="/sut.iife.js"></script>',
                body: html
            })
        }))
        const seen = await page.evaluate(async ({ html, rounds }) => {
            // The editor takes what the parser added in a message task,
            // and styles it in a frame. A timer does not wait for that
            // task, which WebKit can deliver late. A message sent after
            // the editor's does.
            const settle = async () => {
                await new Promise(resolve => setTimeout(resolve, 0))
                await new Promise<void>(resolve => {
                    const { port1, port2 } = new MessageChannel()
                    port1.onmessage = () => {
                        port1.close()
                        resolve()
                    }
                    port2.postMessage(null)
                })
                await new Promise(resolve => requestAnimationFrame(resolve))
                await new Promise(resolve => setTimeout(resolve, 0))
            }
            const read = () => {
                const host = document.querySelector('md-input')!
                const [editor, twin] = Array.from(document
                    .querySelectorAll<MarkdownAreaElement>('markdown-area'))
                return {
                    rendered: window.__chaos.rendered(host),
                    children: host.childNodes.length,
                    html: host.outerHTML,
                    editor: [editor.value, editor.defaultValue],
                    twin: [twin.value, twin.defaultValue]
                }
            }
            await settle()
            const want = read()
            const out:typeof want[] = []
            for (let i = 0; i < rounds; i++) {
                document.open()
                document.write('<!DOCTYPE html><body>' + html)
                document.close()
                await settle()
                out.push(read())
            }
            return { want, out }
        }, { html, rounds })
        for (const got of [seen.want, ...seen.out]) {
            assert.deepEqual(got, seen.want)
            assert.equal(got.rendered, true)
            assert.equal(got.children, 2)
            assert.deepEqual(got.editor, got.twin)
        }
    })
})
