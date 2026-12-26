import type { FormatCommand } from '@substrate-system/markdown-area/generic'
import type { Context } from './element.js'

interface ToolbarCommand {
    readonly command:FormatCommand;
    readonly label:string;
    /** Path data for a stroked icon in a 16 by 16 box. */
    readonly icon:string;
}

/**
 * The toolbar's buttons, in order.
 */
export const COMMANDS:readonly ToolbarCommand[] = [
    {
        command: 'heading',
        label: 'Heading',
        icon: 'M4 3v10M12 3v10M4 8h8'
    },
    {
        command: 'bold',
        label: 'Bold',
        icon: 'M5 3h3.5a2.5 2.5 0 0 1 0 5H5zM5 8h4.5a2.5 2.5 0 0 1 0 5H5z'
    },
    {
        command: 'italic',
        label: 'Italic',
        icon: 'M7 3h5M4 13h5M9.5 3l-3 10'
    },
    {
        command: 'quote',
        label: 'Quote',
        icon: 'M3 3v10M7 4h6M7 8h6M7 12h4'
    },
    {
        command: 'code',
        label: 'Code',
        icon: 'M5 4L1.5 8L5 12M11 4l3.5 4L11 12'
    },
    {
        command: 'link',
        label: 'Link',
        icon: 'M7 5l1.5-1.5a2.8 2.8 0 0 1 4 4L11 9' +
            'M9 11l-1.5 1.5a2.8 2.8 0 0 1-4-4L5 7' +
            'M6 10l4-4'
    },
    {
        command: 'unordered-list',
        label: 'Bulleted list',
        icon: 'M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01'
    },
    {
        command: 'ordered-list',
        label: 'Numbered list',
        icon: 'M7 4h7M7 12h7M2 3l1-.5V6M2 10.5a1 1 0 0 1 2 0c0 1-2 1.5-2 3h2'
    },
    {
        command: 'task-list',
        label: 'Task list',
        icon: 'M9 4h5M9 12h5M2 4l1.5 1.5L6 2.5M2 12l1.5 1.5L6 10.5'
    }
]

const BUTTON = 'button[data-command]'

function iconSvg (path:string):string {
    return '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true"' +
        ' width="16" height="16" viewBox="0 0 16 16" fill="none"' +
        ' stroke="currentColor" stroke-width="1.5"' +
        ' stroke-linecap="round" stroke-linejoin="round">' +
        `<path d="${path}" /></svg>`
}

export interface ToolbarState {
    /** Whether the buttons are disabled. */
    disabled?:boolean;
    /** The editor's id, when the page gave it one. */
    controls?:string|null;
}

/**
 * The toolbar's markup. It is also parsed in XHTML documents, so it has
 * to stay well-formed XML: close every element, quote every attribute.
 * It holds no block element, not even a `<div>`: in HTML text that closes
 * a `<p>` around the host, and splits the host in two.
 * The first button is the tab stop, so that setup has nothing to write.
 */
export function toolbarHtml (
    { disabled, controls }:ToolbarState = {}
):string {
    const disabledAttr = disabled ? ' disabled=""' : ''
    const controlsAttr = controls ?
        ` aria-controls="${escapeAttr(controls)}"` :
        ''
    const buttons = COMMANDS.map(({ command, label, icon }, i) => {
        return `<button type="button" data-command="${command}"` +
            ` aria-label="${label}" title="${label}"` +
            ` tabindex="${i === 0 ? 0 : -1}"${disabledAttr}>` +
            iconSvg(icon) + '</button>'
    })

    return '<span role="toolbar" aria-label="Formatting"' +
        controlsAttr + '>' + buttons.join('') + '</span>'
}

function escapeAttr (value:string):string {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('"', '&quot;')
        .replaceAll('<', '&lt;')
}

/**
 * Keep the toolbar in step with the host's props. It writes only what
 * differs, so setup changes nothing on markup that already agrees.
 */
export function syncToolbar ({ effect, props, refs }:Context):void {
    const { toolbar } = refs

    effect(() => {
        // read both, so that the effect runs when either changes
        const isDisabled = props.disabled.value
        const isReadonly = props.readonly.value
        const disabled = Boolean(isDisabled || isReadonly)
        buttonsIn(toolbar).forEach(button => {
            if (button.disabled !== disabled) button.disabled = disabled
        })
    })

    effect(() => {
        const controls = props['input-id'].value
        if (!controls) {
            toolbar.removeAttribute('aria-controls')
        } else if (toolbar.getAttribute('aria-controls') !== controls) {
            toolbar.setAttribute('aria-controls', controls)
        }
    })
}

/**
 * Make the buttons work. A click formats the editor's selection, and the
 * editor does the rest -- focus, undo and the `input` event. The arrow
 * keys, Home and End move between the buttons, and the button that had
 * focus last is the toolbar's one tab stop.
 */
export function wireToolbar ({ on, refs }:Context):void {
    const { toolbar, editor } = refs

    on(toolbar, 'click', ev => {
        const button = buttonOf(ev)
        if (!button) return

        editor.format(button.dataset.command as FormatCommand)
    })

    on(toolbar, 'focusin', ev => {
        const focused = buttonOf(ev)
        if (!focused) return

        buttonsIn(toolbar).forEach(button => {
            button.tabIndex = button === focused ? 0 : -1
        })
    })

    on(toolbar, 'keydown', ev => {
        const { key, altKey, ctrlKey, metaKey } = ev as KeyboardEvent
        // with a modifier these are the browser's, such as Alt+Left
        if (altKey || ctrlKey || metaKey) return

        const button = buttonOf(ev)
        if (!button) return

        const buttons = buttonsIn(toolbar)
        const target = keyTarget(
            key,
            buttons.indexOf(button),
            buttons.length - 1
        )
        if (target === null) return

        ev.preventDefault()
        buttons[target]?.focus()
    })
}

/**
 * The index of the button a key goes to, or null for a key the toolbar
 * does not handle. Past either end there is no button at the index.
 */
function keyTarget (
    key:string,
    current:number,
    last:number
):number|null {
    switch (key) {
        case 'ArrowLeft': return current - 1
        case 'ArrowRight': return current + 1
        case 'Home': return 0
        case 'End': return last
        default: return null
    }
}

function buttonsIn (toolbar:HTMLElement):HTMLButtonElement[] {
    return Array.from(toolbar.querySelectorAll<HTMLButtonElement>(BUTTON))
}

function buttonOf (ev:Event):HTMLButtonElement|null {
    return (ev.target as Element).closest<HTMLButtonElement>(BUTTON)
}
