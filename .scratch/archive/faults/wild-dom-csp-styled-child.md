# Under a strict `style-src`, a child styled from script loses its styles

- **Property:** `wild-dom-csp-styled-child` -- the component causes no policy violation, and styles set in an allowed way still apply.
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, needs a `style-src` policy without `unsafe-inline`, which is common advice
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-csp-styled-child`

## Repro

```sh
CHAOS_REPRO='wild-dom-csp-styled-child=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAB`

Trace: `.scratch/faults/traces/wild-dom-csp-styled-child.hegel.txt`

## Minimal counterexample

```
const style_1 = "cssom";
```

## Observed

A child styled with `el.style.height = "55px"` loses the style at upgrade, and the page reports a violation of `style-src-attr`. The `<div>` twin keeps it.

## Expected

Ordinary expectation: the policy allows styling through CSSOM, so the child stays styled, and a component adds no violations of its own.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. The style comes back as a `style` attribute in parsed markup, which the policy blocks.

## Fault injection

The page is served with `Content-Security-Policy: style-src 'self' 'nonce-n1'`.

Script: `.scratch/faults/inject/wild-dom-csp-styled-child.ts`. Run it with `node .scratch/faults/inject/wild-dom-csp-styled-child.ts`. It exits 1 when the fault reproduces.

```ts
import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * The page is served with a `style-src` policy. A host script styles a
 * child through CSSOM, which the policy allows, before the upgrade.
 *
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
const server = await ChaosServer.start()
const browser = await launch()
let bad = false
try {
    const context = await newContext(browser)
    const page = await context.newPage()
    const scope = server.scope()
    const kid = (_host:string) => '<i class="kid">kid</i>'
    const body = `<div id="twin">${kid('twin')}</div>` +
        `<md-input id="sut">${kid('sut')}</md-input>` +
        `<script>for (const el of document.querySelectorAll('.kid')) {
            el.style.height = '55px'
            el.style.display = 'block'
        }</script>` +
        '<script type="module" src="/sut.js"></script>'
    await page.goto(scope.route('/index.html', {
        headers: {
            'content-security-policy': "style-src 'self' 'nonce-n1'"
        },
        body: doc({ body })
    }))
    const seen = await page.evaluate(() => ({
        styled: Array.from(document.querySelectorAll('.kid'))
            .map(el => el.getBoundingClientRect().height > 50),
        errors: window.__chaos.errors
    }))
    console.log('[div twin, md-input] styled:', seen.styled)
    console.log('errors:', JSON.stringify(seen.errors))
    bad = seen.styled[0] && !seen.styled[1]
} finally {
    await browser.close()
    await server.close()
}
console.log(bad ? 'FAULT REPRODUCED' : 'no fault')
process.exitCode = bad ? 1 : 0
```

## Notes

Trusted Types is a different policy, in `renders-under-trusted-types`. See also `wild-dom-csp-nonce-style-child`.
