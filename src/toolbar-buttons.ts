/**
 * The toolbar's built-in buttons: what they are, and their markup.
 */
import type { FormatCommand } from '@substrate-system/markdown-area/generic'

export interface ToolbarCommand {
    readonly command:FormatCommand;
    readonly label:string;
    /** Path data for a stroked icon in a 16 by 16 box. */
    readonly icon:string;
}

/**
 * The built-in buttons, in order.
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

export function iconSvg (path:string):string {
    return '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true"' +
        ' width="16" height="16" viewBox="0 0 16 16" fill="none"' +
        ' stroke="currentColor" stroke-width="1.5"' +
        ' stroke-linecap="round" stroke-linejoin="round">' +
        `<path d="${path}" /></svg>`
}

/**
 * The markup of one built-in button, for a page that picks its own. It
 * has no `tabindex`, because only the toolbar around it knows which
 * button is the tab stop.
 */
export function buttonHtml (command:FormatCommand):string {
    const builtIn = COMMANDS.find(item => item.command === command)
    if (!builtIn) {
        throw new TypeError(`No built-in button for "${command}"`)
    }
    return commandHtml(builtIn)
}

/**
 * The markup of the nine buttons. The first button is the tab stop, and
 * each one has the toolbar's `disabled`, so that setup has nothing to
 * write.
 */
export function builtInButtonsHtml (disabled = false):string {
    const disabledAttr = disabled ? ' disabled=""' : ''
    return COMMANDS.map((item, i) => {
        const tabindex = ` tabindex="${i === 0 ? 0 : -1}"`
        return commandHtml(item, tabindex + disabledAttr)
    }).join('')
}

/**
 * A button's markup. It is also parsed in XHTML documents, so it has to
 * stay well-formed XML: close every element, quote every attribute. It
 * holds no block element, not even a `<div>`: in HTML text that closes a
 * `<p>` around the toolbar.
 */
function commandHtml (
    { command, label, icon }:ToolbarCommand,
    moreAttrs = ''
):string {
    return `<button type="button" data-command="${command}"` +
        ` aria-label="${label}" title="${label}"${moreAttrs}>` +
        iconSvg(icon) + '</button>'
}
