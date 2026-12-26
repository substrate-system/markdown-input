import type { Browser, BrowserContext, Page } from 'playwright'
import type { TestCase } from '@hegeldev/hegel'
import * as gs from '@hegeldev/hegel/generators'
import { BROWSER_NAME, newContext } from '../harness/index.ts'
import type { ChaosServer } from '../harness/index.ts'

/**
 * Driver for the load-timing properties.
 *
 * A case is a document, a byte offset at which the response is parked,
 * a point at which the definition arrives, and host operations. Before
 * the driver acts at a park it waits until the page has parsed exactly
 * the bytes that were sent and the editor has caught up with them, so
 * the same draws always give the same interleaving.
 *
 * The oracle is the bare twin: the same document with a
 * `<markdown-area>` in place of the `<md-input>`, put through the same
 * schedule in a page of its own.
 */

/* ------------------------------ markup ----------------------------- */

export interface Node {
    tag:string;
    /** Text before the unique token of this element. */
    pad:string;
    kids:Node[];
}

export interface Child {
    /** Markup between the previous child and this one. */
    sep:string;
    node:Node;
}

/** Byte range of one top level child of the host. */
export interface Span {
    start:number;
    /** Just after the `>` of the start tag. */
    open:number;
    /** Just after the `>` of the end tag. */
    end:number;
}

export type HostTag = 'md-input'|'markdown-area'

export interface Markup {
    html:string;
    /** The element under test, which has the id `host`. */
    tag:HostTag;
    /** Offset of the `<` of the host's start tag. */
    hostStart:number;
    /** Just after the `>` of the host's start tag. */
    hostOpen:number;
    /** Offset of the `<` of the host's end tag. */
    hostEnd:number;
    spans:Span[];
    /** The tokens inside element children, in document order. */
    tokens:string[];
}

/** Escaped text, including multi-byte characters a split can cut. */
const pad = gs.sampledFrom([
    '', ' ', '\n', '&amp;', '&lt;i&gt;', '\u00e9', '\u65e5\u672c',
    '\u{1f600}', '# title\n', 'x'.repeat(300)
])

// Tags that nest legally. The parser splits a nested `<a>` in two.
const INLINE = ['i', 'b', 'span', 'em', 'code']
const BLOCK = ['pre', 'div', 'section', 'blockquote', 'ul', 'textarea', 'p']

function inline (depth:number):gs.PrintableGenerator<Node> {
    return gs.record({
        tag: gs.sampledFrom(INLINE),
        pad,
        kids: depth > 0 ?
            gs.arrays(inline(depth - 1), { maxSize: 2 }) :
            gs.just([] as Node[])
    })
}

/**
 * Text, comments and elements between the tags. A `<textarea>` is a
 * fallback textarea. The other elements are not supported content, but
 * the editor reads them as the bare twin does.
 */
export function children (opts:{
    minSize?:number;
} = {}):gs.PrintableGenerator<Child[]> {
    const tags = [...INLINE, ...BLOCK]
    return gs.arrays(gs.record({
        sep: gs.sampledFrom(['', '\n', '    ', 'bare *text*\n', '<!--c-->']),
        node: gs.record({
            tag: gs.sampledFrom(tags),
            pad,
            kids: gs.arrays(inline(1), { maxSize: 2 })
        })
    }), { minSize: opts.minSize ?? 0, maxSize: 4 })
}

const SCRIPT_TAG = {
    async: '<script type="module" async src="./sut.js"></script>',
    import: '<script>import("./sut.js").catch(() => {})</script>',
    injected: '<script>{ const s = document.createElement("script");' +
        's.type = "module"; s.src = "./sut.js";' +
        'document.head.append(s) }</script>',
    deferred: '<script type="module" src="./sut.js"></script>'
}

export type Form = keyof typeof SCRIPT_TAG

/** Every load form that does not wait for the parser. */
export const eagerForm = gs.sampledFrom<Form>([
    'import', 'injected', 'async'
])

/**
 * WebKit does not run a parser-inserted async module until the
 * response has ended, so `async` cannot define early there. The draw
 * is kept and mapped, so that a blob replays in both engines.
 */
function usable (form:Form):Form {
    return form === 'async' && BROWSER_NAME === 'webkit' ? 'import' : form
}

/** Lay out the document and record where everything is, in bytes. */
export function layout (kids:Child[], opts:{
    form:Form;
    head?:string;
    tag?:HostTag;
}):Markup {
    const tag = opts.tag ?? 'md-input'
    let html = ''
    const at = () => Buffer.byteLength(html)
    const tokens:string[] = []
    const spans:Span[] = []

    const open = (node:Node) => {
        const token = `[t${tokens.length}]`
        tokens.push(token)
        html += `<${node.tag} data-n="${tokens.length}">`
        const start = at()
        html += node.tag === 'ul' ? '<li>' : ''
        html += node.pad + token
        // A textarea holds only text.
        if (node.tag !== 'textarea') node.kids.forEach(write)
        html += node.tag === 'ul' ? '</li>' : ''
        html += `</${node.tag}>`
        return start
    }
    function write (node:Node) {
        open(node)
    }

    html += '<!DOCTYPE html><html><head><meta charset="utf-8">' +
        (opts.head ?? '') + SCRIPT_TAG[usable(opts.form)] +
        '</head><body><div id="other"></div><div id="home">'
    const hostStart = at()
    html += `<${tag} id="host">`
    const hostOpen = at()
    for (const { sep, node } of kids) {
        html += sep
        const start = at()
        const opened = open(node)
        spans.push({ start, open: opened, end: at() })
    }
    const hostEnd = at()
    html += `</${tag}></div><i id="sentinel"></i></body></html>`
    return { html, tag, hostStart, hostOpen, hostEnd, spans, tokens }
}

/** True when the parser holds a child of the host open at `offset`. */
export function insideChild (m:Markup, offset:number):boolean {
    return m.spans.some(s => offset >= s.open && offset < s.end)
}

/**
 * True when the host holds whitespace and nothing else at `offset`. An
 * `<md-input>` that is defined at that moment counts as empty and drops
 * the whitespace, where its bare twin keeps it. The difference is
 * accepted (see the content model in the spec), so no case that
 * compares the two defines the element there.
 */
export function blankAt (m:Markup, offset:number):boolean {
    const sent = Buffer.from(m.html).subarray(m.hostOpen, offset)
    // a tag that is still incomplete is not in the DOM yet
    return /^\s+(<[^>]*)?$/.test(sent.toString())
}

/** All offsets from the host's start tag up to its end tag. */
export function offsets (
    m:Markup,
    keep:(offset:number)=>boolean = () => true
):number[] {
    const out:number[] = []
    for (let i = m.hostStart; i <= m.hostEnd; i++) if (keep(i)) out.push(i)
    return out
}

/** Draw a split. Small choices are favoured by the structure. */
export function drawSplit (
    tc:TestCase,
    m:Markup,
    keep?:(offset:number)=>boolean
):number {
    const all = offsets(m, keep)
    tc.assume(all.length > 0)
    return tc.draw(gs.sampledFrom(all), 'split')
}

/**
 * Playwright polls on animation frames by default, and WebKit can stop
 * producing frames while a document is parked. Poll on a timer.
 */
export const POLL = { polling: 20 }

/* ------------------------------ driver ----------------------------- */

export type Op = 'move'|'reappend'|'remove-append'|'move-before'|
    'remove'|'attribute'|'clone'|'type'|'append-child'

/**
 * What a schedule draws. `append-child` is not here: a node the page
 * adds goes into the bare twin, and stays beside the wrapped editor.
 */
export const op = gs.sampledFrom<Op>([
    'move', 'reappend', 'remove-append', 'move-before', 'remove',
    'attribute', 'clone', 'type'
])

/** Operations that connect the host again. */
export const RECONNECTS = new Set<Op>([
    'move', 'reappend', 'remove-append', 'move-before'
])

export interface Schedule {
    markup:Markup;
    form:Form;
    split:number;
    /**
     * When the definition takes effect: before the host's tag is sent,
     * while the response is parked at `split`, after the response
     * finished, or never.
     */
    define:'before'|'split'|'after'|'never';
    /** At the split, before and after the definition (if it is there). */
    pre?:Op[];
    post?:Op[];
    /** After the response finished and the element is defined. */
    late?:Op[];
}

export interface Definition {
    readyState:string;
    host:boolean;
    sentinel:boolean;
}

export interface Observed {
    /** The value and default value of the editor, or of the twin. */
    value:string|null;
    defaultValue:string|null;
    html:string;
    hostText:string;
    /** How many child nodes the host has. */
    nodes:number;
    /** The same count for a host left out of the document, or null. */
    detachedNodes:number|null;
    /** Every `<md-input>` in the page has one toolbar and one editor. */
    allRendered:boolean;
    /** The editor is the one the server sent (see `prerendered`). */
    servedEditor:boolean;
    /** The value after the Bold button, or `format()` on the twin. */
    bold:string|null;
    /** `disabled` on the host reaches both parts. */
    disables:boolean;
    /** A child moved the host while that child was open. */
    moved:boolean;
    definitions:Definition[];
    errors:{ kind:string, message:string }[];
    /** The host existed when the operations at the split ran. */
    hostAtSplit:boolean;
}

/**
 * Records the parse state at the moment each element is defined, and
 * the authored elements that the parser has added so far. An editor
 * replaces the elements it reads, so the live DOM alone does not show
 * how far the parser is.
 */
const PAGE_HOOK = `(() => {
    const lt = window.__lt = {
        definitions: {}, host: null, parsed: new Set()
    }
    lt.editor = () => lt.host.localName === 'md-input' ?
        lt.host.querySelector(':scope > markdown-area') :
        lt.host
    const define = customElements.define
    customElements.define = function (name, ctor, opts) {
        const host = document.getElementById('host')
        lt.definitions[name] = [...lt.definitions[name] ?? [], {
            readyState: document.readyState,
            host: !!host,
            sentinel: !!document.getElementById('sentinel')
        }]
        return define.call(this, name, ctor, opts)
    }
    new MutationObserver(records => {
        for (const { addedNodes } of records) {
            for (const node of addedNodes) {
                if (node.nodeType !== 1) continue
                for (const el of [node, ...node.querySelectorAll('*')]) {
                    if (el.dataset?.n) lt.parsed.add(el.dataset.n)
                }
            }
        }
    }).observe(document, { childList: true, subtree: true })
})()`

/**
 * While a document is parked WebKit runs frames for some pages and not
 * for others, and the editor restyles its text in a frame. The host and
 * its twin are on two pages, so there a timer stands in for the frame.
 */
const FRAMES_BY_TIMER = `(() => {
    window.requestAnimationFrame = fn => {
        return setTimeout(() => fn(performance.now()), 16)
    }
    window.cancelAnimationFrame = id => clearTimeout(id)
})()`

export async function timingContext (
    browser:Browser
):Promise<BrowserContext> {
    const context = await newContext(browser)
    await context.addInitScript(PAGE_HOOK)
    if (BROWSER_NAME === 'webkit') {
        await context.addInitScript(FRAMES_BY_TIMER)
    }
    return context
}

/**
 * Wait until the parser has consumed the first `offset` bytes. The
 * expected state comes from writing the same bytes into an inert
 * document.
 */
export async function parsedUpTo (page:Page, m:Markup, offset:number) {
    const bytes = Buffer.from(m.html).subarray(0, offset)
    const prefix = new TextDecoder().decode(bytes, { stream: true })
    await page.waitForFunction(prefix => {
        const inert = document.implementation.createHTMLDocument('')
        inert.open()
        inert.write(prefix)
        const want = inert.getElementById('host')
        const host = document.getElementById('host')
        if (!want) {
            return !host && !!document.getElementById('home') ===
                !!inert.getElementById('home')
        }
        if (!host || host.textContent !== want.textContent) return false
        const { parsed } = (window as any).__lt
        return Array.from(want.querySelectorAll<HTMLElement>('[data-n]'))
            .every(el => parsed.has(el.dataset.n))
    }, prefix, POLL)
}

/**
 * Wait until the editor has taken over what the parser added: a message
 * task, then an animation frame.
 */
function settled (page:Page) {
    return page.evaluate(async () => {
        const wait = (ms:number) => new Promise(resolve => {
            setTimeout(resolve, ms)
        })
        const frame = () => new Promise(requestAnimationFrame)
        await wait(0)
        await frame()
        await frame()
        await wait(0)
    })
}

export async function whenDefined (page:Page, name = 'md-input') {
    await page.waitForFunction(name => !!customElements.get(name), name, POLL)
}

async function whenParsed (page:Page) {
    await page.waitForFunction(() => {
        return !!document.getElementById('sentinel') &&
            document.readyState !== 'loading'
    }, null, POLL)
}

function runOps (page:Page, ops:Op[]):Promise<boolean> {
    return page.evaluate(ops => {
        const lt = (window as any).__lt
        lt.host ??= document.getElementById('host')
        const host = lt.host as HTMLElement|null
        if (!host) return false
        const other = document.getElementById('other')!
        const home = document.getElementById('home')!
        for (const op of ops) {
            const parent = host.parentElement
            const away = parent === other ? home : other
            if (op === 'move') {
                away.append(host)
            } else if (op === 'reappend') {
                (parent ?? home).append(host)
            } else if (op === 'remove-append') {
                host.remove();
                (parent ?? home).append(host)
            } else if (op === 'move-before') {
                if (parent && 'moveBefore' in away) {
                    (away as any).moveBefore(host, null)
                } else {
                    away.append(host)
                }
            } else if (op === 'remove') {
                host.remove()
            } else if (op === 'attribute') {
                host.setAttribute('placeholder', 'v')
            } else if (op === 'append-child') {
                host.append(document.createElement('hr'))
            } else if (op === 'clone') {
                away.append(host.cloneNode(true))
            } else if (!customElements.get(host.localName)) {
                // before the upgrade a person types into the fallback
                const area = host.querySelector('textarea')
                if (area) area.value += 'typed'
            } else if (host.isConnected) {
                const editor = lt.editor()
                editor.focus()
                const end = editor.value.length
                editor.setSelectionRange(end, end)
                document.execCommand('insertText', false, 'typed')
            }
        }
        return true
    }, ops)
}

const pages = new WeakMap<BrowserContext, Page[]>()

/**
 * Lend out a page for one case. Every case navigates, so it gets a
 * fresh document and fresh custom element definitions, without the
 * cost of a new page. A page that failed in any way is thrown away.
 */
async function withPage<T> (
    context:BrowserContext,
    body:(page:Page)=>Promise<T>
):Promise<T> {
    const idle = pages.get(context) ?? []
    pages.set(context, idle)
    const page = idle.pop() ?? await context.newPage()
    page.setDefaultTimeout(120_000)
    try {
        const result = await body(page)
        idle.push(page)
        return result
    } catch (err) {
        await page.close()
        throw err
    }
}

/** Run one schedule in a fresh document. */
export async function run (
    server:ChaosServer,
    context:BrowserContext,
    s:Schedule
):Promise<Observed> {
    const m = s.markup
    const scope = server.scope()
    // A deferred module cannot take effect at a park.
    const early = s.form !== 'deferred'
    const cuts = [...new Set([m.hostStart, s.split])]
    const parks = ['tag', 'split'].slice(0, cuts.length)
    scope.route('/sut.js', {
        type: 'text/javascript; charset=utf-8',
        body: (await sutSource(server)),
        before: 'definition'
    })
    const url = scope.route('/index.html', {
        body: m.html,
        splitAt: cuts,
        pause: parks
    })

    try {
        return await withPage(context, async page => {
            const define = async () => {
                scope.gate('definition').open()
                if (early) await whenDefined(page)
            }
            await page.goto(url, { waitUntil: 'commit' })
            await scope.gate('tag').arrived
            await parsedUpTo(page, m, m.hostStart)
            if (s.define === 'before') await define()

            if (cuts.length > 1) {
                scope.gate('tag').open()
                await scope.gate('split').arrived
                await parsedUpTo(page, m, s.split)
                await settled(page)
            }
            let hostAtSplit = await runOps(page, s.pre ?? [])
            if (s.define === 'split') {
                await define()
                await settled(page)
            }
            hostAtSplit = await runOps(page, s.post ?? []) && hostAtSplit
            scope.gate(parks[parks.length - 1]).open()

            await whenParsed(page)
            if (s.define === 'after') await define()
            if (s.define !== 'never') await whenDefined(page)
            await settled(page)
            await runOps(page, s.late ?? [])

            await settled(page)

            const seen = await page.evaluate(() => {
                const { __lt: lt, __chaos: chaos } = window as any
                lt.host ??= document.getElementById('host')
                const host = lt.host as HTMLElement
                // An element that is out of the document is not set up.
                // Put it back, so that there is an editor to read.
                const detachedNodes = host.isConnected ?
                    null :
                    host.childNodes.length
                if (!host.isConnected) {
                    document.getElementById('home')!.append(host)
                }
                const editor = lt.editor()
                const all = document.querySelectorAll('md-input')
                const seen = {
                    value: editor?.value as string ?? null,
                    defaultValue: editor?.defaultValue as string ?? null,
                    html: host.outerHTML,
                    hostText: host.textContent ?? '',
                    nodes: host.childNodes.length,
                    detachedNodes,
                    allRendered: Array.from(all).every(chaos.rendered),
                    servedEditor: !!editor?.hasAttribute('data-served'),
                    moved: !!(window as any).moved,
                    definitions:
                        (lt.definitions[host.localName] ??
                            []) as Definition[],
                    errors: chaos.errors
                }

                // last, because it changes the value
                const button = host.querySelector<HTMLButtonElement>(
                    ':scope > [role="toolbar"] > [data-command="bold"]'
                )
                if (host.localName === 'md-input') button?.click()
                else editor.format?.('bold')
                const bold = editor?.value as string ?? null
                host.setAttribute('disabled', '')
                const disables = !!button?.disabled &&
                    !!editor?.hasAttribute('disabled')
                return { ...seen, bold, disables }
            })
            return { ...seen, hostAtSplit }
        })
    } finally {
        scope.dispose()
    }
}

let source:Promise<string>|undefined

function sutSource (server:ChaosServer):Promise<string> {
    source ??= fetch(server.url('/sut.js')).then(res => res.text())
    return source
}

/* ------------------------------ oracles ---------------------------- */

/**
 * The schedule for the bare twin of a schedule: `twin` is the twin's
 * document, and the response parks at the same point of the content.
 */
function twinSchedule (s:Schedule, twin:Markup):Schedule {
    const { hostStart, hostOpen } = s.markup
    // The twin's tag is longer, so inside the tag the offset holds.
    const split = s.split < hostOpen ?
        twin.hostStart + s.split - hostStart :
        twin.hostOpen + s.split - hostOpen
    return { ...s, markup: twin, split }
}

/**
 * Run a schedule on an `<md-input>` and on its bare twin. Throw unless
 * the two editors agree and the host holds a toolbar and an editor.
 */
export async function matchesTwin (
    server:ChaosServer,
    context:BrowserContext,
    s:Schedule,
    twin:Schedule
):Promise<Observed> {
    const [want, seen] = await Promise.all([
        run(server, context, twin),
        run(server, context, s)
    ])
    const problems:string[] = []
    if (seen.value !== want.value) problems.push('value')
    if (seen.defaultValue !== want.defaultValue) {
        problems.push('defaultValue')
    }
    if (seen.nodes !== 2) problems.push('child nodes')
    if (!seen.allRendered) problems.push('parts')
    if (seen.bold !== want.bold) problems.push('bold')
    if (!seen.disables) problems.push('disabled')
    if (seen.errors.length) problems.push('errors')
    if (problems.length) {
        const pick = (o:Observed) => JSON.stringify({
            value: o.value,
            defaultValue: o.defaultValue,
            bold: o.bold,
            nodes: o.nodes,
            errors: o.errors
        })
        throw new Error(
            `differs from the bare twin: ${problems.join(', ')}\n` +
            `define: ${s.define}\n` +
            `served: ${shown(s.markup, s.split)}\n` +
            `got:    ${pick(seen)}\n` +
            `twin:   ${pick(want)}\n` +
            `html:   ${seen.html}`
        )
    }
    return seen
}

/** `matchesTwin` for content that `layout` writes. */
export function contentMatchesTwin (
    server:ChaosServer,
    context:BrowserContext,
    kids:Child[],
    s:Schedule
):Promise<Observed> {
    const bare = layout(kids, { form: s.form, tag: 'markdown-area' })
    return matchesTwin(server, context, s, twinSchedule(s, bare))
}

/**
 * Serve the outer HTML of a rendered `<md-input>` in place of the host.
 * The served editor is marked, to tell it from one that the element
 * renders. The twin is that editor alone, with the id `host`.
 */
export function prerendered (form:Form, outer:string) {
    const inner = outer.slice(
        outer.indexOf('>') + 1,
        -'</md-input>'.length
    )
    // the toolbar holds no `<markdown-area`, so the first is the editor
    const cut = inner.indexOf('<markdown-area')
    const rest = inner.slice(cut + '<markdown-area'.length)
    const markup = around(
        layout([], { form }),
        inner.slice(0, cut) + '<markdown-area data-served' + rest
    )
    const empty = layout([], { form, tag: 'markdown-area' })
    const attrs = rest.slice(0, rest.indexOf('>'))
    const twin = around(
        empty,
        rest.slice(attrs.length + 1, -'</markdown-area>'.length),
        `<markdown-area id="host"${attrs}>`
    )
    // where the content of the served editor starts
    const content = markup.hostEnd - '</markdown-area>'.length -
        (twin.hostEnd - twin.hostOpen)

    /**
     * Before the served editor's content the twin parks in front of its
     * own tag. After the editor's end tag began, it parks at the end.
     */
    function twinOf (s:Schedule):Schedule {
        const split = s.split < content ?
            twin.hostStart :
            Math.min(twin.hostOpen + s.split - content, twin.hostEnd)
        return { ...s, markup: twin, split }
    }

    return { markup, twinOf }
}

/** Put markup in an empty host, and optionally change its tag. */
function around (empty:Markup, inner:string, startTag?:string):Markup {
    const bytes = Buffer.from(empty.html)
    const start = startTag ??
        bytes.subarray(empty.hostStart, empty.hostOpen).toString()
    const hostOpen = empty.hostStart + Buffer.byteLength(start)
    return {
        ...empty,
        html: bytes.subarray(0, empty.hostStart).toString() + start +
            inner + bytes.subarray(empty.hostEnd).toString(),
        hostOpen,
        hostEnd: hostOpen + Buffer.byteLength(inner)
    }
}

export function missing (tokens:string[], text:string):string[] {
    return tokens.filter(token => !text.includes(token))
}

/** The served host markup with the park marked, for failure notes. */
export function shown (m:Markup, split:number):string {
    const bytes = Buffer.from(m.html)
    return bytes.subarray(m.hostStart, split).toString() + ' || ' +
        bytes.subarray(split, m.hostEnd + `</${m.tag}>`.length).toString()
}
