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
