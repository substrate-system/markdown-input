/**
 * The page's HTML. Node resolves the package to its server build, which
 * has `render`.
 */
import { MdInput } from '@substrate-system/md-input'

const message = `# Hello

This was **rendered** on the server:

- the toolbar
- the text, with its *preview*
`

export function page ():string {
    const input = MdInput.render({
        name: 'message',
        'aria-label': 'Message'
    }, { children: message })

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
    <script type="module" src="/client.js"></script>
</body>
</html>
`
}
