import type { BrowserContext, Page } from 'playwright'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
import * as gs from '@hegeldev/hegel/generators'

/**
 * Helpers shared by the host environment properties.
 */

/** A state of the storage that a debug logger would read. */
export type StorageState =
    |{ kind:'debug', value:string }
    |{ kind:'getItem-throws' }
    |{ kind:'denied' }
    |{ kind:'null' }

export interface Child {
    tag:string;
    text:string;
}

/** What a page may write between the tags. */
export interface Content {
    kind:'text'|'textarea';
    text:string;
}

/** What a page can observe of one instance. */
export interface View {
    toolbars:number;
    editors:number;
    value:string|null;
    html:string;
}

/** What an editor holds. */
export interface Held {
    value:string;
    defaultValue:string;
}

export interface HostTools {
    set (state:StorageState):void;
    clear ():void;
    /** What a script that reads `DEBUG` gets, or which read throws. */
    probe ():StorageState;
    make (content:Content):HTMLElement;
    view (el:Element):View;
    /**
     * Select all of the editor's text, call `bold`, then type at the
     * end. Returns what the editor holds at first and after each step.
     */
    use (editor:MarkdownAreaElement, bold:()=>void):Held[];
    build (children:Child[], example?:string|null):HTMLElement;
}

export interface ChaosWindow {
    __host:HostTools;
    __chaos:{
        errors:{ kind:string, message:string }[];
        rendered:(el:Element)=>boolean;
    };
}

/**
 * Installed before any page script.
 *
 * `__host.set` puts the storage into a state and `__host.clear` puts
 * it back the way the browser made it, so a case can turn a fault on
 * and off between two operations. `denied` is what a document without
 * storage access sees: reading the `localStorage` property throws.
 */
export const HOST_SCRIPT = `(() => {
    if (window.__host) return
    const own = Object.getOwnPropertyDescriptor(window, 'localStorage')
    const getItem = Storage.prototype.getItem
    const host = {}
    host.clear = () => {
        Object.defineProperty(window, 'localStorage', own)
        Storage.prototype.getItem = getItem
        window.localStorage.removeItem('DEBUG')
    }
    host.set = state => {
        host.clear()
        if (state.kind === 'debug') {
            window.localStorage.setItem('DEBUG', state.value)
        } else if (state.kind === 'getItem-throws') {
            Storage.prototype.getItem = () => {
                throw new DOMException('injected', 'SecurityError')
            }
        } else {
            Object.defineProperty(window, 'localStorage', {
                configurable: true,
                get () {
                    if (state.kind === 'null') return null
                    throw new DOMException('injected', 'SecurityError')
                }
            })
        }
    }
    host.probe = () => {
        let storage
        try {
            storage = window.localStorage
        } catch {
            return { kind: 'denied' }
        }
        if (storage === null) return { kind: 'null' }
        try {
            return { kind: 'debug', value: storage.getItem('DEBUG') }
        } catch {
            return { kind: 'getItem-throws' }
        }
    }
    host.make = content => {
        const el = document.createElement('md-input')
        if (content.kind === 'textarea') {
            const area = document.createElement('textarea')
            area.textContent = content.text
            el.append(area)
        } else if (content.text) {
            el.append(content.text)
        }
        return el
    }
    host.view = el => {
        const all = selector => el.querySelectorAll(selector)
        const editors = all(':scope > markdown-area')
        return {
            toolbars: all(':scope > [role="toolbar"]').length,
            editors: editors.length,
            value: editors[0]?.value ?? null,
            html: el.outerHTML
        }
    }
    host.use = (editor, bold) => {
        const read = () => ({
            value: editor.value,
            defaultValue: editor.defaultValue
        })
        const seen = [read()]
        editor.focus()
        editor.setSelectionRange(0, editor.value.length)
        bold()
        seen.push(read())
        const end = editor.value.length
        editor.focus()
        editor.setSelectionRange(end, end)
        document.execCommand('insertText', false, 'typed')
        seen.push(read())
        return seen
    }
    host.build = (children, example) => {
        const el = document.createElement('md-input')
        if (typeof example === 'string') el.setAttribute('example', example)
        for (const c of children) {
            const node = document.createElement(c.tag)
            node.textContent = c.text
            el.append(node)
        }
        return el
    }
    window.__host = host
})()`

export async function installHost (context:BrowserContext) {
    // Several browsers share the machine. A slow navigation is not a
    // finding, so waits are long.
    context.setDefaultTimeout(180_000)
    await context.addInitScript(HOST_SCRIPT)
}

/** A page with the component defined and the helpers installed. */
export async function definedPage (
    context:BrowserContext,
    url:string
):Promise<Page> {
    const page = await context.newPage()
    await page.goto(url)
    await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
    })
    return page
}

export const children = gs.arrays(gs.record({
    tag: gs.sampledFrom(['span', 'p', 'em', 'div', 'li']),
    text: gs.text({ maxSize: 6 })
}), { maxSize: 3 })

/**
 * Supported content: text or a fallback textarea. Empty text is an
 * empty host. Text of only whitespace is left out, because a host
 * drops it where a bare editor keeps it.
 */
export const content:gs.PrintableGenerator<Content> = gs.record({
    kind: gs.sampledFrom(['text', 'textarea'] as Content['kind'][]),
    text: gs.oneOf(
        gs.text({ maxSize: 12 }).map(text => text.trim()),
        gs.sampledFrom([
            '', '# one\n\n- two', '**x**', '<b>x</b>', '&amp;', '$&'
        ])
    )
})

export const exampleValue = gs.oneOf(
    gs.none(),
    gs.text({ maxSize: 12 }),
    gs.sampledFrom(['', '<b>x</b>', '&amp;', '%s %O %c', '$&'])
)

/** Characters that mean something in a regular expression. */
const metaWord = gs.arrays(
    gs.sampledFrom([...'([{)]}\\+?*|^$.,: -a']),
    { minSize: 1, maxSize: 8 }
).map(parts => parts.join(''))

/**
 * Any short `DEBUG` string, weighted towards pattern syntax. The
 * strings are short on purpose: a long run of `*` can stall a logger
 * that compiles it, which would hang the page the cases share. That
 * has a property of its own in host-env-slow-debug.test.ts.
 */
export const debugValue = gs.oneOf(
    metaWord,
    gs.text({ maxSize: 12 }),
    gs.sampledFrom([
        '', '*', 'md-input', 'md-*', 'other:*', '-md-input',
        'app:[', 'md-input,(', '\\', '(?<', '*foo+*'
    ])
)

/** A `DEBUG` string that is a list of plain names and wildcards. */
export const wildcardList = gs.arrays(
    gs.arrays(
        gs.sampledFrom([...'mdinput-:/_a0', '*', 'md-input']),
        { minSize: 1, maxSize: 6 }
    ).map(parts => parts.join('')),
    { maxSize: 4 }
).map(words => words.join(','))

/** Escape text for use as HTML content or an attribute value. */
export function escapeHtml (text:string):string {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('"', '&quot;')
}

export function markup (kids:Child[], example:string|null):string {
    const attr = example === null ?
        '' :
        ` example="${escapeHtml(example)}"`
    const inner = kids
        .map(k => `<${k.tag}>${escapeHtml(k.text)}</${k.tag}>`)
        .join('')
    return `<md-input${attr}>${inner}</md-input>`
}

/** The same content as an author writes it between the tags. */
export function contentHtml (inside:Content):string {
    const text = escapeHtml(inside.text)
    return inside.kind === 'textarea' ?
        `<textarea>${text}</textarea>` :
        text
}
