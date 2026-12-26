# After a failed first render, recovery shows stale children

- **Property:** `failed-connect-recovery-keeps-current-content` -- after a connect that failed in `render`, a later connect that works shows the children present at that time.
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, content is lost but the host page must first refuse `innerHTML`
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-recovery.test.ts`
- **Test id:** `failed-connect-recovery-keeps-current-content`

## Repro

```sh
CHAOS_REPRO='failed-connect-recovery-keeps-current-content=AXicPYlBCgAACMIm3YL+/92ILD3oWAESKSY7cg+t47VPAwwhAFw=' node --test test/chaos/rerender-recovery.test.ts
```

## Hegel blob

`AXicPYlBCgAACMIm3YL+/92ILD3oWAESKSY7cg+t47VPAwwhAFw=`

Trace: `.scratch/faults/traces/failed-connect-recovery-keeps-current-content.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ kind: "element", tag: "span", note: null, kids: [] }];
const example_1 = null;
const from_1 = "detached";
const edits_1 = [{ op: "remove", at: 0 }];
const move_1 = "reappend";
```

## Observed

The first connect throws in `render` and leaves the authored children in
place. The host removes the only one. When the condition clears and the
element is appended again, the removed child is rendered. In the standalone
script the children are `edited, added` just before recovery, and the list
shows `original, to be removed`.

## Expected

The list shows the children the element has when it renders for the first
time. Nothing was ever rendered, so the host has no reason to think a
snapshot was taken.

## Cause

`connectedCallback` fills `#slotted` (`src/index.ts:52-56`) before
`super.connectedCallback()` (`src/index.ts:59`) runs `render`, and does not
undo it when `render` throws at `src/index.ts:102`. The next connect finds a
non-empty `#slotted`, skips the capture and renders the old strings over the
live children.

## Fault injection

Script: `.scratch/faults/inject/failed-connect-recovery-keeps-current-content.ts`

```sh
node .scratch/faults/inject/failed-connect-recovery-keeps-current-content.ts
```

It exits 1 when the fault reproduces. Set `CHAOS_BROWSER=webkit` for WebKit.

```ts
/**
 * Fault: the page enforces Trusted Types and has no `default` policy
 * when `<md-input>` first connects, so its `innerHTML` assignment
 * throws. The host edits the children, a `default` policy is
 * registered, and the element is appended again.
 *
 * Exits 1 when the current children are not what is shown, 0 when they
 * are, and 2 when the engine did not refuse the assignment.
 */
import {
    BROWSER_NAME,
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
let code = 2
try {
    const context = await newContext(browser)
    const page = await context.newPage()
    server.route('/strict.html', {
        headers: {
            'content-security-policy': "require-trusted-types-for 'script'"
        },
        body: doc({
            head: '<script type="module" src="/sut.js"></script>'
        })
    })
    await page.goto(server.url('/strict.html'))
    const seen = await page.evaluate(async () => {
        await customElements.whenDefined('md-input')
        const chaos = (window as any).__chaos
        const span = (text:string) => {
            const node = document.createElement('span')
            node.textContent = text
            return node
        }
        const texts = (nodes:Iterable<Element>) => {
            return Array.from(nodes, node => node.textContent!.trim())
        }

        const el = document.createElement('md-input')
        el.append(span('original'), span('to be removed'))
        document.body.append(el)
        const failed = !chaos.rendered(el)
        const errors = chaos.errors.map((e:any) => e.message)

        el.children[0].textContent = 'edited'
        el.children[1].remove()
        el.append(span('added'))
        const current = texts(el.children)

        ;(window as any).trustedTypes?.createPolicy('default', {
            createHTML: (html:string) => html
        })
        document.body.append(el)
        return {
            failed,
            errors,
            rendered: chaos.rendered(el),
            current,
            shown: texts(el.querySelectorAll(':scope > div > ul > li'))
        }
    })
    console.log(`browser: ${BROWSER_NAME}`)
    console.log(JSON.stringify(seen, null, 4))
    if (seen.failed && seen.rendered) {
        const same = JSON.stringify(seen.shown) ===
            JSON.stringify(seen.current)
        code = same ? 0 : 1
    }
} finally {
    await browser.close()
    await server.close()
}
process.exit(code)
```

## Notes

- The property runs on a page that enforces Trusted Types, with a `default`
  policy that refuses every string while a flag is set. The script
  registers the policy late instead. Both engines enforce it.
- `failed-connect-recovery-keeps-current-content--empty` passes: when there
  was nothing to capture, recovery shows what was added later.
- `failed-connect-recovery-keeps-current-content--storage` passes: a
  failure in `debug` (`src/index.ts:47`) comes before the capture.
- `host-env` owns whether the element renders under Trusted Types, and the
  `example` write that hits an authored `<p>` while the render is failed
  (`renders-under-trusted-types--authored-paragraph-overwritten`).
