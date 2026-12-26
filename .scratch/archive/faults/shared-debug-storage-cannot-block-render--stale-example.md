# A changed `example` is not shown while the debug logger fails

- **Property:** `shared-debug-storage-cannot-block-render` -- a connected `md-input` renders the same DOM whatever the debug storage state.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, the element shows an old value and does not catch up when the fault clears
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env.test.ts`
- **Test id:** `shared-debug-storage-cannot-block-render-example-change`

## Repro

```sh
CHAOS_REPRO='shared-debug-storage-cannot-block-render-example-change=AXicY2dgYGBkYOBiBNNgioERymBkAfMYAARaADM=' node --test test/chaos/host-env.test.ts
```

## Hegel blob

`AXicY2dgYGBkYOBiBNNgioERymBkAfMYAARaADM=`

Trace: `.scratch/faults/traces/shared-debug-storage-cannot-block-render-example-change.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const state_1 = { kind: "denied" };
const values_1 = [""];
```

## Observed

The element rendered on clean storage. Then storage becomes unreadable, or
`DEBUG` becomes an invalid pattern, and `example` changes. The attribute
has the new value and the paragraph keeps the old one. One uncaught error
is reported and `setAttribute` itself does not throw.

## Expected

The paragraph follows the attribute. ADR-004 makes the attribute the
state, and the catalog entry covers attribute changes.

## Cause

`handleChange_example` calls `debug(...)` (`src/index.ts:93`) before it
looks up and updates the paragraph (`:95-98`), so the throw skips the
update.

## Fault injection

`.scratch/faults/inject/shared-debug-storage-cannot-block-render--stale-example.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/shared-debug-storage-cannot-block-render--stale-example.ts
```

```ts
import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: `DEBUG` becomes an invalid pattern after the element has
// rendered, and then `example` changes.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        const el = document.createElement('md-input')
        el.setAttribute('example', 'before')
        document.body.append(el)
        localStorage.setItem('DEBUG', '(')
        el.setAttribute('example', 'after')
        return {
            attribute: el.getAttribute('example'),
            shown: el.querySelector('p')!.textContent,
            errors: (window as any).__chaos.errors
        }
    })
    console.log(seen)
    process.exitCode = seen.shown === seen.attribute ? 0 : 1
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

- Separate from the connect reports because it hits an element that is
  already on screen, at another call site.
- The DOM stays stale after the fault clears, until `example` is written
  again or the element is reconnected (from reading `src/index.ts`, not a
  property).
