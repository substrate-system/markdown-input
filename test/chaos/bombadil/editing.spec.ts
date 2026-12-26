import { eventually } from '@antithesishq/bombadil'
import { weighted } from '@antithesishq/bombadil/browser'
import { clicks } from '@antithesishq/bombadil/browser/defaults/actions'
import { reading } from './lab.ts'

// Tab, Enter and typing are always on offer, whatever has the focus.
// The clicks are on the toolbar.
export const userActions = weighted([
    [2, clicks],
    [2, { PressKey: { code: 9 } }],
    [1, { PressKey: { code: 13 } }],
    [4, { TypeText: { text: { Regexp: '[A-Z]{1,8}' } } }]
])

// Catalog: editing-surface-is-reachable. The editor starts empty and no
// format command inserts a capital letter, so a capital in the value was
// typed while the editor had the focus.
export const typedTextReachesTheEditor = eventually(
    () => /[A-Z]/.test(reading.current?.value ?? '')
).within(60, 'seconds')
