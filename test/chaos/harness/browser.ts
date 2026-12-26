import { chromium, firefox, webkit } from 'playwright'
import type { Browser, BrowserContext, LaunchOptions } from 'playwright'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

/**
 * Which engine the suite drives. Chromium unless `CHAOS_BROWSER` says
 * `firefox` or `webkit`.
 */
export const BROWSER_NAME = process.env.CHAOS_BROWSER ?? 'chromium'

/**
 * Find a browser binary without downloading one.
 *
 * `CHAOS_BROWSER_PATH` wins. Otherwise the build this Playwright
 * version expects is used when it is installed, and when it is not,
 * the newest build of the same engine already in the Playwright cache
 * stands in for it.
 */
function executablePath (expected:string):string|undefined {
    if (process.env.CHAOS_BROWSER_PATH) return process.env.CHAOS_BROWSER_PATH
    if (existsSync(expected)) return undefined

    const parts = expected.split(path.sep)
    const at = parts.findIndex(part => /-\d+$/.test(part))
    if (at < 0) return undefined
    const cache = parts.slice(0, at).join(path.sep)
    const stem = parts[at].replace(/\d+$/, '')
    const rest = parts.slice(at + 1)

    const builds = readdirSync(cache)
        .filter(name => name.startsWith(stem) &&
            /^\d+$/.test(name.slice(stem.length)))
        .sort((a, b) => {
            return Number(b.slice(stem.length)) - Number(a.slice(stem.length))
        })
    for (const build of builds) {
        const candidate = path.join(cache, build, ...rest)
        if (existsSync(candidate)) return candidate
    }
    return undefined
}

export function launch (options:LaunchOptions = {}):Promise<Browser> {
    const types = { chromium, firefox, webkit }
    const type = types[BROWSER_NAME as keyof typeof types]
    if (!type) {
        throw new Error(`unknown CHAOS_BROWSER: ${BROWSER_NAME}`)
    }
    return type.launch({
        headless: true,
        executablePath: executablePath(type.executablePath()),
        ...options
    })
}

/**
 * Script installed in every page of a context before any other script
 * runs. It gives tests a few oracles that do not depend on the
 * component:
 *
 * - `__chaos.fired`: ids pushed by `__chaos.fire(id)`. Put a call to
 *   `__chaos.fire` in generated markup as a probe, then assert that
 *   the list stays empty.
 * - `__chaos.errors`: uncaught errors, unhandled rejections and CSP
 *   violations seen by the window.
 * - `__chaos.tree(node)`: a structural copy of a subtree (tags,
 *   sorted attributes, text, comments) that can be compared with
 *   `JSON.stringify` and survives the trip back to Node.
 * - `__chaos.rendered(el)`: whether the element holds one toolbar and
 *   one editor. `:defined` is not evidence of rendering.
 */
export const IN_PAGE = `(() => {
    if (window.__chaos) return
    const chaos = { fired: [], errors: [] }
    chaos.fire = id => { chaos.fired.push(String(id)) }
    window.addEventListener('error', ev => {
        chaos.errors.push({
            kind: 'error',
            message: String(ev.message || (ev.error && ev.error.message))
        })
    })
    window.addEventListener('unhandledrejection', ev => {
        chaos.errors.push({
            kind: 'unhandledrejection',
            message: String(ev.reason && ev.reason.message || ev.reason)
        })
    })
    document.addEventListener('securitypolicyviolation', ev => {
        chaos.errors.push({
            kind: 'csp',
            message: ev.violatedDirective + ' ' + ev.blockedURI
        })
    })
    chaos.tree = function tree (node) {
        if (node.nodeType === 3) return { text: node.data }
        if (node.nodeType === 8) return { comment: node.data }
        if (node.nodeType !== 1 && node.nodeType !== 11) {
            return { other: node.nodeType }
        }
        const out = { children: [] }
        if (node.nodeType === 1) {
            out.tag = node.localName
            out.ns = node.namespaceURI
            out.attrs = Array.from(node.attributes)
                .map(attr => [attr.name, attr.value])
                .sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
        }
        const kids = node.localName === 'template' && node.content ?
            node.content.childNodes :
            node.childNodes
        for (const child of kids) out.children.push(tree(child))
        return out
    }
    chaos.rendered = el => {
        const count = selector => el.querySelectorAll(selector).length
        return count(':scope > [role="toolbar"]') === 1 &&
            count(':scope > markdown-area') === 1
    }
    window.__chaos = chaos
})()`

/**
 * A fresh context with the in-page oracles installed.
 */
export async function newContext (browser:Browser):Promise<BrowserContext> {
    const context = await browser.newContext()
    await context.addInitScript(IN_PAGE)
    return context
}
