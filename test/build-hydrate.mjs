/**
 * Bundle `test/hydrate.ts` for the browser and write it to stdout. Run
 * this after a build. Node resolves the package to its server build,
 * which renders the page's markup, and the `hydrate` condition resolves
 * the same name to the hydrate build in the bundle.
 */
import { build } from 'esbuild'
import { MarkdownArea } from '@substrate-system/markdown-area'
import { MdInput, MdToolbar } from '@substrate-system/md-input'

const value = '# Hello **world**\n\n- one\n- two <b>&amp;</b>\n'
const html = MdInput.render({ name: 'body' }, { children: value })
const toolbarHtml = MdToolbar.render({ for: 'bare' }) +
    MarkdownArea.render({}, { attrs: { id: 'bare' }, children: 'text' })

const { outputFiles } = await build({
    entryPoints: ['test/hydrate.ts'],
    bundle: true,
    write: false,
    conditions: ['hydrate'],
    define: {
        SERVER_HTML: JSON.stringify(html),
        SERVER_VALUE: JSON.stringify(value),
        SERVER_TOOLBAR_HTML: JSON.stringify(toolbarHtml)
    }
})

process.stdout.write(outputFiles[0].text)
