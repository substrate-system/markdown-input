# A property named `value` on `Object.prototype` stops the definition

- **Property:** `wild-dom-polluted-prototype` -- an enumerable property on `Object.prototype` does not stop the element from being defined.
- **Catalog status:** not in catalog
- **Kind:** chaos
- **Severity:** Low, the page is already polluted, though one such key disables every instance
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/wild-dom-fresh.test.ts`
- **Test id:** `wild-dom-polluted-prototype`

## Repro

```sh
CHAOS_REPRO='wild-dom-polluted-prototype=AAIAAAAACgEAAAACAAoBAAAAAA==' node --test test/chaos/wild-dom-fresh.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAACAAoBAAAAAA==`

Trace: `.scratch/faults/traces/wild-dom-polluted-prototype.hegel.txt`

## Minimal counterexample

```
const key_1 = "value";
const value_1 = 1;
```

## Observed

With `Object.prototype.value = 1` the module throws "Invalid property descriptor" and `md-input` is never defined. `writable`, `get` and `set` do the same.

## Expected

Ordinary expectation: a leftover property from another script does not disable the component.

## Cause

Property descriptors written as object literals inherit those keys. `value` and `writable` clash with the accessor descriptor in `define` of `@substrate-system/web-component` (`dist/index.js`, the loop over `strAttrs`). `get` and `set` break the `__name` helper that esbuild adds for `--keep-names`, before any component code runs.

## Fault injection

A host script adds one property to `Object.prototype` before the component loads.

Script: `.scratch/faults/inject/wild-dom-polluted-prototype.ts`. Run it with `node .scratch/faults/inject/wild-dom-polluted-prototype.ts`. It exits 1 when the fault reproduces.

```ts
import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * A host script leaves one enumerable property on `Object.prototype`
 * before the component loads.
 *
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
const cases = [
    ['control', ''],
    ...['value', 'get', 'set', 'writable'].map(prop => {
        return [prop, `Object.prototype.${prop} = 1`]
    })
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

Other keys tried have no effect (`wild-dom-polluted-prototype-others`). Any library built with `--keep-names` shares the `get` and `set` case.
