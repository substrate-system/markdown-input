# The import throws when some definitions already hold the tag name

- **Property:** `exported-class-matches-registry` -- when an earlier definition exists, importing the module still succeeds and changes neither the registry nor existing elements.
- **Catalog status:** satisfied (the catalog tried class-based definitions only)
- **Kind:** chaos
- **Severity:** Low, it needs another script to claim `md-input` in one of two particular ways
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-registry.test.ts`
- **Test id:** `exported-class-matches-registry`

## Repro

```sh
CHAOS_REPRO='exported-class-matches-registry=AAQAAAAACgEAAAAEAQEACgEAAAAAAQA=' node --test test/chaos/host-env-registry.test.ts
```

## Hegel blob

`AAQAAAAACgEAAAAEAQEACgEAAAAAAQA=`

Trace: `.scratch/faults/traces/exported-class-matches-registry.hegel.txt`

## Minimal counterexample

```
const foreign_1 = "es5-class";
const copies_1 = ["v1"];
```

## Observed

`import()` rejects with `NotSupportedError` when `md-input` was taken by an
ES5-style constructor whose prototype was replaced, or by a customized
built-in (`{ extends: 'input' }`). A static import would stop the importing
module. The registry and the page stay as they were. In WebKit only the
first form applies, it does not implement customized built-ins.

## Expected

The import succeeds. ADR-002: `define` "returns without throwing if the name
is taken", and the second implementation "is dropped with no error".

## Cause

The base class does not ask the registry. `isRegistered` creates an element
and compares its `constructor` with `HTMLElement`
(`node_modules/@substrate-system/web-component/dist/index.js`, line 149). An ES5
prototype without its own `constructor` inherits `HTMLElement`, and a
customized built-in name creates a plain `HTMLElement`, so both look free
and `customElements.define` (line 198) throws.

## Fault injection

`.scratch/faults/inject/exported-class-matches-registry--taken-name-throws.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/exported-class-matches-registry--taken-name-throws.ts
```

```ts
import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { FOREIGN } from '../../../test/chaos/host-env/foreign.ts'
import type { Foreign } from '../../../test/chaos/host-env/foreign.ts'

// Inject: a classic script that takes the name `md-input` first.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const context = await newContext(browser)
    let rejected = false
    for (const kind of Object.keys(FOREIGN) as Foreign[]) {
        server.route('/taken.html', {
            body: doc({ head: `<script>${FOREIGN[kind]}</script>` })
        })
        const page = await context.newPage()
        await page.goto(server.url('/taken.html'))
        const seen = await page.evaluate(async () => {
            const src = '/sut.js'
            const taken = !!customElements.get('md-input')
            try {
                await import(src)
                return { taken, outcome: 'import fulfilled' }
            } catch (err) {
                return { taken, outcome: 'import rejected: ' + err }
            }
        })
        console.log(kind, seen)
        rejected ||= seen.outcome !== 'import fulfilled'
        await page.close()
    }
    process.exitCode = rejected ? 1 : 0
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

- The cause is upstream in `@substrate-system/web-component`.
  `customElements.get(name)` returns the class in both cases.
- One copy, several copies, two different builds in either order, and
  class-based foreign definitions, including ones that throw, are all inert
  as recorded (`exported-class-matches-registry-visible-definition`
  passes).
- The second build is a synthetic fixture, `test/chaos/host-env/v2.ts`,
  because there is no later release.
