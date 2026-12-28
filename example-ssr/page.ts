/**
 * The page's HTML. Node resolves both packages to their server builds,
 * which have `render`.
 */
import { MarkdownArea } from '@substrate-system/markdown-area'
import {
    buttonHtml,
    MdInput,
    MdToolbar
} from '@substrate-system/md-input'

const message = `# Hello

This was **rendered** on the server:

- the toolbar
- the text, with its *preview*
`

const notes = 'Select some text, then click a button.\n'

export function page ():string {
    const input = MdInput.render({
        name: 'message',
        'aria-label': 'Message'
    }, { children: message })

    // A toolbar of its own, with three of the built-in buttons. `for` is
    // the id of the editor that they format.
    const toolbar = MdToolbar.render({ for: 'notes' }, {
        attrs: { role: 'toolbar', 'aria-label': 'Formatting' },
        children: buttonHtml('bold') + buttonHtml('italic') +
            buttonHtml('link')
    })
    const editor = MarkdownArea.render({}, {
        attrs: { id: 'notes', 'aria-label': 'Notes' },
        children: notes
    })

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Server rendering example</title>
    <link rel="stylesheet" href="/index.css">
</head>
<body>
    <h1>md-input, rendered on the server</h1>
    <form>${input}</form>
    <h2>A standalone toolbar</h2>
    ${toolbar}
    ${editor}
    <script type="module" src="/client.js"></script>
</body>
</html>
`
}
