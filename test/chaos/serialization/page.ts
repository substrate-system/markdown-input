import type { Browser, BrowserContext, Page } from 'playwright'
import { newContext } from '../harness/index.ts'

/**
 * In-page helpers for the serialization properties, installed as
 * `window.__ser` before any page script runs, and the Node side of the
 * bridge that carries a test case into the page.
 */

/** A DOM node described as JSON, built with DOM APIs in the page. */
export type Spec = {
    k:'text';
    text:string;
}|{
    k:'comment';
    text:string;
}|{
    k:'el';
    /** `html`, `svg` or `math`. */
    ns:string;
    tag:string;
    attrs:[string, string][];
    kids:Spec[];
}

export interface SerHelpers {
    /** Build the described node with DOM APIs, never with a parser. */
    build (spec:Spec):Node;
    /** The elements under `root` that can run script. */
    active (root:Node):Element[];
    /**
     * Watch `root` for such elements, also for one that is there only
     * for a moment. `stop` returns how many different ones there were.
     */
    watchActive (root:Node):{ stop ():number };
    /** Resolves once started image loads have reported their events. */
    settle ():Promise<void>;
}

function install () {
    const NS:Record<string, string> = {
        html: 'http://www.w3.org/1999/xhtml',
        svg: 'http://www.w3.org/2000/svg',
        math: 'http://www.w3.org/1998/Math/MathML'
    }

    function build (spec:Spec):Node {
        if (spec.k === 'text') return document.createTextNode(spec.text)
        if (spec.k === 'comment') return document.createComment(spec.text)
        const el = spec.ns === 'html' ?
            document.createElement(spec.tag) :
            document.createElementNS(NS[spec.ns], spec.tag)
        for (const [name, value] of spec.attrs) el.setAttribute(name, value)
        const into = el instanceof HTMLTemplateElement ? el.content : el
        for (const kid of spec.kids) into.appendChild(build(kid))
        return el
    }

    const CAPABLE = 'iframe, object, embed, frame'
    const JS_TYPE = /^(|module|(text|application)\/(java|ecma)script)$/i

    function isActive (el:Element):boolean {
        if (el.localName === 'script') {
            return JS_TYPE.test(el.getAttribute('type') ?? '')
        }
        return el.matches(CAPABLE) || Array.from(el.attributes)
            .some(({ name, value }) => {
                return /^on/i.test(name) || /^\s*javascript:/i.test(value)
            })
    }

    function active (root:Node):Element[] {
        const all = root instanceof Element ? [root] : []
        if (root instanceof Element || root instanceof DocumentFragment) {
            all.push(...root.querySelectorAll('*'))
        }
        return all.filter(isActive)
    }

    function watchActive (root:Node) {
        const seen = new Set<Element>()
        const take = (records:MutationRecord[]) => {
            for (const { addedNodes, removedNodes } of records) {
                for (const node of [...addedNodes, ...removedNodes]) {
                    for (const el of active(node)) seen.add(el)
                }
            }
        }
        const observer = new MutationObserver(take)
        observer.observe(root, { childList: true, subtree: true })
        return {
            stop () {
                take(observer.takeRecords())
                observer.disconnect()
                return seen.size
            }
        }
    }

    let sentinels = 0
    function sentinel ():Promise<void> {
        return new Promise(resolve => {
            const img = new Image()
            const done = () => { setTimeout(resolve, 0) }
            img.onload = done
            img.onerror = done
            img.src = '/settle-' + (sentinels++) + '.png'
        })
    }

    async function settle () {
        for (let round = 0; round < 2; round++) {
            await Promise.all(Array.from(document.images).map(img => {
                if (img.complete || img.loading === 'lazy') return undefined
                return new Promise(resolve => {
                    img.addEventListener('load', resolve)
                    img.addEventListener('error', resolve)
                })
            }))
            await sentinel()
        }
    }

    const helpers:SerHelpers = {
        build,
        active,
        watchActive,
        settle
    }
    ;(window as any).__ser = helpers
}

export async function serContext (browser:Browser):Promise<BrowserContext> {
    const context = await newContext(browser)
    await context.addInitScript(install)
    return context
}

/** JSON in pure ASCII, so that NUL and lone surrogates survive. */
function ascii (value:unknown):string {
    return JSON.stringify(value).replace(/[^\x20-\x7e]/g, c => {
        return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
    })
}

/**
 * Run `fn` in the page. The argument and the result cross as escaped
 * ASCII JSON: the browser protocols do not carry lone surrogates.
 */
export async function run<A, R> (
    page:Page,
    fn:(arg:A)=>R|Promise<R>,
    arg:A
):Promise<R> {
    const out = await page.evaluate(`(async () => {
        const result = await (${fn.toString()})(${ascii(arg)})
        return JSON.stringify(result ?? null)
            .replace(/[^\\x20-\\x7e]/g, c => '\\\\u' +
                c.charCodeAt(0).toString(16).padStart(4, '0'))
    })()`)
    return JSON.parse(out as string) as R
}
