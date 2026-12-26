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
