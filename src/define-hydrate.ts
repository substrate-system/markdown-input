/**
 * The element without a render function, for the hydrate build. It needs
 * server markup: on an empty host microtags throws its missing-refs
 * error. Nothing here may import render support or `render.ts`.
 */
import { builder, setup, type MdInputBaseClass } from './element.js'

export type { MdInputElement } from './element.js'

export const MdInput:MdInputBaseClass = builder
    .setup(setup) as MdInputBaseClass
