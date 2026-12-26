import { always, eventually } from '@antithesishq/bombadil'
import {
    registerCustomAction,
    weighted
} from '@antithesishq/bombadil/browser'
import { page, userActions as input } from './example.ts'

const LIMIT_SECONDS = 8

// A user who waits. Two of these outlast the limit however fast the
// other actions run, so a replay on a faster machine still reaches the
// violation. Bombadil goes on after about five seconds even when the
// promise is pending, so one longer wait would not do.
const WAIT_MS = 4_500

const waitItOut = registerCustomAction(
    'waitItOut',
    async (_document, window) => {
        await new Promise<void>(resolve => {
            window.setTimeout(resolve, WAIT_MS)
        })
    }
)

export const userActions = weighted([
    [1, input],
    [1, waitItOut()]
])

// Catalog: example-page-always-revealed. The page promises two seconds.
// Eight leaves room for a slow machine.
export const pageIsRevealed = always(
    eventually(() => page.current.revealed).within(LIMIT_SECONDS, 'seconds')
)
