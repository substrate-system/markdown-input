import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: another script on the origin stored a `DEBUG` value that is
// not a valid pattern.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/blank.html'))
    await page.evaluate(() => localStorage.setItem('DEBUG', 'app:['))
    await page.goto(server.url('/defined.html'))
    const seen = await page.evaluate(() => {
        const el = document.createElement('md-input')
        document.body.append(el)
        const chaos = (window as any).__chaos
        return { rendered: chaos.rendered(el), errors: chaos.errors }
    })
    console.log(seen)
    process.exitCode = seen.rendered ? 0 : 1
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
