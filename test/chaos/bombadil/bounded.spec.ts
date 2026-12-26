import { always, eventually } from '@antithesishq/bombadil'
import { count, reading } from './lab.ts'

export { clicks } from '@antithesishq/bombadil/browser/defaults/actions'

// Catalog: rendered-output-rerender-fixed-point, as the size bound from
// its evidence file. The user's edits change what is in the editor, so
// the bound is on the rest: one toolbar and one editor, as many elements
// around the editor as in an empty instance, and no part inside another.
export const hostNeverGrows = always(() => {
    const now = reading.current
    return !now || (
        now.rendered &&
        now.parts === 2 &&
        now.outside === now.template
    )
})

// The editor does not grow either: a copy or a move keeps its value.
export const operationsKeepTheContent = always(
    () => !reading.current?.drifted
)

// Anchor: some operation ran that moves or replaces the instance.
export const anOperationHappens = eventually(() => {
    return ['clone', 'reparse', 'reappend', 'move']
        .some(name => count(name) > 0)
}).within(20, 'seconds')
