# A wrapped `window.HTMLElement` silently stops the definition

- **Property:** `wild-dom-wrapped-globals` -- wrappers that behave like the globals they wrap do not stop the element from being defined.
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Medium, total failure with no error to find it by
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-wrapped-globals`

## Repro

```sh
CHAOS_REPRO='wild-dom-wrapped-globals=AAMAAAABAQAKAQAAAAEBAA==' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAMAAAABAQAKAQAAAAEBAA==`

Trace: `.scratch/faults/traces/wild-dom-wrapped-globals.hegel.txt`

## Minimal counterexample

```
const wrapped_1 = ["HTMLElement"];
```

## Observed

`customElements.get("md-input")` is undefined after the module ran, the element never renders, and no error is raised.

## Expected

Ordinary expectation: the element is defined, or the import says why it is not. The wrapper constructs, extends and shares the native prototype, so other custom elements keep working. ADR-002 accepts a silent skip only when the name is already taken.

## Cause

`isRegistered` in `@substrate-system/web-component` (`dist/util.js:4-6`) compares the `constructor` of a new element with `window.HTMLElement`. The wrapper shares the native prototype, whose `constructor` is still the native class, so every unregistered name looks registered.

## Fault injection

A host script replaces `window.HTMLElement` before the component loads.

Script: `.scratch/faults/inject/wild-dom-wrapped-globals.ts`. Run it with `node .scratch/faults/inject/wild-dom-wrapped-globals.ts`. It exits 1 when the fault reproduces.

```ts
import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * A host script wraps `window.HTMLElement` before the component loads.
 * The wrapper shares the native prototype and still constructs.
 *
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
const cases = [
    ['control', ''],
    ['wrapped', `
        const Native = window.HTMLElement
        window.HTMLElement = function HTMLElement () {
            return Reflect.construct(Native, [], new.target)
        }
        Object.setPrototypeOf(window.HTMLElement, Native)
        window.HTMLElement.prototype = Native.prototype`]
]

const server = await ChaosServer.start()
const browser = await launch()
let bad = false
try {
    const context = await newContext(browser)
    const page = await context.newPage()
    const scope = server.scope()
    for (const [name, script] of cases) {
        const url = scope.route(`/${name}.html`, {
            body: doc({
                head: `<script>${script}</script>`,
                body: '<md-input><b>kid</b></md-input>' +
                    '<script type="module" src="/sut.js"></script>'
            })
        })
        await page.goto(url)
        const seen = await page.evaluate(() => ({
            defined: !!customElements.get('md-input'),
            errors: window.__chaos.errors.map(err => err.message)
        }))
        console.log(name, JSON.stringify(seen))
        if (name !== 'control' && !seen.defined) bad = true
    }
} finally {
    await browser.close()
    await server.close()
}
console.log(bad ? 'FAULT REPRODUCED' : 'no fault')
process.exitCode = bad ? 1 : 0
```

## Notes

The cause is in the dependency. The adapter pattern that also resets `prototype.constructor` would avoid it. Which published polyfills leave it alone was not checked. Wrappers of `MutationObserver`, `customElements.define`, `innerHTML` and `createElement` are tolerated (`wild-dom-wrapped-globals-others`).
