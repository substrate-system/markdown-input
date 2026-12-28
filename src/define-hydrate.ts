/**
 * The element without a render function, for the hydrate build. It needs
 * server markup: on an empty host microtags throws its missing-refs
 * error. Nothing here may import render support or `render.ts`.
 */
// The toolbar is defined before the element that holds it.
import './toolbar-define-hydrate.js'
import { builder, setup, type MdInputBaseClass } from './element.js'

export * from './toolbar-define-hydrate.js'
export type { MdInputElement } from './element.js'

export const MdInput:MdInputBaseClass = builder
    .setup(setup) as MdInputBaseClass
