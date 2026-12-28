/**
 * The toolbar element without its render function: the builder and
 * `setup`. `toolbar-define-full.ts` finishes the class.
 */
import { define } from 'microtags/generic'
import type { MicrotagElementClass, RenderProps } from 'microtags/generic'
import type {
    FormatCommand,
    MarkdownAreaElement
} from '@substrate-system/markdown-area/generic'

export type ToolbarProps = {
    /** The id of the element that the toolbar formats. */
    for:(raw:string|null) => string|null;
    /** Whether the command buttons are disabled. */
    disabled:(raw:string|null) => boolean;
}

const tag:ReturnType<typeof define> = define('md-toolbar')

// It declares no refs. By the rule of microtags, an empty host is then
// rendered, and one with any content is left as the page wrote it.
export const builder:ReturnType<typeof tag.withProps<ToolbarProps>> = tag
    .withProps(p => ({
        for: (raw:string|null) => raw,
        disabled: p.boolean()
    }))

export type ToolbarContext =
    Parameters<Parameters<typeof builder.setup>[0]>[0]

export function setup (ctx:ToolbarContext):void {
    nameToolbar(ctx.host)
    syncControls(ctx)
    syncDisabled(ctx)
    wireButtons(ctx)
    keepOneTabStop(ctx.host)
    followFocus(ctx)
    wireKeys(ctx)
}

/**
 * A render function writes no host attributes, so a tag that the page
 * wrote by hand gets its role and name here. The page's own values stay.
 */
function nameToolbar (host:HTMLElement):void {
    if (!host.hasAttribute('role')) host.setAttribute('role', 'toolbar')
    if (!host.hasAttribute('aria-label')) {
        host.setAttribute('aria-label', 'Formatting')
    }
}

/**
 * Keep `aria-controls` equal to `for`. Only a difference is written, so
 * that markup which already agrees is left alone.
 */
function syncControls ({ effect, host, props }:ToolbarContext):void {
    effect(() => {
        const id = props.for.value
        if (!id) {
            host.removeAttribute('aria-controls')
        } else if (host.getAttribute('aria-controls') !== id) {
            host.setAttribute('aria-controls', id)
        }
    })
}

const COMMAND_BUTTON = 'button[data-command]'

/**
 * Give every command button the toolbar's `disabled` state, and leave the
 * page's other buttons alone. Nothing watches for new buttons: one that
 * is added later gets the state when `disabled` next changes. Only a
 * difference is written.
 */
function syncDisabled ({ effect, host, props }:ToolbarContext):void {
    effect(() => {
        // a page can assign any value to the property
        const disabled = Boolean(props.disabled.value)
        host.querySelectorAll<HTMLButtonElement>(COMMAND_BUTTON)
            .forEach(button => {
                if (button.disabled !== disabled) button.disabled = disabled
            })
    })
}

/**
 * A click on a command button fires `md-toolbar:format`, and then formats
 * the target. The command is passed on as it is, and `format()` throws on
 * one that it does not know.
 */
function wireButtons ({ emit, host, on, props }:ToolbarContext):void {
    on(host, 'click', ev => {
        const button = (ev.target as Element)
            .closest<HTMLButtonElement>(COMMAND_BUTTON)
        // The browser holds back a user's click on a disabled button, but
        // not every click that a script sends to its icon.
        if (!button || !isEnabled(button)) return

        const command = button.dataset.command as FormatCommand
        const isAllowed = emit(
            'md-toolbar:format',
            { command },
            { cancelable: true }
        )
        if (!isAllowed) return

        const target = findTarget(host, props.for.value)
        if (typeof target?.format === 'function') target.format(command)
    })
}

/** The target can be any element with a `format()` method. */
type Target = HTMLElement & Partial<Pick<MarkdownAreaElement, 'format'>>

/**
 * The element with the id, in the same document or shadow root as the
 * toolbar.
 */
function findTarget (
    host:HTMLElement,
    id:string|null
):Target|null {
    if (!id) return null
    const root = host.getRootNode() as Document|ShadowRoot
    return root.getElementById(id)
}

/**
 * Leave one button in the tab order: the first that the markup has there,
 * or else the first button.
 */
function keepOneTabStop (host:HTMLElement):void {
    const buttons = buttonsIn(host)
    const authored = buttons.find(button => {
        return button.getAttribute('tabindex') === '0'
    })
    setTabStop(buttons, authored ?? buttons[0])
}

/**
 * Only a difference is written, so that markup which already agrees is
 * left alone.
 */
function setTabStop (
    buttons:HTMLButtonElement[],
    tabStop:HTMLButtonElement|undefined
):void {
    buttons.forEach(button => {
        const value = button === tabStop ? '0' : '-1'
        if (button.getAttribute('tabindex') !== value) {
            button.setAttribute('tabindex', value)
        }
    })
}

/** The button that had focus last is the tab stop. */
function followFocus ({ host, on }:ToolbarContext):void {
    on(host, 'focusin', ev => {
        const focused = buttonOf(ev)
        if (focused) setTabStop(buttonsIn(host), focused)
    })
}

/**
 * The arrow keys move focus between the buttons that can be used, and
 * stop at the ends. Home and End go to the first and the last of them.
 */
function wireKeys ({ host, on }:ToolbarContext):void {
    on(host, 'keydown', ev => {
        const { key, altKey, ctrlKey, metaKey } = ev as KeyboardEvent
        // with a modifier these are the browser's, such as Alt+Left
        if (altKey || ctrlKey || metaKey) return

        const button = buttonOf(ev)
        if (!button) return

        const buttons = buttonsIn(host)
        const current = buttons.indexOf(button)
        const before = buttons.slice(0, current).filter(isEnabled)
        const after = buttons.slice(current + 1).filter(isEnabled)

        switch (key) {
            case 'ArrowLeft': before.at(-1)?.focus(); break
            case 'ArrowRight': after[0]?.focus(); break
            case 'Home': buttons.find(isEnabled)?.focus(); break
            case 'End': buttons.filter(isEnabled).at(-1)?.focus(); break
            default: return
        }
        ev.preventDefault()
    })
}

/** A button can also be disabled by a `<fieldset>` around it. */
function isEnabled (button:HTMLButtonElement):boolean {
    return !button.matches(':disabled')
}

/** Every button in the toolbar, with or without a command. */
function buttonsIn (host:HTMLElement):HTMLButtonElement[] {
    return Array.from(host.querySelectorAll('button'))
}

function buttonOf (ev:Event):HTMLButtonElement|null {
    return (ev.target as Element).closest('button')
}

export type MdToolbarElement = HTMLElement & RenderProps<ToolbarProps>

/**
 * The element class without its render statics.
 */
export type MdToolbarBaseClass = Omit<
    MicrotagElementClass<ToolbarProps>,
    'prototype'|'render'|'renderParts'
> & {
    new ():MdToolbarElement;
    readonly prototype:MdToolbarElement;
}

/** Fired by the toolbar before it formats. Cancel it to format nothing. */
export type MdToolbarFormatEvent = CustomEvent<{
    /** The button's `data-command`, which can be any string. */
    command:string;
}>

// for `document.querySelector` and `addEventListener`
declare global {
    interface HTMLElementTagNameMap {
        'md-toolbar':MdToolbarElement
    }
    interface HTMLElementEventMap {
        'md-toolbar:format':MdToolbarFormatEvent
    }
}
