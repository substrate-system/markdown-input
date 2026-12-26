# Nothing renders on a page that enforces Trusted Types

- **Property:** `renders-under-trusted-types` -- on a page enforcing Trusted Types, a connected `md-input` renders its template, throws nothing and causes no CSP violation.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, total failure, but only on hosts that enforce the policy
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env.test.ts`
- **Test id:** `renders-under-trusted-types`

## Repro

```sh
CHAOS_REPRO='renders-under-trusted-types=AAMAAAABAAAKAQAAAAABAA==' node --test test/chaos/host-env.test.ts
```

## Hegel blob

`AAMAAAABAAAKAQAAAAABAA==`

Trace: `.scratch/faults/traces/renders-under-trusted-types.hegel.txt`

## Minimal counterexample

```
const children_1 = [];
const example_1 = null;
const late_1 = false;
```

## Observed

With `content-security-policy: require-trusted-types-for 'script'`, both a
parsed element and one made by script are defined but unrendered. Each
connect gives an uncaught `TypeError` and a CSP violation. The same
document without the header renders with no errors.

## Expected

The same DOM as without the header, and no errors (catalog entry).

## Cause

`render` assigns a plain string to `this.innerHTML` (`src/index.ts:102`),
which is the sink that the policy blocks. The component creates no policy.
ADR-003 prescribes rendering this way, so a fix either adds a named policy
that hosts have to allow, or changes that ADR.

## Fault injection

`.scratch/faults/inject/renders-under-trusted-types.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/renders-under-trusted-types.ts
```

```ts
import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a response header that enforces Trusted Types.
const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/tt.html', {
        headers: {
            'content-security-policy': "require-trusted-types-for 'script'"
        },
        body: doc({
            head: '<script type="module" src="/sut.js"></script>',
            body: '<md-input><em>authored</em></md-input>'
        })
    })
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/tt.html'))
    const seen = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        // Violation events are queued as tasks.
        await new Promise(resolve => setTimeout(resolve, 0))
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

- A host with a default policy that passes HTML through works
  (`renders-under-trusted-types-default-policy` passes).
- WebKit 27.2 enforces Trusted Types too, so this is no longer only a
  Chromium concern.
- Related: `renders-under-trusted-types--authored-paragraph-overwritten.md`.
- Open question: are enforcing hosts a supported target?
