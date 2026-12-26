import type {
    FormatCommand,
    MarkdownAreaElement
} from '@substrate-system/markdown-area'
import type { MdInputElement } from '../../src/index.js'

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
        toolbar: toolbar as HTMLElement,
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

function attrString (attrs:Record<string, string>):string {
    return Object.entries(attrs).map(([name, value]) => {
        const escaped = value
            .replaceAll('&', '&amp;')
            .replaceAll('"', '&quot;')
        return ` ${name}="${escaped}"`
    }).join('')
}
