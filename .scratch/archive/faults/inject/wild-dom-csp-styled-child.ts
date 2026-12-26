import {
    ChaosServer,
    doc,
    launch,
    newContext
} from '../../../test/chaos/harness/index.ts'

/**
 * The page is served with a `style-src` policy. A host script styles a
 * child through CSSOM, which the policy allows, before the upgrade.
 *
 * Exits 1 when the fault reproduces, 0 when it does not.
 */
const server = await ChaosServer.start()
const browser = await launch()
let bad = false
try {
    const context = await newContext(browser)
    const page = await context.newPage()
    const scope = server.scope()
    const kid = (_host:string) => '<i class="kid">kid</i>'
    const body = `<div id="twin">${kid('twin')}</div>` +
        `<md-input id="sut">${kid('sut')}</md-input>` +
        `<script>for (const el of document.querySelectorAll('.kid')) {
            el.style.height = '55px'
            el.style.display = 'block'
        }</script>` +
        '<script type="module" src="/sut.js"></script>'
    await page.goto(scope.route('/index.html', {
        headers: {
            'content-security-policy': "style-src 'self' 'nonce-n1'"
        },
        body: doc({ body })
    }))
    const seen = await page.evaluate(() => ({
        styled: Array.from(document.querySelectorAll('.kid'))
            .map(el => el.getBoundingClientRect().height > 50),
        errors: window.__chaos.errors
    }))
    console.log('[div twin, md-input] styled:', seen.styled)
    console.log('errors:', JSON.stringify(seen.errors))
    bad = seen.styled[0] && !seen.styled[1]
} finally {
    await browser.close()
    await server.close()
}
console.log(bad ? 'FAULT REPRODUCED' : 'no fault')
process.exitCode = bad ? 1 : 0
