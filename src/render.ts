import { MarkdownArea } from '@substrate-system/markdown-area/generic'
import {
    editorAttrs,
    toolbarAttrs,
    type PropValues,
    type ToolbarAttrs
} from './forward.js'
import { MdToolbar } from './toolbar-define-full.js'

/**
 * What microtags passes as `children` when a host connects with content.
 * It then puts the page's own nodes where this is in the output.
 */
const PLACEHOLDER = '<template data-mt-children></template>'

const EDITOR_END = '</markdown-area>'

interface RenderInput {
    props:PropValues;
    children?:string;
}

/**
 * Render the host's inner HTML: the toolbar, then the editor with the
 * forwarded attributes and the content.
 */
export function renderMdInput ({ props, children }:RenderInput):string {
    const toolbar = toolbarHtml(toolbarAttrs(props))

    return toolbar + editorHtml(editorAttrs(props), children)
}

/**
 * The toolbar's markup, with everything that its setup would add, so
 * that setup has nothing to write. As in `editorHtml()`, the props
 * inherit nothing and `children` is written out.
 */
function toolbarHtml (state:ToolbarAttrs):string {
    const props = Object.assign(Object.create(null), state)
    const attrs = Object.assign(Object.create(null), {
        role: 'toolbar',
        'aria-label': 'Formatting'
    })
    if (state.for) attrs['aria-controls'] = state.for

    return MdToolbar.render(props, { attrs, children: '' })
}

/**
 * The editor's markup. `children` is its default value as text, which
 * the editor's own render escapes. Only the placeholder is markup.
 */
function editorHtml (
    attrs:Record<string, string>,
    children?:string
):string {
    // A page can add to `Object.prototype`. The editor's props inherit
    // nothing, and `children` is always written out, so that what the
    // page added is never taken for either.
    const props = Object.create(null)
    if (children !== PLACEHOLDER) {
        return MarkdownArea.render(props, {
            attrs,
            children: children ?? ''
        })
    }

    const empty = MarkdownArea.render(props, { attrs, children: '' })
    return empty.slice(0, -EDITOR_END.length) + PLACEHOLDER + EDITOR_END
}
