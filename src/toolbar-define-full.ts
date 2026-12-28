/**
 * The toolbar, for the builds that render.
 */
import 'microtags/render-support'
import type {
    StaticRenderFn,
    StaticRenderPartsFn
} from 'microtags/generic'
import { builtInButtonsHtml } from './toolbar-buttons.js'
import {
    builder,
    setup,
    type MdToolbarBaseClass,
    type ToolbarProps
} from './toolbar-element.js'

export type { MdToolbarElement } from './toolbar-element.js'
export { buttonHtml, COMMANDS } from './toolbar-buttons.js'

type RenderOptions = Parameters<StaticRenderFn<ToolbarProps>>[1]

/** A value for each prop. One that is missing counts as not set. */
type PropValues = {
    [K in keyof ToolbarProps]?:ReturnType<ToolbarProps[K]>
}

/**
 * microtags asks the render statics for a value for every prop. Here
 * each one is optional.
 */
type MdToolbarClass = MdToolbarBaseClass & {
    readonly render:(props:PropValues, options?:RenderOptions) => string;
    readonly renderParts:(
        props:PropValues,
        options?:RenderOptions
    ) => ReturnType<StaticRenderPartsFn<ToolbarProps>>;
}

interface RenderInput {
    props:PropValues;
    children?:string;
}

/**
 * The children as the caller gave them, or all nine buttons. microtags
 * passes an empty string when there are none.
 */
function renderToolbar ({ props, children }:RenderInput):string {
    return children || builtInButtonsHtml(Boolean(props.disabled))
}

export const MdToolbar:MdToolbarClass = builder
    .render(renderToolbar)
    .setup(setup) as MdToolbarClass
