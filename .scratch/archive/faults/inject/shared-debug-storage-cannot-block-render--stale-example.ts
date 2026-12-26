import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: `DEBUG` becomes an invalid pattern after the element has
// rendered, and then `example` changes.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        const el = document.createElement('md-input')
        el.setAttribute('example', 'before')
        document.body.append(el)
        localStorage.setItem('DEBUG', '(')
        el.setAttribute('example', 'after')
        return {
            attribute: el.getAttribute('example'),
            shown: el.querySelector('p')!.textContent,
            errors: (window as any).__chaos.errors
        }
    })
    console.log(seen)
    process.exitCode = seen.shown === seen.attribute ? 0 : 1
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
