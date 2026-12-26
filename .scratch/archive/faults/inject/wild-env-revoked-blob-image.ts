/**
 * Delays the component script until the page has shown an image from
 * an object URL and revoked the URL.
 *
 * Run: node .scratch/faults/inject/wild-env-revoked-blob-image.ts
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
import {
    buildSut,
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

const server = await ChaosServer.start()
const browser = await launch()
const seen:Record<string, unknown> = {}
try {
    const context = await newContext(browser)
    for (const tag of ['div', 'md-input']) {
        const scope = server.scope()
        const page = await context.newPage()
        // The component script waits at a gate until the test opens it.
        scope.route('/sut.js', {
            type: 'text/javascript',
            body: await buildSut(),
            before: 'script'
        })
        await page.goto(scope.route('/index.html', {
            body: doc({
                body: `<${tag}>` +
                    '<img id="spot">' +
                    `</${tag}>` +
                    '<i id="end"></i>' +
                    '<script type="module" async src="./sut.js"></script>'
            })
        }), { waitUntil: 'commit' })
        await page.waitForSelector('#end', { state: 'attached' })

        await page.evaluate(async () => {
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" ' +
                'width="10" height="10"/>'
            const url = URL.createObjectURL(
                new Blob([svg], { type: 'image/svg+xml' })
            )
            const img = document.getElementById('spot') as HTMLImageElement
            img.src = url
            await img.decode()
            URL.revokeObjectURL(url)
        })
        scope.gate('script').open()
        await page.evaluate(() => customElements.whenDefined('md-input'))
        await page.waitForLoadState('load')
        seen[tag] = await page.evaluate(() => {
            const img = document.getElementById('spot') as HTMLImageElement
            return img.naturalWidth
        })
        await page.close()
        scope.dispose()
    }
} finally {
    await browser.close()
    await server.close()
}

console.log(seen)
const broken = JSON.stringify(seen.div) !== JSON.stringify(seen['md-input'])
console.log(broken ? 'REPRODUCED' : 'not reproduced')
process.exitCode = broken ? 1 : 0
