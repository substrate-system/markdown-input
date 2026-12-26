# An `md-input` script that lands while its editor is half parsed cuts off the rest of the text

- **Property:** `wrapped-editor-matches-bare-twin` -- after any sequence of host operations and typing, a `markdown-area` inside `<md-input>` has the same `value`, `defaultValue`, submitted entries and reset result as a twin inside a plain `<div>`
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, authored text is lost and the form submits the truncated text
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-twin.test.ts`
- **Test id:** `wrapped-editor-matches-bare-twin-mid-parse`

## Repro

```sh
CHAOS_REPRO='wrapped-editor-matches-bare-twin-mid-parse=AXicY2JgYGBhBBKJyAwABzgAzw==' node --test test/chaos/editor-forms-twin.test.ts
```

## Hegel blob

`AXicY2JgYGBhBBKJyAwABzgAzw==`

Trace: `.scratch/faults/traces/wrapped-editor-matches-bare-twin-mid-parse.hegel.txt`

## Minimal counterexample

```
const text before the cut_1 = "a";
const text after the cut_1 = "a";
```

## Observed

The document stalls inside the text of the editor and the script lands
during the stall. The editor keeps only the text from before the stall.
The twin, stalled at the same place, gets all of it.

```
Error: value differs once the document was parsed:
wrapped: "a"
twin:    "aa"
```

## Expected

The twin is the same `markdown-area` in a `<div>`, put through the same
steps, and a `div` against `div` control passes. The README says the
component "builds on" `markdown-area`.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML`, which holds
attributes and text but no live state. `src/index.ts:101-108` (`render`)
then replaces the live nodes with new ones parsed from those strings.
The parser goes on adding text to the node it had open, which is no
longer in the document.

## Fault injection

Script: `.scratch/faults/inject/wrapped-editor-matches-bare-twin--mid-parse.ts`. It exits 1 when the fault reproduces.

```sh
node .scratch/faults/inject/wrapped-editor-matches-bare-twin--mid-parse.ts
```

```ts
/**
 * Fault: the document stalls inside the text of the editor, and the
 * `md-input` script lands during the stall.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the wrapped editor lost the text that arrived afterwards.
 */
import path from 'node:path'
import {
    ChaosServer, REPO_ROOT, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/editor.js', {
        type: 'text/javascript; charset=utf-8',
        body: await buildSut({
            entry: path.join(
                REPO_ROOT,
                'test/chaos/editor-forms/editor.ts'
            ),
            format: 'iife'
        })
    })
    const form = (id:string, tag:string) => `<form id="${id}"><${tag}>` +
        '<markdown-area name="body">first second</markdown-area>' +
        `</${tag}></form>`
    const html = doc({
        head: '<script src="/editor.js"></script>',
        body: form('wrapped', 'md-input') + form('twin', 'div')
    })
    server.route('/index.html', {
        body: html,
        splitAt: [html.indexOf('second'), html.lastIndexOf('second')],
        pause: ['wrapped', 'twin']
    })

    const page = await (await newContext(browser)).newPage()
    const parsed = (id:string) => page.waitForFunction(id => {
        return document.querySelector(`#${id} markdown-area`)
            ?.textContent === 'first '
    }, id, { polling: 50 })
    const loading = page.goto(server.url('/index.html'))
    await server.gate('wrapped').arrived
    await parsed('wrapped')
    await page.evaluate(() => {
        const script = document.createElement('script')
        script.type = 'module'
        script.src = '/sut.js'
        document.head.append(script)
    })
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ), undefined, { polling: 50 })
    server.gate('wrapped').open()
    await server.gate('twin').arrived
    await parsed('twin')
    server.gate('twin').open()
    await loading

    const seen = await page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            const form = document.getElementById(id) as HTMLFormElement
            return new FormData(form).get('body')
        })
    })
    console.log({ wrapped: seen[0], twin: seen[1] })
    process.exitCode = seen[0] === seen[1] ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- Same cause as `mid-parse-upgrade-conserves-content`, which owns the
  general case. This one shows the effect on the submitted text.
- No error is reported anywhere.
