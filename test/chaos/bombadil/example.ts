import { extract, weighted } from '@antithesishq/bombadil/browser'
import {
    defaultActions
} from '@antithesishq/bombadil/browser/defaults'
import { isRendered } from './lab.ts'

/** What the example page holds. `rendered` has one entry per host. */
export const page = extract(state => ({
    revealed: !state.document.documentElement
        .classList.contains('reduce-fouce'),
    rendered: Array.from(
        state.document.querySelectorAll('md-input'),
        isRendered
    )
}))

// The default generators click the toolbars, but they type only into an
// `<input>` or a `<textarea>`. Keys and text are always on offer here, so
// they reach the editors too. They also keep Bombadil from stopping with
// "no actions available" on a page whose script was lost.
export const userActions = weighted([
    [4, defaultActions],
    [1, { PressKey: { code: 9 } }],
    [1, { PressKey: { code: 13 } }],
    [2, { TypeText: { text: { Text: [1, 20] } } }],
    [1, 'Wait']
])
