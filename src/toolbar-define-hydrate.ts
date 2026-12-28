/**
 * The toolbar without a render function, for the hydrate build. An empty
 * `<md-toolbar>` stays empty. Nothing here may import render support or
 * `toolbar-buttons.ts`.
 */
import { builder, setup, type MdToolbarBaseClass } from './toolbar-element.js'

export type { MdToolbarElement } from './toolbar-element.js'

export const MdToolbar:MdToolbarBaseClass = builder
    .setup(setup) as MdToolbarBaseClass
