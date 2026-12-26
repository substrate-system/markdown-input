# After a render blocked by Trusted Types, `example` overwrites authored text

- **Property:** `renders-under-trusted-types` -- narrowed as in the evidence file: when a policy blocks rendering, the authored content survives.
- **Catalog status:** not in catalog (the evidence file records that authored content survives, without a later `example` change)
- **Kind:** chaos
- **Severity:** Medium, authored text is lost, but the host has to block rendering first
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env.test.ts`
- **Test id:** `renders-under-trusted-types-content-survives`

## Repro

```sh
CHAOS_REPRO='renders-under-trusted-types-content-survives=AXic42BgYGBkZOBiBNEsDCASiQ8iDcBiAAX8AGA=' node --test test/chaos/host-env.test.ts
```

## Hegel blob

`AXic42BgYGBkZOBiBNEsDCASiQ8iDcBiAAX8AGA=`

Trace: `.scratch/faults/traces/renders-under-trusted-types-content-survives.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ tag: "p", text: "" }];
const values_1 = ["0"];
```

## Observed

The connect fails and leaves the authored children in place. A later change
of `example` then replaces the text of the first authored `<p>` with the
new value.

## Expected

Content that the component never rendered stays as the author wrote it.
The change handler has the check "not rendered yet" for exactly this
state.

## Cause

`handleChange_example` takes the first `<p>` inside the element as its own
(`src/index.ts:95`). Finding one is not evidence that the component
rendered, because an authored `<p>` matches as well.

## Fault injection

`.scratch/faults/inject/renders-under-trusted-types--authored-paragraph-overwritten.ts` exits 1 when the fault reproduces, 0 when it
does not, and 2 when the script itself fails.

```sh
node .scratch/faults/inject/renders-under-trusted-types--authored-paragraph-overwritten.ts
```

```ts
import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a response header that enforces Trusted Types, so the first
// render fails, and then an ordinary change of `example`.
const server = await ChaosServer.start()
const browser = await launch()
try {
    server.route('/tt.html', {
        headers: {
            'content-security-policy': "require-trusted-types-for 'script'"
        },
        body: doc({
            head: '<script type="module" src="/sut.js"></script>',
            body: '<md-input><p>authored text</p></md-input>'
        })
    })
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/tt.html'))
    const seen = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        const el = document.querySelector('md-input')!
        const before = el.innerHTML
        el.setAttribute('example', 'new value')
        return { before, after: el.innerHTML }
    })
    console.log(seen)
    process.exitCode = seen.before === seen.after ? 0 : 1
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

- `authored-content-conserved--paragraph.md` (agent `rerender`) reports the
  same lookup hitting authored content before the first connect. One
  change could cover both.
- Any failure in `render` leads here, Trusted Types is just one that
  occurs in practice.
