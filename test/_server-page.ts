/**
 * A page from the server. Import this before the package, so that its
 * markup is parsed before the element is defined, as on a real page.
 * `test/build-hydrate.mjs` fills in the constants.
 */
declare const SERVER_HTML:string
declare const SERVER_VALUE:string

if (customElements.get('md-input')) {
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

/** The page's uncaught errors, which `test/hydrate.html` collects. */
export const { pageErrors } = window as unknown as {
    pageErrors:string[]
}

/** The nodes that the parser made, before the host upgrades. */
export const parsedChildren = Array.from(host.childNodes)
export const parsedNodes = descendants(host)

export function descendants (root:Node):Node[] {
    return Array.from(root.childNodes).flatMap(node => {
        return [node, ...descendants(node)]
    })
}
