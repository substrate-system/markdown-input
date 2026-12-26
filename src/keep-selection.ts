/**
 * A boundary of the reader's selection.
 */
interface Boundary {
    node:Node;
    offset:number;
    /** The host whose content it is in, when that is to be moved. */
    host:Element|null;
    /**
     * How much of the host's text comes after it. Beside a fallback
     * textarea that is all of the text, `Infinity`, or none.
     */
    after:number;
}

/**
 * Remember what the reader has selected, and return a function that
 * selects it again.
 *
 * A script that arrives late upgrades hosts whose text the reader may
 * be using. Rendering moves that text into the editor, and the browser
 * drops a selection from a node that is moved. A bare `<markdown-area>`
 * keeps its text in place, and the selection with it.
 *
 * It calls nothing on `document`, because an element's `name` on the
 * page can hide any member of it.
 */
export function keepSelection ():() => void {
    // the server has no selection
    const selection = globalThis.getSelection?.()
    if (!selection?.rangeCount || selection.isCollapsed) return () => {}

    const { startContainer, startOffset, endContainer, endOffset } =
        selection.getRangeAt(0)
    const start = boundary(startContainer, startOffset)
    const end = boundary(endContainer, endOffset)
    if (!start.host && !end.host) return () => {}

    return () => {
        const from = position(start)
        const to = position(end)
        // The page's selection is gone, or an end of it is.
        if (!selection.rangeCount) return
        if (!from[0].isConnected || !to[0].isConnected) return

        // Moving a boundary of the range moves the selection. It does
        // not focus the editor, as setting a new selection does, except
        // in WebKit. The end goes first, because an editor that gets
        // focus with nothing selected puts its own caret back.
        const range = selection.getRangeAt(0)
        acrossEditors(from[0], to[0], () => {
            range.setEnd(...to)
            range.setStart(...from)
        })
    }
}

/**
 * Call `select` for a selection between two nodes. WebKit cuts off a new
 * selection where an editable element ends, but it keeps one that was
 * there before the element became editable, as on a page of bare
 * editors. So the editors are not editable during the call.
 */
function acrossEditors (from:Node, to:Node, select:() => void) {
    const first = editorOf(from)
    const last = editorOf(to)
    const editors = first === last ? [] : [first, last]
    const states = editors.map(el => el?.getAttribute('contenteditable'))
    editors.forEach(el => el?.removeAttribute('contenteditable'))
    select()
    editors.forEach((el, i) => {
        const state = states[i]
        if (typeof state === 'string') {
            el?.setAttribute('contenteditable', state)
        }
    })
}

function elementOf (node:Node):Element|null {
    return node instanceof Element ? node : node.parentElement
}

function editorOf (node:Node):Element|null {
    return elementOf(node)?.closest('markdown-area') ?? null
}

function boundary (node:Node, offset:number):Boundary {
    const host = elementOf(node)?.closest('md-input') ?? null
    // Server markup is not moved.
    if (!host || host.querySelector('markdown-area')) {
        return { node, offset, host: null, after: 0 }
    }

    const rest = new Range()
    // The editor's text is that of a fallback textarea alone.
    const textarea = host.querySelector('textarea')
    if (textarea) {
        rest.selectNodeContents(textarea)
        const isAfter = rest.comparePoint(node, offset) > 0
        return { node, offset, host, after: isAfter ? 0 : Infinity }
    }
    rest.selectNodeContents(host)
    rest.setStart(node, offset)
    return { node, offset, host, after: rest.toString().length }
}

/**
 * Where a boundary is now. Text is counted from the end, because the
 * editor leaves out a line break at the start.
 */
function position ({ node, offset, host, after }:Boundary):[Node, number] {
    const editor = host?.querySelector(':scope > markdown-area')
    if (!editor) return [node, Math.min(offset, lengthOf(node))]

    let left = after
    for (const text of textNodes(editor).reverse()) {
        if (left <= text.length) return [text, text.length - left]
        left -= text.length
    }
    return [editor, 0]
}

function lengthOf (node:Node):number {
    return node instanceof CharacterData ?
        node.length :
        node.childNodes.length
}

function textNodes (node:Node):Text[] {
    if (node instanceof Text) return [node]
    return Array.from(node.childNodes).flatMap(textNodes)
}
