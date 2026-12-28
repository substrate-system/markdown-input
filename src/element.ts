/**
 * The element without its render function: the builder and `setup`.
 * `define-full.ts` finishes the class.
 */
import { define } from 'microtags/generic'
import type { MicrotagElementClass, RenderProps } from 'microtags/generic'
import type {
    FormatCommand,
    MarkdownAreaElement
} from '@substrate-system/markdown-area/generic'
// defines the editor, and registers no signal engine
import '@substrate-system/markdown-area/generic'
import { adoptParsedNodes } from './adopt.js'
import {
    forwardAttributes,
    reflectProps,
    syncToolbar,
    type Props
} from './forward.js'
import type {
    MdToolbarElement,
    MdToolbarFormatEvent
} from './toolbar-element.js'

/**
 * What `r.one()` returns. microtags does not export its own type for
 * this or for the builder, and the declarations have to name both.
 */
interface OneRef<T extends HTMLElement> {
    readonly _microtag:'ref:one';
    readonly selector?:string;
    readonly _type?:T;
}

export type Refs = {
    toolbar:OneRef<MdToolbarElement>;
    editor:OneRef<MarkdownAreaElement>;
}

// Match children of the host only, so that content inside the editor is
// never taken for a part.
const TOOLBAR = ':scope > md-toolbar'
const EDITOR = ':scope > markdown-area'

const asWritten = (raw:string|null) => raw

const tag:ReturnType<typeof define> = define('md-input')
const base:ReturnType<typeof tag.withProps<Props>> = tag
    .withProps(p => ({
        name: asWritten,
        required: p.boolean(),
        minlength: asWritten,
        maxlength: asWritten,
        disabled: p.boolean(),
        readonly: p.boolean(),
        placeholder: asWritten,
        'aria-label': asWritten,
        'aria-labelledby': asWritten,
        'aria-describedby': asWritten,
        spellcheck: asWritten,
        autofocus: p.boolean(),
        'input-id': asWritten
    }))

export const builder:ReturnType<typeof base.withRefs<Refs>> = base
    .withRefs(r => ({
        toolbar: r.one<MdToolbarElement>(TOOLBAR),
        editor: r.one<MarkdownAreaElement>(EDITOR)
    }))

/**
 * The host, with a property for each forwarded attribute. `spellcheck`
 * keeps the DOM's boolean type, since no property fits both that and
 * the prop's `string|null`. Assigning either works.
 */
export type MdInputElement =
    HTMLElement & Omit<RenderProps<Props>, 'spellcheck'>

type BuilderContext = Parameters<Parameters<typeof builder.setup>[0]>[0]

/**
 * The setup context. microtags types `host` with a property for every
 * prop, and `spellcheck` does not fit the DOM's, which leaves `never`.
 */
export type Context = Omit<BuilderContext, 'host'> & {
    host:MdInputElement;
}

export function setup (ctx:Context):void {
    reflectProps(ctx)
    formatOnEvent(ctx)
    syncToolbar(ctx, ctx.refs.toolbar)
    forwardAttributes(ctx, ctx.refs.editor)
    adoptParsedNodes(ctx, editor => forwardAttributes(ctx, editor))
}

/**
 * Format the editor when the host's own toolbar asks for it. The host
 * listens on itself, so that a page's listener on the toolbar runs first
 * and can cancel. The parts are looked up for each event, because the
 * refs can go stale while the document loads.
 */
function formatOnEvent ({ host, on }:Context):void {
    on(host, 'md-toolbar:format', ev => {
        if (ev.defaultPrevented) return
        if (ev.target !== host.querySelector(TOOLBAR)) return

        // The host formats, so the toolbar must not. This comes first,
        // because `format()` throws on a command that it does not know.
        ev.preventDefault()
        const { command } = (ev as MdToolbarFormatEvent).detail
        host.querySelector<MarkdownAreaElement>(EDITOR)
            ?.format(command as FormatCommand)
    })
}

/**
 * The element class without its render statics. That is all the hydrate
 * build has, and the other builds add their own statics to it.
 */
export type MdInputBaseClass = Omit<
    MicrotagElementClass<Props, Refs>,
    'prototype'|'render'|'renderParts'
> & {
    new ():MdInputElement;
    readonly prototype:MdInputElement;
}

// for `document.querySelector`
declare global {
    interface HTMLElementTagNameMap {
        'md-input':MdInputElement
    }
}
