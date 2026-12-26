# A late `md-input` script turns typed text into the reset default of the editor

- **Property:** `wrapped-editor-matches-bare-twin` -- after any sequence of host operations and typing, a `markdown-area` inside `<md-input>` has the same `value`, `defaultValue`, submitted entries and reset result as a twin inside a plain `<div>`
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, the text survives but form reset no longer restores the authored text
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/editor-forms-twin.test.ts`
- **Test id:** `wrapped-editor-matches-bare-twin-late-script`

## Repro

```sh
CHAOS_REPRO='wrapped-editor-matches-bare-twin-late-script=AXicY2cAAi5GEMkCIhgZYTwQaQgSAUIABc8AXA==' node --test test/chaos/editor-forms-twin.test.ts
```

## Hegel blob

`AXicY2cAAi5GEMkCIhgZYTwQaQgSAUIABc8AXA==`

Trace: `.scratch/faults/traces/wrapped-editor-matches-bare-twin-late-script.hegel.txt`

## Minimal counterexample

```
const text_1 = "";
const early_1 = [{ op: "type", text: "1" }];
const late_1 = [];
```

## Observed

The user types while the `md-input` script is still loading. When it
arrives, `value` is kept but `defaultValue` becomes the typed text. A
reset then restores the typed text. The twin restores the authored text.

```
Error: defaultValue differs once md-input was defined:
wrapped: "1"
twin:    ""
```

## Expected

The twin is the same `markdown-area` in a `<div>`, put through the same
steps, and a `div` against `div` control passes. The README says the
component "builds on" `markdown-area`. Its
README says `form.reset()` restores `defaultValue`.

## Cause

`src/index.ts:52-56` captures the children as `outerHTML`, which holds
attributes and text but no live state. `src/index.ts:101-108` (`render`)
then replaces the live nodes with new ones parsed from those strings.
The value of a `markdown-area` is its text content, so the typed text is
serialized and the new editor reads it as its default.

## Fault injection

Script: `.scratch/faults/inject/wrapped-editor-matches-bare-twin--late-script.ts`. It exits 1 when the fault reproduces.

```sh
node .scratch/faults/inject/wrapped-editor-matches-bare-twin--late-script.ts
```

```ts
/**
 * Fault: the `md-input` script is held back until the user has typed
 * into the `<markdown-area>` inside it. Then the form is reset.
 *
 * Run: node .scratch/faults/inject/<this file>
 * Exit 1: the wrapped editor and its `<div>` twin disagree.
 */
import path from 'node:path'
import {
    ChaosServer, REPO_ROOT, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

const type = 'text/javascript; charset=utf-8'
const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/editor.js', {
        type,
        body: await buildSut({
            entry: path.join(
                REPO_ROOT,
                'test/chaos/editor-forms/editor.ts'
            )
        })
    })
    server.route('/late.js', {
        type,
        body: await buildSut(),
        before: 'script'
    })
    const form = (id:string, tag:string) => `<form id="${id}"><${tag}>` +
        `<markdown-area name="body">authored</markdown-area></${tag}></form>`
    server.route('/index.html', {
        body: doc({
            head: '<script type="module" src="/editor.js"></script>' +
                '<script type="module" async src="/late.js"></script>',
            body: form('wrapped', 'md-input') + form('twin', 'div')
        })
    })

    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/index.html'), {
        waitUntil: 'domcontentloaded'
    })
    await server.gate('script').arrived
    for (const id of ['wrapped', 'twin']) {
        await page.locator(`#${id} markdown-area`).click()
        await page.keyboard.type('typed')
    }
    server.gate('script').open()
    await page.waitForFunction(() => (window as any).__chaos.rendered(
        document.querySelector('md-input')
    ))
    const seen = await page.evaluate(() => {
        return ['wrapped', 'twin'].map(id => {
            const form = document.getElementById(id) as HTMLFormElement
            const area = form.querySelector('markdown-area') as any
            const { value, defaultValue } = area
            form.reset()
            return { id, value, defaultValue, afterReset: area.value }
        })
    })
    console.log(seen)
    const [wrapped, twin] = seen.map(({ defaultValue, afterReset }) => {
        return JSON.stringify([defaultValue, afterReset])
    })
    process.exitCode = wrapped === twin ? 0 : 1
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- The user can only reach the editor early when `src/index.css` is missing
  or not linked, because `md-input:not(:defined)` hides it otherwise.
- An editor nobody touched is left alone
  (`wrapped-editor-matches-bare-twin-late-untouched` passes), apart from
  leading newlines, see
  `slotted-component-load-order--markdown-area-newline`, and NUL, see
  `wild-dom-child-characters-survive`.
- Open question for the owner, from the catalog: is slotting an editor or
  a form control in `<md-input>` a supported use?
