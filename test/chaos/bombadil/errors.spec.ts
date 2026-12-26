import { eventually } from '@antithesishq/bombadil'
import { count } from './lab.ts'

export {
    defaultActions,
    noConsoleErrors,
    noUncaughtExceptions,
    noUnhandledPromiseRejections
} from '@antithesishq/bombadil/browser/defaults'

// Anchor: the page was used at all.
export const aHostOperationRuns = eventually(() => {
    return ['reappend', 'move', 'clone', 'reparse']
        .some(name => count(name) > 0)
}).within(20, 'seconds')
