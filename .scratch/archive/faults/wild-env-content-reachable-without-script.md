# Authored content stays hidden for good when the script never arrives

- **Property:** `wild-env-content-reachable-without-script` -- text and controls authored inside the element can be seen and focused when the component script fails or scripting is off
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, the content is unreachable for the whole visit, but ADR-006 accepts hiding the element until it is defined
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-env.test.ts`
- **Test id:** `wild-env-content-reachable-without-script`

## Repro

```sh
CHAOS_REPRO='wild-env-content-reachable-without-script=AAMAAAAACgEAAAAAAQEEAQAAADAAAAA=' node --test test/chaos/wild-env.test.ts
```

## Hegel blob

`AAMAAAAACgEAAAAAAQEEAQAAADAAAAA=`

Trace: `.scratch/faults/traces/wild-env-content-reachable-without-script.hegel.txt`

## Minimal counterexample

```js
const kind_1 = "server-error";
const stylesheet_1 = true;
const text_1 = "0";
```

## Observed

With the component stylesheet linked and the script undeliverable, the authored paragraph is not visible and Tab does not reach the authored `<textarea>`. Both work in the `<div>`. Without the stylesheet both also work in `<md-input>`.

```text
Error: reachable: {"div":{"shown":true,"typable":true},"md-input":{"shown":false,"typable":false}}
```

## Expected

The same reach as in a plain element. ADR-006 names "if JS never runs, the element stays hidden forever" as the failure mode of `:defined`, and adds a timeout and a `<noscript>` block against it, but both only reveal `html`. The ADR also chooses `display: none` for "something that may never appear", and the catalog reads that as intended. Treat this as a question about the contract, not as a certain bug.

## Cause

`md-input:not(:defined) { display: none; }` in `src/index.css:4-6` has no fallback. Only the script can end that state.

## Fault injection

Script: `.scratch/faults/inject/wild-env-content-reachable-without-script.ts`. It exits 1 when the
fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```sh
node .scratch/faults/inject/wild-env-content-reachable-without-script.ts
```

```ts
/**
 * Drops the connection for the component script on a page that links
 * the component stylesheet, then looks for the authored content.
 *
 * Run: node .scratch/faults/inject/wild-env-content-reachable-without-script.ts
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
const seen:Record<string, unknown> = {}
try {
    const context = await newContext(browser)
    for (const tag of ['div', 'md-input']) {
        const scope = server.scope()
        const page = await context.newPage()
        scope.route('/sut.js', { fault: 'reset' })
        await page.goto(scope.route('/index.html', {
            body: doc({
                head: '<link rel="stylesheet" href="/sut.css">',
                body: `<${tag}><p>text</p><textarea></textarea></${tag}>` +
                    '<script type="module" src="./sut.js"></script>'
            })
        }))
        await page.keyboard.press('Tab')
        seen[tag] = {
            shown: await page.locator('p').isVisible(),
            typable: await page.locator('textarea:focus').count() > 0
        }
        await page.close()
        scope.dispose()
    }
} finally {
    await browser.close()
    await server.close()
}

console.log(seen)
const broken = JSON.stringify(seen.div) !== JSON.stringify(seen['md-input'])
console.log(broken ? 'REPRODUCED' : 'not reproduced')
process.exitCode = broken ? 1 : 0
```

## Notes

Raised by the reviewer agent. The README's `<noscript>` example does not help, because it only overrides `html.reduce-fouce`. Question for the owner: should the component's own rule have a way out, or should the README tell consumers to add one?
