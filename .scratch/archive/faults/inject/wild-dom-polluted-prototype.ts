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
