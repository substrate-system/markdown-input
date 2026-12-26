import {
    ChaosServer, launch, newContext
} from '../../../test/chaos/harness/index.ts'

// Inject: a `DEBUG` value of 120 wildcards and a letter. Nothing
// throws, the connect just does not come back.
const LIMIT_MS = 10_000
const server = await ChaosServer.start()
const browser = await launch()
try {
    const page = await (await newContext(browser)).newPage()
    await page.goto(server.url('/defined.html'))
    const connect = (value:string) => page.evaluate(value => {
        localStorage.setItem('DEBUG', value)
        const start = performance.now()
        document.body.append(document.createElement('md-input'))
        return Math.round(performance.now() - start)
    }, value)
    for (const n of [1, 12, 24]) {
        console.log(`${n} wildcards: ${await connect('*'.repeat(n) + 'x')} ms`)
    }
    const stuck = connect('*'.repeat(120) + 'x')
    stuck.catch(() => {})
    let timer:NodeJS.Timeout|undefined
    const ms = await Promise.race([
        stuck,
        new Promise<null>(resolve => {
            timer = setTimeout(() => resolve(null), LIMIT_MS)
        })
    ])
    clearTimeout(timer)
    console.log(ms === null ?
        `120 wildcards: still running after ${LIMIT_MS} ms` :
        `120 wildcards: ${ms} ms`)
    process.exitCode = ms === null ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
