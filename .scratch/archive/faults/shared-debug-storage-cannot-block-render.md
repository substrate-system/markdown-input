# Nothing renders when the document may not read storage

- **Property:** `shared-debug-storage-cannot-block-render` -- a connected `md-input` renders the same DOM whatever the debug storage state.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, the whole component is missing and the stylesheet shows it as ready
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env.test.ts`
- **Test id:** `shared-debug-storage-cannot-block-render`

## Repro

```sh
CHAOS_REPRO='shared-debug-storage-cannot-block-render=AXic42BgYGBkYGRk4GIEs5ApuDBQAAAFfwA9' node --test test/chaos/host-env.test.ts
```

## Hegel blob

`AXic42BgYGBkYGRk4GIEs5ApuDBQAAAFfwA9`

Trace: `.scratch/faults/traces/shared-debug-storage-cannot-block-render.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const ops_1 = [
    { op: "storage", state: { kind: "denied" } },
    { op: "connect" },
];
```

## Observed

With `localStorage` unreadable, the element is defined and connected but its
template never appears. The authored children stay as they were and one
uncaught `SecurityError` is reported. The twin on clean storage renders.
A throwing `Storage.prototype.getItem` gives the same result.

## Expected

The same DOM as with clean storage. The catalog entry asks for it, and
logging configuration is data that should not decide control flow.

## Cause

`debug('connected')` is the first statement of `connectedCallback`
(`src/index.ts:47`), before the children are captured and before
`super.connectedCallback()` renders (`:59`). The logger reads
`localStorage` on every call with no guard
(`node_modules/@substrate-system/debug/dist/browser/index.js:17`). The throw leaves the
callback and nothing after it runs. A fix has to decide whether the guard
belongs in this package or in `@substrate-system/debug`.

## Fault injection

`.scratch/faults/inject/shared-debug-storage-cannot-block-render.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/shared-debug-storage-cannot-block-render.ts
```

```ts
import {
    ChaosServer, buildSut, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a document without storage access, made by the browser
// itself. A sandboxed frame has an opaque origin, so reading
// `localStorage` throws. The bundle is inline because a module request
// from that frame would be blocked by CORS.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const sut = (await buildSut({ format: 'iife' }))
        .replaceAll('</script', '<\\/script')
    server.route('/framed.html', {
        body: doc({
            body: '<md-input><em>authored</em></md-input>' +
                `<script>${sut}</script>`
        })
    })
    server.route('/host.html', {
        body: doc({
            body: '<iframe sandbox="allow-scripts" ' +
                'src="/framed.html"></iframe>'
        })
    })
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/host.html'))
    const frame = page.frames()[1]
    const seen = await frame.evaluate(() => {
        const el = document.querySelector('md-input')!
        const chaos = (window as any).__chaos
        return {
            defined: el.matches(':defined'),
            rendered: chaos.rendered(el),
            html: el.outerHTML,
            errors: chaos.errors
        }
    })
    console.log(seen)
    process.exitCode = seen.defined && !seen.rendered ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

- The script uses a real `<iframe sandbox="allow-scripts">`, nothing is
  patched. The Hegel property redefines the `localStorage` getter instead,
  so that it can switch the fault on and off between operations.
- A reconnect after the fault clears renders correctly
  (`shared-debug-storage-cannot-block-render-recovery` passes). Nothing
  recovers without one.
- `localStorage` being `null` is harmless, the logger allows for that.
- Related: `--invalid-pattern`, `--stale-example`, `--slow-pattern`, and
  `one-observer-iff-connected--storage-fault.md`.
- Open question: is a sandboxed frame a supported host?
