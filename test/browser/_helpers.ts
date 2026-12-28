import type { Test } from '@substrate-system/tapzero'
import type {
    FormatCommand,
    MarkdownAreaElement
} from '@substrate-system/markdown-area'
import type { MdInputElement } from '../../src/index.js'
import type { MdToolbarElement } from '../../src/toolbar-element.js'

/**
 * Put markup into a fresh container with one call, so that content is
 * in place when a host connects. Remove the container when done.
 */
export function mount (html:string):HTMLElement {
    const container = document.createElement('div')
    document.body.append(container)
    container.insertAdjacentHTML('beforeend', html)
    return container
}

/**
 * The two children of a rendered host.
 */
export function parts (host:MdInputElement) {
    const [toolbar, editor] = host.children
    return {
        toolbar: toolbar as MdToolbarElement,
        editor: editor as MarkdownAreaElement
    }
}

export interface TwinOptions {
    /** Forwarded attributes, by their name on `<md-input>`. */
    attrs?:Record<string, string>;
    /** The markup between the tags of both elements. */
    content?:string;
}

/**
 * Mount an `<md-input>` and its bare twin: a `<markdown-area>` with the
 * same forwarded attributes and content. Both are in one container,
 * `host.parentElement`.
 */
export function twin ({ attrs = {}, content = '' }:TwinOptions = {}) {
    const twinAttrs = Object.fromEntries(
        Object.entries(attrs).map(([name, value]) => {
            return [name === 'input-id' ? 'id' : name, value]
        })
    )
    const container = mount(
        `<md-input${attrString(attrs)}>${content}</md-input>` +
        `<markdown-area${attrString(twinAttrs)}>${content}` +
        '</markdown-area>'
    )
    const host = container.querySelector('md-input')!
    const bare = container.lastElementChild as MarkdownAreaElement

    return { host, editor: parts(host).editor, bare }
}

/**
 * Click the toolbar button for a command.
 */
export function press (host:MdInputElement, command:FormatCommand) {
    parts(host).toolbar
        .querySelector<HTMLElement>(`[data-command="${command}"]`)!
        .click()
}

/**
 * Focus an editor and set its selection.
 */
export function select (
    editor:MarkdownAreaElement,
    start:number,
    end:number
) {
    editor.focus()
    editor.setSelectionRange(start, end)
}

/**
 * Type at the end of an editor, as a user edit.
 */
export function typeText (editor:MarkdownAreaElement, text:string) {
    select(editor, editor.value.length, editor.value.length)
    document.execCommand('insertText', false, text)
}

/**
 * Send a key to the focused element. Returns whether it was handled.
 */
export function key (name:string, init:KeyboardEventInit = {}):boolean {
    const ev = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init
    })
    document.activeElement!.dispatchEvent(ev)
    return ev.defaultPrevented
}

/**
 * Check that a button has focus and is the only tab stop.
 */
export function isCurrent (
    t:Test,
    buttons:HTMLButtonElement[],
    index:number
) {
    t.equal(buttons.indexOf(document.activeElement as HTMLButtonElement),
        index, `should focus button ${index}`)
    t.deepEqual(
        buttons.map(el => el.getAttribute('tabindex')),
        buttons.map((_, i) => i === index ? '0' : '-1'),
        `should have button ${index} as the only tab stop`
    )
}

function attrString (attrs:Record<string, string>):string {
    return Object.entries(attrs).map(([name, value]) => {
        const escaped = value
            .replaceAll('&', '&amp;')
            .replaceAll('"', '&quot;')
        return ` ${name}="${escaped}"`
    }).join('')
}
