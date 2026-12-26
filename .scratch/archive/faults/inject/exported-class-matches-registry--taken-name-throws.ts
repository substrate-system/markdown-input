import {
    ChaosServer, doc, launch, newContext
} from '../../../test/chaos/harness/index.ts'
import { FOREIGN } from '../../../test/chaos/host-env/foreign.ts'
import type { Foreign } from '../../../test/chaos/host-env/foreign.ts'

// Inject: a classic script that takes the name `md-input` first.
const server = await ChaosServer.start()
const browser = await launch()
try {
    const context = await newContext(browser)
    let rejected = false
    for (const kind of Object.keys(FOREIGN) as Foreign[]) {
        server.route('/taken.html', {
            body: doc({ head: `<script>${FOREIGN[kind]}</script>` })
        })
        const page = await context.newPage()
        await page.goto(server.url('/taken.html'))
        const seen = await page.evaluate(async () => {
            const src = '/sut.js'
            const taken = !!customElements.get('md-input')
            try {
                await import(src)
                return { taken, outcome: 'import fulfilled' }
            } catch (err) {
                return { taken, outcome: 'import rejected: ' + err }
            }
        })
        console.log(kind, seen)
        rejected ||= seen.outcome !== 'import fulfilled'
        await page.close()
    }
    process.exitCode = rejected ? 1 : 0
} catch (err) {
    // Not a reproduction: the script itself failed.
    console.error(err)
    process.exitCode = 2
} finally {
    await browser.close()
    await server.close()
}
