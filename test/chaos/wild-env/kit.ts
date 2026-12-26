import type { Page } from 'playwright'
import type { MarkdownAreaElement } from '@substrate-system/markdown-area'
import * as gs from '@hegeldev/hegel/generators'
import { buildSut, doc } from '../harness/index.ts'
import type { Reply, Scope } from '../harness/index.ts'

/**
 * Shared pieces of the `wild-env` files: generators for plain authored
 * content, a use of the editor, and a page whose component script
 * waits at a gate.
 */

export const JS = 'text/javascript; charset=utf-8'

export type Tag = 'markdown-area'|'md-input'

/** What an author may write between the tags. */
export interface Content {
    kind:'text'|'textarea';
    /** Empty text is an empty host, or an empty fallback. */
    text:string;
}

export interface Write {
    name:string;
    /** Null removes the attribute. */
    value:string|null;
}

export function esc (text:string):string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/"/g, '&quot;')
}

/**
 * Letters and digits only. Entities, NUL and other hostile text are
 * covered by the serialization and wild-dom files, and would only add
 * their faults to these.
 */
export const word = gs.text({
    alphabet: 'abcxyz019',
    minSize: 1,
    maxSize: 8
})

/** Words on one or more lines. */
export const words = gs.arrays(word, { maxSize: 3 })
    .map(all => all.join('\n'))

export const content:gs.PrintableGenerator<Content> = gs.record({
    kind: gs.sampledFrom(['text', 'textarea'] as Content['kind'][]),
    text: words
})

export function html ({ kind, text }:Content):string {
    return kind === 'text' ?
        esc(text) :
        `<textarea>${esc(text)}</textarea>`
}

/** A write to a forwarded attribute that leaves the editor in use. */
export const write:gs.PrintableGenerator<Write> = gs.record({
    name: gs.sampledFrom([
        'placeholder', 'name', 'required', 'aria-label', 'maxlength'
    ]),
    value: gs.oneOf(gs.none(), word)
})

/** What a page can observe of an editor in one use of it. */
export interface Use {
    value:string;
    defaultValue:string;
    /** `input` events from making the text bold, and the value then. */
    inputs:number;
    bold:string;
}

/**
 * In the page: use an `<md-input>` by its Bold button, or a bare editor
 * by `format()`.
 */
export function useEditor (id:string):Use {
    const el = document.getElementById(id)!
    const isBare = el.localName === 'markdown-area'
    const editor = (isBare ?
        el :
        el.querySelector(':scope > markdown-area')
    ) as MarkdownAreaElement
    const { value, defaultValue } = editor
    let inputs = 0
    const count = () => { inputs++ }
    el.addEventListener('input', count)
    editor.setSelectionRange(0, value.length)
    if (isBare) editor.format('bold')
    else el.querySelector<HTMLElement>('[data-command="bold"]')!.click()
    el.removeEventListener('input', count)
    return { value, defaultValue, inputs, bold: editor.value }
}

/**
 * Whether the browser takes on the state under test before or after
 * the component script arrives.
 */
export const order = gs.sampledFrom([
    'define-first',
    'state-first'
] as const)

export type Order = 'define-first'|'state-first'

export interface LateCase<T> {
    scope:Scope;
    page:Page;
    tag:Tag;
    order:Order;
    /** Markup authored inside the element. */
    inner:string;
    /** Markup before the element. */
    lead?:string;
    /** Markup after the element. */
    tail?:string;
    head?:string;
    hash?:string;
    /** Forwarded attributes, set in turn once all else is done. */
    writes?:Write[];
    /** Put the page in the state under test. */
    enter:(page:Page)=>Promise<void>;
    /** Runs right before the last look, for example a mouse release. */
    leave?:(page:Page)=>Promise<void>;
    look:(page:Page)=>Promise<T>;
}

/**
 * Load a page holding one `tag` element, with the component script
 * parked at a gate, and enter a state before or after the gate opens.
 * The script is `async`, so a parked script does not hold up parsing,
 * painting or input. It does hold up the `load` event, and so do
 * resources that the first render inserts, which makes `load` the
 * condition for "everything has settled".
 */
export async function runLate<T> (c:LateCase<T>):Promise<T> {
    const { scope, page } = c
    // One route per run, so a second run gets a gate of its own.
    const name = `${c.tag}-${c.order}`
    scope.route(`/${name}.js`, {
        type: JS,
        body: await buildSut(),
        before: name
    })
    const url = scope.route(`/${name}.html`, {
        body: doc({
            head: c.head,
            body: (c.lead ?? '') +
                `<${c.tag} id="host">${c.inner}</${c.tag}>` +
                (c.tail ?? '') +
                '<i id="end"></i>' +
                `<script type="module" async src="./${name}.js"></script>`
        })
    })
    const define = async () => {
        scope.gate(name).open()
        await page.waitForLoadState('load')
        await page.evaluate(() => customElements.whenDefined('md-input'))
    }

    await page.goto(url + (c.hash ?? ''), { waitUntil: 'commit' })
    await page.waitForSelector('#end', { state: 'attached' })
    await scope.gate(name).arrived
    if (c.order === 'define-first') await define()
    await c.enter(page)
    if (c.order === 'state-first') await define()
    await page.evaluate(async writes => {
        const host = document.getElementById('host')!
        for (const { name, value } of writes) {
            if (value === null) host.removeAttribute(name)
            else host.setAttribute(name, value)
        }
        // The editor styles its text in a frame.
        await new Promise(resolve => requestAnimationFrame(resolve))
        await new Promise(resolve => setTimeout(resolve, 0))
    }, c.writes ?? [])
    await c.leave?.(page)
    return c.look(page)
}

export function reply (body:string, more:Reply = {}):Reply {
    return { type: JS, body, ...more }
}
