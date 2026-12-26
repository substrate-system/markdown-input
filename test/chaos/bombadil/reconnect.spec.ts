import { always, eventually } from '@antithesishq/bombadil'
import { count, reading } from './lab.ts'

export { clicks } from '@antithesishq/bombadil/browser/defaults/actions'

// Catalog: reconnect-render-fixed-point. The page compares the instance
// just before a move with the instance just after it, so what the user
// did between two moves does not count as drift.
export const reconnectLeavesInstanceUnchanged = always(
    () => !reading.current?.drifted
)

export const oneToolbarAndOneEditor = always(
    () => reading.current?.rendered !== false
)

// Anchor: without a reconnect the properties above say nothing.
export const aReconnectHappens = eventually(
    () => count('reappend') + count('move') > 0
).within(20, 'seconds')
