/**
 * For the builds that render.
 */
import 'microtags/render-support'
// The toolbar is defined before the element that renders it.
import './toolbar-define-full.js'
import type {
    StaticRenderFn,
    StaticRenderPartsFn
} from 'microtags/generic'
import { builder, setup, type MdInputBaseClass } from './element.js'
import type { Props, PropValues } from './forward.js'
import { keepSelection } from './keep-selection.js'
import { renderMdInput } from './render.js'

export * from './toolbar-define-full.js'
export type { MdInputElement } from './element.js'

type RenderOptions = Parameters<StaticRenderFn<Props>>[1]

/**
 * microtags asks the render statics for a value for every prop. Here
 * each one is optional.
 */
type MdInputClass = MdInputBaseClass & {
    readonly render:(props:PropValues, options?:RenderOptions) => string;
    readonly renderParts:(
        props:PropValues,
        options?:RenderOptions
    ) => ReturnType<StaticRenderPartsFn<Props>>;
}

// `setup()` defines the element, which upgrades and renders every host
// that is on the page already.
const selectAgain = keepSelection()

export const MdInput:MdInputClass = builder
    .render(renderMdInput)
    .setup(setup) as MdInputClass

selectAgain()
