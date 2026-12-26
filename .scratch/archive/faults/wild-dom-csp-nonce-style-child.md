# A `<style nonce>` child is blocked after the first render

- **Property:** `wild-dom-csp-nonce-style-child` -- a `<style>` child that carries the right nonce still applies after the first render.
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, needs a nonce policy and a `<style>` child
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-csp-nonce-style-child`

## Repro

```sh
CHAOS_REPRO='wild-dom-csp-nonce-style-child=AAEAAAAACgEAAAAB' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAB`

Trace: `.scratch/faults/traces/wild-dom-csp-nonce-style-child.hegel.txt`

## Minimal counterexample

```
const style_1 = "nonce";
```

## Observed

The `<style nonce="n1">` child applies until the component loads. Then its rules stop applying, and the page reports a violation of `style-src-elem`. The twin in a `<div>` keeps its rules.

## Expected

Ordinary expectation: content the policy allows is still allowed after the component loads.

## Cause

`src/index.ts:53-55` captures each child as `outerHTML`, and `src/index.ts:102-107` parses those strings back with `innerHTML`. Browsers hide the nonce by emptying the attribute once the element is connected, so `outerHTML` holds `nonce=""` and the new `<style>` has no valid nonce.

## Fault injection

The page is served with `Content-Security-Policy: style-src 'self' 'nonce-n1'`.

Script: `.scratch/faults/inject/wild-dom-csp-nonce-style-child.ts`. Run it with `node .scratch/faults/inject/wild-dom-csp-nonce-style-child.ts`. It exits 1 when the fault reproduces.

```ts
import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * The page is served with a `style-src` policy that carries a nonce,
 * and the authored children include a `<style>` with that nonce.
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
    const kid = (host:string) => '<i class="kid">kid</i>' +
        `<style nonce="n1">#${host} .kid {
            height: 55px; display: block }</style>`
    const body = `<div id="twin">${kid('twin')}</div>` +
        `<md-input id="sut">${kid('sut')}</md-input>` +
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

A fix that keeps `outerHTML` would have to carry the nonce property over. Moving the nodes avoids the question.
