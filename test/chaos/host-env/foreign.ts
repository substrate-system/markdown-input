/**
 * Classic scripts that take the name `md-input` before the component
 * loads. Each sets `window.__taken` when its definition succeeded.
 *
 * - `es5-class`: a constructor function whose prototype was replaced,
 *   so instances inherit `constructor` from `HTMLElement`. This is
 *   what hand written or transpiled ES5 components look like.
 * - `customized-builtin`: `md-input` as the name of a customized
 *   built-in element, used as `<input is="md-input">`. WebKit does not
 *   implement these, and there the name stays free.
 */
const wrap = (body:string) => `(() => {
    try {
        ${body}
        window.__taken = true
    } catch {}
})()`

export const FOREIGN = {
    none: '',
    benign: wrap(`customElements.define('md-input',
        class Foreign extends HTMLElement {
            connectedCallback () { this.dataset.foreign = 'yes' }
        })`),
    'constructor-throws': wrap(`customElements.define('md-input',
        class Foreign extends HTMLElement {
            constructor () { super(); throw new Error('foreign') }
        })`),
    'connected-throws': wrap(`customElements.define('md-input',
        class Foreign extends HTMLElement {
            connectedCallback () { throw new Error('foreign') }
        })`),
    'es5-class': wrap(`function Foreign () {
            return Reflect.construct(HTMLElement, [], Foreign)
        }
        Foreign.prototype = Object.create(HTMLElement.prototype)
        customElements.define('md-input', Foreign)`),
    'customized-builtin': wrap(`customElements.define('md-input',
        class Foreign extends HTMLInputElement {},
        { extends: 'input' })
        if (!customElements.get('md-input')) throw new Error('ignored')`)
}

export type Foreign = keyof typeof FOREIGN
