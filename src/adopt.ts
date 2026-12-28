import type { Context } from './element.js'

/**
 * Hosts that were torn down while the parser could still add to them.
 */
const unfinished = new WeakSet<Element>()

type Parts = Context['refs']

/**
 * Move what the parser adds beside the editor into it.
 *
 * A host that is defined before its content is parsed is rendered while
 * it is empty. The parser goes on adding the authored nodes to the host,
 * so until the document has loaded they are moved as they arrive. That
 * gives the editor what a bare `<markdown-area>` gets from the parser.
 * Later nodes are the page's own, and stay where the page puts them.
 *
 * Server markup brings its own toolbar and editor. The editor takes the
 * place of the rendered one, and `onServed` gets it to set it up. The
 * toolbar is dropped: it was empty when its tag was parsed, so it
 * rendered its buttons, and the parser then added the served ones.
 */
export function adoptParsedNodes (
    { host, onCleanup, refs }:Context,
    onServed:(editor:Parts['editor']) => void
):void {
    const { toolbar } = refs
    let { editor } = refs
    const doc = host.ownerDocument
    let isLoading = doc.readyState === 'loading'

    // A host that was out of the document missed what the parser added
    // in that time, so it catches up once, even after loading.
    const isBehind = unfinished.delete(host)
    if (isLoading || isBehind) adopt()
    if (!isLoading) return

    const observer = new MutationObserver(adopt)
    observer.observe(host, { childList: true })
    doc.addEventListener('DOMContentLoaded', finish)
    onCleanup(() => {
        if (doc.readyState === 'loading') unfinished.add(host)
        stop()
    })

    function adopt () {
        let servedToolbar:Parts['toolbar']|null = null

        for (const node of Array.from(host.childNodes)) {
            if (node === toolbar || node === editor) continue

            if (isToolbar(node) && !servedToolbar) {
                servedToolbar = node
            } else if (isEditor(node) && !editor.textContent) {
                servedToolbar?.remove()
                replaceEditor(node)
                servedToolbar = null
            } else {
                if (servedToolbar) editor.append(servedToolbar)
                servedToolbar = null
                // The parser goes on filling a node wherever it is.
                editor.append(node)
            }
        }

        // While loading, a toolbar at the end waits for its editor.
        if (servedToolbar && !isLoading) editor.append(servedToolbar)
    }

    function replaceEditor (served:Parts['editor']) {
        editor.remove()
        editor = served
        onServed(served)
    }

    function finish () {
        isLoading = false
        adopt()
        stop()
    }

    function stop () {
        observer.disconnect()
        doc.removeEventListener('DOMContentLoaded', finish)
    }
}

function isToolbar (node:Node):node is Parts['toolbar'] {
    return (node as Element).localName === 'md-toolbar'
}

function isEditor (node:Node):node is Parts['editor'] {
    return (node as Element).localName === 'markdown-area'
}
