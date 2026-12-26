# A property set while the script is loading is lost, and so are later ones

- **Property:** `property-write-survives-upgrade` -- a value written to `el.example` at any time ends up as the `example` attribute after upgrade, and the two stay equal
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** High, a slow script leaves the element ignoring later writes
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization.test.ts`
- **Test id:** `property-write-survives-upgrade-held-script`

## Repro

```sh
CHAOS_REPRO='property-write-survives-upgrade-held-script=AXicY2NgYGBkZOBiZAABCMUIhgACQAAi' node --test test/chaos/serialization.test.ts
```

## Hegel blob

`AXicY2NgYGBkZOBiZAABCMUIhgACQAAi`

Trace: `.scratch/faults/traces/property-write-survives-upgrade-held-script.hegel.txt`

## Minimal counterexample

```ts
const early_1 = [{ via: "property", value: { t: "string", v: "" } }];
const late_1 = [];
```

## Observed

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected

  {
+   attr: null,
-   attr: '',
    prop: ''
  }
```

The inject script goes on from there. `setAttribute('example', 'attr')` shows
`attr` while `el.example` stays `early`. `el.example = 'later'` changes neither the
attribute nor the text. A move then shows `later` while the attribute says `attr`.

## Expected

The attribute holds the written value once the element is upgraded (ADR-004, as
in `property-write-survives-upgrade.md`).

## Cause

Same mechanism as `property-write-survives-upgrade.md`: an own property hides the
prototype accessor. `render` reads that stale property (`src/index.ts:103`), so a
move brings the old value back.

## Fault injection

Script: `.scratch/faults/inject/property-write-survives-upgrade--held-script.ts`. It holds the script response at a gate, assigns
`el.example`, then lets the script through. It exits 1 when the fault reproduces.

```sh
node .scratch/faults/inject/property-write-survives-upgrade--held-script.ts
```

```ts
import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * Fault: the component script is held back while a host assigns
 * `el.example`. The server parks the response at a gate, the driver
 * makes the assignment, then the script is let through.
 *
 * Exit 1 when the write is lost, 0 when it reaches the attribute.
 */

const server = await ChaosServer.start()
const browser = await launch()
let lost = false
try {
    const context = await newContext(browser)
    const scope = server.scope()
    scope.route('/held.js', {
        type: 'text/javascript; charset=utf-8',
        body: '\n',
        before: 'go'
    })
    const url = scope.route('/index.html', {
        body: doc({
            head: '<script type="module">import "./held.js"; ' +
                'import "/sut.js"</script>',
            body: '<md-input></md-input>'
        })
    })
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'commit' })
    await scope.gate('go').arrived
    await page.waitForSelector('md-input', { state: 'attached' })

    const look = (label:string) => page.evaluate(label => {
        const el = document.querySelector('md-input') as any
        return {
            label,
            defined: !!customElements.get('md-input'),
            attribute: el.getAttribute('example'),
            property: el.example ?? null,
            shown: el.querySelector(':scope > div > p')?.textContent ?? null
        }
    }, label)

    await page.evaluate(() => {
        (document.querySelector('md-input') as any).example = 'early'
    })
    console.log(await look('assigned while the script is held'))

    scope.gate('go').open()
    await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
    })
    const upgraded = await look('script delivered, element upgraded')
    console.log(upgraded)
    lost = upgraded.attribute !== 'early'

    await page.evaluate(() => {
        document.querySelector('md-input')!.setAttribute('example', 'attr')
    })
    console.log(await look('then setAttribute("example", "attr")'))
    await page.evaluate(() => {
        (document.querySelector('md-input') as any).example = 'later'
    })
    console.log(await look('then el.example = "later"'))
    await page.evaluate(() => {
        document.body.append(document.querySelector('md-input')!)
    })
    console.log(await look('then the element is moved'))
    console.log(lost ? 'FAULT: the write never reached the attribute' :
        'ok: the write reached the attribute')
} finally {
    await browser.close()
    await server.close()
}
process.exitCode = lost ? 1 : 0
```

## Notes

Attribute writes in the same window are kept
(`property-write-survives-upgrade-held-attributes` passes). ADR-004 does not
mention writes before upgrade. Question for the owner: are they supported?
