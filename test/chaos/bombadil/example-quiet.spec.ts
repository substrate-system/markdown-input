import { always, eventually } from '@antithesishq/bombadil'
import { page } from './example.ts'

export { userActions } from './example.ts'
export {
    noConsoleErrors,
    noHttpErrorCodes,
    noUncaughtExceptions,
    noUnhandledPromiseRejections
} from '@antithesishq/bombadil/browser/defaults'

// Clicks and typing change what is in an editor. They never change the
// parts of a host. A reload passes through a page that is not revealed.
export const everyHostKeepsItsParts = always(() => {
    const { revealed, rendered } = page.current
    return !revealed || rendered.every(Boolean)
})

// Anchor: the component did render.
export const theHostsRender = eventually(() => {
    const { rendered } = page.current
    return rendered.length > 0 && rendered.every(Boolean)
}).within(20, 'seconds')
