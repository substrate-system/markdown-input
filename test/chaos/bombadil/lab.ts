import { extract } from '@antithesishq/bombadil/browser'

/** The facts `ops.html` records. See that file for what they mean. */
interface Lab {
    counts:Record<string, number>;
    drifted:{ operation:string, before:string, now:string }|null;
    template:number;
    current ():Element|null;
    editor (el:Element):HTMLElement & { value:string }|null;
    outside (el:Element):number;
}

const PARTS = 'md-input, markdown-area, [role="toolbar"]'

/**
 * One reading of the fixture page. `null` while the page is loading,
 * so a property never judges a page whose script has not run.
 *
 * Only DOM structure and the editor's value are read, never layout.
 */
export const reading = extract(state => {
    const lab = (state.window as unknown as { __lab?:Lab }).__lab
    const el = lab?.current()
    if (!lab || !el) return null
    return {
        counts: lab.counts,
        drifted: lab.drifted,
        // elements around the editor, here and in an empty instance
        outside: lab.outside(el),
        template: lab.template,
        rendered: isRendered(el),
        // toolbars, editors and hosts at any depth
        parts: el.querySelectorAll(PARTS).length,
        value: lab.editor(el)?.value ?? null
    }
})

/** Whether a host has one toolbar and one editor, and nothing else. */
export function isRendered (el:Element):boolean {
    return el.children.length === 2 &&
        el.querySelectorAll(':scope > [role="toolbar"]').length === 1 &&
        el.querySelectorAll(':scope > markdown-area').length === 1
}

/** How often a host operation ran since the page was loaded. */
export function count (name:string):number {
    return reading.current?.counts[name] ?? 0
}
