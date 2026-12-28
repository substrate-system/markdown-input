/**
 * A page from the server. Import this before the package, so that its
 * markup is parsed before the element is defined, as on a real page.
 * `test/build-hydrate.mjs` fills in the constants.
 */
declare const SERVER_HTML:string
declare const SERVER_VALUE:string
declare const SERVER_TOOLBAR_HTML:string

if (customElements.get('md-input') || customElements.get('md-toolbar')) {
    throw new Error('Import the server page before the package')
}

export const serverValue = SERVER_VALUE

const container = document.createElement('div')
document.body.append(container)
container.insertAdjacentHTML(
    'beforeend',
    SERVER_HTML + '<md-input></md-input>'
)

export const [host, emptyHost] = container.querySelectorAll('md-input')

// A toolbar that stands alone, the bare editor that its `for` names, and
// a toolbar without buttons.
const standalone = document.createElement('div')
document.body.append(standalone)
standalone.insertAdjacentHTML(
    'beforeend',
    SERVER_TOOLBAR_HTML + '<md-toolbar></md-toolbar>'
)

export const [
    standaloneToolbar,
    emptyToolbar
] = standalone.querySelectorAll('md-toolbar')
export const bareEditor = standalone.querySelector('markdown-area')!

/** The page's uncaught errors, which `test/hydrate.html` collects. */
export const { pageErrors } = window as unknown as {
    pageErrors:string[]
}

/** The nodes that the parser made, before the hosts upgrade. */
export const parsedChildren = Array.from(host.childNodes)
export const parsedNodes = descendants(host)
export const parsedToolbarNodes = descendants(standaloneToolbar)

export function descendants (root:Node):Node[] {
    return Array.from(root.childNodes).flatMap(node => {
        return [node, ...descendants(node)]
    })
}
