/**
 * The element without its render function: the builder and `setup`.
 * `define-full.ts` finishes the class.
 */
import { define } from 'microtags/generic'
import type { MicrotagElementClass, RenderProps } from 'microtags/generic'
import type {
    MarkdownAreaElement
} from '@substrate-system/markdown-area/generic'
// defines the editor, and registers no signal engine
import '@substrate-system/markdown-area/generic'
import { adoptParsedNodes } from './adopt.js'
import { forwardAttributes, reflectProps, type Props } from './forward.js'
import { syncToolbar, wireToolbar } from './toolbar.js'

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
    toolbar:OneRef<HTMLElement>;
    editor:OneRef<MarkdownAreaElement>;
}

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
    // Match children of the host only, so that content inside the
    // editor is never taken for a ref.
    .withRefs(r => ({
        toolbar: r.one(':scope > [role="toolbar"]'),
        editor: r.one<MarkdownAreaElement>(':scope > markdown-area')
    }))

export type Context = Parameters<Parameters<typeof builder.setup>[0]>[0]

export function setup (ctx:Context):void {
    reflectProps(ctx)
    setupParts(ctx)
    adoptParsedNodes(ctx, ctx.refs, refs => setupParts({ ...ctx, refs }))
}

function setupParts (ctx:Context):void {
    forwardAttributes(ctx, ctx.refs.editor)
    syncToolbar(ctx)
    wireToolbar(ctx)
}

/**
 * The host, with a property for each forwarded attribute. `spellcheck`
 * keeps the DOM's boolean type, since no property fits both that and
 * the prop's `string|null`. Assigning either works.
 */
export type MdInputElement =
    HTMLElement & Omit<RenderProps<Props>, 'spellcheck'>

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
