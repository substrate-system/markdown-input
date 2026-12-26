import type { MarkdownAreaElement } from '@substrate-system/markdown-area'

/**
 * In-page half of the re-render properties. `installLab` is handed to
 * `context.addInitScript`, so it must be self-contained: it can use
 * nothing from this module's scope except types.
 *
 * The oracle is the bare twin: a `<markdown-area>` with the same
 * content and forwarded attributes, put through the same steps in a
 * lane of its own.
 */

/** A plain JSON description of one authored node. */
export type Spec =
    { kind:'text', text:string } |
    { kind:'comment', text:string } |
    {
        kind:'element',
        tag:string,
        note:string|null,
        kids:Spec[]
    }

/** Attributes by their name on `<md-input>`. */
export type Attrs = Record<string, string>

/** How an instance comes to exist with its authored children. */
export type Route = 'detached'|'html'|'upgrade'|'template'

/** What an element is made of. */
export interface Authored {
    children:Spec[];
    attrs?:Attrs;
    route:Route;
}

/** A host operation that connects an instance again. */
export type Move =
    'reappend'|
    'remove-append'|
    'other-parent'|
    'insert-before'|
    'replace-with'|
    'fragment'|
    'ancestor-move'|
    'move-before'|
    'created-document'|
    'parsed-document'|
    'iframe-document'|
    'adopt-only'|
    'shadow-root'|
    'inert-template'

export type Tag = 'md-input'|'markdown-area'|'x-control'

/** Two parents that one element moves between. */
export interface Lane {
    a:HTMLElement;
    b:HTMLElement;
}

/** What a page can read from an editor. */
export interface Reading {
    value:string;
    defaultValue:string;
    attrs:Record<string, string|null>;
}

export interface Lab {
    reset ():void;
    lane ():Lane;
    build (specs:Spec[], parent:Node):void;
    connect (lane:Lane, tag:Tag, authored:Authored):HTMLElement;
    blank (authored:Authored):boolean;
    move (lane:Lane, el:Element, how:Move, wait?:boolean):Promise<void>;
    editor (el:Element):MarkdownAreaElement;
    read (el:Element):Reading;
    type (el:Element, text:string):void;
    settle ():Promise<void>;
    rendered (el:Element):boolean;
    errors ():string[];
}

declare global {
    interface Window { __lab:Lab }
}

export function installLab () {
    // By their name on the editor.
    const FORWARDED = [
        'name', 'required', 'minlength', 'maxlength', 'disabled',
        'readonly', 'placeholder', 'aria-label', 'aria-labelledby',
        'aria-describedby', 'spellcheck', 'autofocus', 'id'
    ]
    let frame:HTMLIFrameElement|null = null

    const lab:Lab = {
        /** An empty body, and no recorded errors. */
        reset () {
            document.body.replaceChildren()
            lab.errors()
        },

        lane () {
            const a = document.createElement('div')
            const b = document.createElement('div')
            document.body.append(a, b)
            return { a, b }
        },

        /** Append authored nodes. */
        build (specs, parent) {
            for (const spec of specs) {
                if (spec.kind === 'text') {
                    parent.appendChild(document.createTextNode(spec.text))
                } else if (spec.kind === 'comment') {
                    parent.appendChild(document.createComment(spec.text))
                } else {
                    const el = document.createElement(spec.tag)
                    if (spec.note !== null) {
                        el.setAttribute('data-note', spec.note)
                    }
                    lab.build(spec.kids, el)
                    parent.appendChild(el)
                }
            }
        },

        /**
         * Make an element with authored children, by a route on
         * which all of them exist before the first connect.
         *
         * - `detached`: built with DOM calls, then appended.
         * - `html`: parsed by `innerHTML` in the live document.
         * - `upgrade`: parsed in a document without the definition,
         *   then inserted here, which upgrades it.
         * - `template`: cloned out of a `<template>`.
         */
        connect (lane, tag, { children, attrs = {}, route }) {
            const inert = document.implementation.createHTMLDocument('')
            const from = route === 'detached' ? document : inert
            const el = from.createElement(tag) as HTMLElement
            lab.build(children, el)
            for (const [name, value] of Object.entries(attrs)) {
                const isId = name === 'input-id' && tag === 'markdown-area'
                el.setAttribute(isId ? 'id' : name, value)
            }

            if (route === 'detached' || route === 'upgrade') {
                lane.a.append(el)
                return el
            }
            if (route === 'html') {
                lane.a.innerHTML = el.outerHTML
            } else {
                const template = document.createElement('template')
                template.innerHTML = el.outerHTML
                lane.a.append(document.importNode(template.content, true))
            }
            return lane.a.firstElementChild as HTMLElement
        },

        /**
         * Whether a host with this content holds only whitespace. Such
         * a host counts as empty, which is the one accepted difference
         * from the bare twin. A no-break space is content.
         */
        blank (authored) {
            const lane = lab.lane()
            const el = lab.connect(lane, 'x-control', authored)
            const texts = Array.from(el.childNodes)
                .every(node => node.nodeType === 3)
            const text = el.textContent!.replaceAll('\u00a0', 'x')
            lane.a.remove()
            lane.b.remove()
            return texts && text.trim() === ''
        },

        /**
         * Every move ends with `el` connected in this document. With
         * `wait`, a move that goes elsewhere first stays there until a
         * disconnected element is torn down.
         */
        async move ({ a, b }, el, how, wait = false) {
            const away = async (target:Node) => {
                target.appendChild(el)
                if (wait) await lab.settle()
                a.append(el)
            }
            switch (how) {
                case 'reappend':
                    el.parentNode!.appendChild(el)
                    break
                case 'remove-append':
                    el.remove()
                    if (wait) await lab.settle()
                    a.append(el)
                    break
                case 'other-parent':
                    (el.parentNode === a ? b : a).append(el)
                    break
                case 'insert-before':
                    a.insertBefore(el, a.firstChild)
                    break
                case 'replace-with': {
                    const placeholder = document.createElement('i')
                    b.append(placeholder)
                    placeholder.replaceWith(el)
                    break
                }
                case 'fragment':
                    await away(document.createDocumentFragment())
                    break
                case 'ancestor-move':
                    document.body.append(el.parentNode!)
                    break
                case 'move-before': {
                    const to = (el.parentNode === a ? b : a) as any
                    // Not in every engine.
                    if (to.moveBefore) to.moveBefore(el, null)
                    else to.append(el)
                    break
                }
                case 'created-document':
                    await away(document.implementation
                        .createHTMLDocument('').body)
                    break
                case 'parsed-document':
                    await away(new DOMParser()
                        .parseFromString('<p></p>', 'text/html').body)
                    break
                case 'iframe-document':
                    if (!frame) {
                        frame = document.createElement('iframe')
                        document.documentElement.append(frame)
                    }
                    await away(frame.contentDocument!.body)
                    break
                case 'adopt-only':
                    document.implementation
                        .createHTMLDocument('').adoptNode(el)
                    if (wait) await lab.settle()
                    a.append(el)
                    break
                case 'shadow-root': {
                    const host = document.createElement('div')
                    b.append(host)
                    await away(host.attachShadow({ mode: 'open' }))
                    break
                }
                case 'inert-template':
                    await away(document.createElement('template').content)
                    break
            }
        },

        /** A host's editor, or the bare twin itself. */
        editor (el) {
            return (el.localName === 'markdown-area' ?
                el :
                el.querySelector(':scope > markdown-area')
            ) as MarkdownAreaElement
        },

        read (el) {
            const editor = lab.editor(el)
            return {
                value: editor.value,
                defaultValue: editor.defaultValue,
                attrs: Object.fromEntries(FORWARDED.map(name => {
                    return [name, editor.getAttribute(name)]
                }))
            }
        },

        /** Type at the end, as a user edit. */
        type (el, text) {
            const editor = lab.editor(el)
            const end = editor.value.length
            editor.focus()
            editor.setSelectionRange(end, end)
            document.execCommand('insertText', false, text)
        },

        /** Resolves after microtags tore down what is disconnected. */
        settle () {
            return new Promise(resolve => { setTimeout(resolve, 0) })
        },

        /** One toolbar, one editor, and nothing else. */
        rendered (el) {
            return el.childNodes.length === 2 &&
                (window as any).__chaos.rendered(el)
        },

        /** Uncaught errors since the last call. */
        errors () {
            const chaos = (window as any).__chaos
            return chaos.errors.splice(0)
                .map((err:{ message:string }) => err.message)
        }
    }

    window.__lab = lab
}
