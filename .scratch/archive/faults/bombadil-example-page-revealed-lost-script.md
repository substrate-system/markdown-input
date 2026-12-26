# The example page stays invisible when its script does not arrive

- **Property:** `example-page-always-revealed` -- the example page is revealed within a bounded time even when the component never defines.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, the page is blank for good, and the README tells consumers to copy the pattern
- **Engines:** chromium: reproduced, webkit: not run (Bombadil drives Chromium only)
- **Test file:** `test/chaos/bombadil.test.ts`
- **Test id:** `bombadil-example-page-revealed-lost-script`

## Repro

```sh
node test/chaos/bombadil/serve.ts --port 4173 -- \
    bombadil browser test --headless \
    --reproduce .scratch/faults/traces/bombadil-example-page-revealed-lost-script.bombadil.bin \
    'http://127.0.0.1:4173/example-lost/' \
    test/chaos/bombadil/example-revealed.spec.ts
```

`serve.ts` serves the pages while the command runs and passes on its exit
status: 2 is a violation, 0 is none. The replay was run three times and
exited with 2 each time. To explore afresh instead of replaying:

```sh
node --test --test-name-pattern='bombadil-example-page-revealed-lost-script:' test/chaos/bombadil.test.ts
```

## Hegel blob

None: Bombadil found this. The trace file takes the place of the blob.

Trace: `.scratch/faults/traces/bombadil-example-page-revealed-lost-script.bombadil.bin` (7.3 KB, not shrunk: see Notes)

## Minimal counterexample

```
PressKey Tab
Click <md-input>
wait 4.5 seconds
Click <md-input>
wait 4.5 seconds
```

The clicks and keys do not matter. Only the waiting does.

## Observed

`reduce-fouce` is still on the root element after 8 seconds. Reloading does
not help while the fault lasts: runs with reloads end the same way.

## Expected

The class is gone within 2 seconds, or 8 here to leave room for a slow
machine. Evidence: ADR-006 and the comment at `example/index.ts:23-24`,
"Without it, a component that fails to define leaves the page blank
forever".

## Cause

The timeout at `example/index.ts:32-34` is in the script it guards against.
When that script is lost nothing removes the class that
`example/index.html:2` sets. `<noscript>` does not apply, because scripting
is on.

## Fault injection

The server resets the connection for the page's only script, after the HTML
has arrived. The page is `/example-lost/` in `test/chaos/bombadil/serve.ts`.
Without Bombadil:

`.scratch/faults/inject/bombadil-example-page-revealed-lost-script.ts`, run with:

```sh
node .scratch/faults/inject/bombadil-example-page-revealed-lost-script.ts
```

It exits with 1 when the fault reproduces.

```ts
import { launch } from '../../../test/chaos/harness/index.ts'
import { startPages } from '../../../test/chaos/bombadil/serve.ts'

/**
 * Fault: the connection is reset for the example page's only script,
 * after the HTML has arrived. Exits 1 when the page is still hidden
 * well after the two seconds its own timeout promises.
 */
const WAIT_MS = 8_000

const server = await startPages()
const browser = await launch()
try {
    const page = await browser.newPage()
    const revealed = async (path:string) => {
        await page.goto(server.url(path))
        return page.waitForFunction(() => {
            return !document.documentElement.classList
                .contains('reduce-fouce')
        }, null, { timeout: WAIT_MS }).then(() => true, () => false)
    }
    const normal = await revealed('/example/')
    const lost = await revealed('/example-lost/')
    console.log(`script delivered: revealed=${normal}`)
    console.log(`script lost: revealed=${lost} after ${WAIT_MS} ms`)
    process.exitCode = normal && !lost ? 1 : 0
} finally {
    await browser.close()
    await server.close()
}
```

## Notes

The analysis belongs to `host-env`:
[example-page-always-revealed.md](example-page-always-revealed.md).

With normal delivery (`bombadil-example-page-revealed`) and with a script
held for 3 seconds (`bombadil-example-page-revealed-late-script`) the page
is revealed and the tests pass.

Not tested: whether a slow script breaks a deadline. Bombadil records no
state until a navigation has finished loading, so it cannot see the page
while the script is pending. A trial with a 12 second delay ended without a
verdict.

The trace is not shrunk on purpose. A shrunk one dropped the waits, and then
its replay finished before the 8 seconds were over and found nothing.
