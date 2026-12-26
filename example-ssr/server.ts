/**
 * Serve a page that is rendered here and hydrated in the browser. Run it
 * with `npm run start:ssr`, which builds the package first. `PORT` sets
 * the port, and 0 picks a free one.
 */
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { page } from './page.ts'

const HOST = '127.0.0.1'
const PORT = Number(process.env.PORT ?? 8889)

const [client, css] = await Promise.all([
    bundleClient(),
    readFile(new URL('../dist/index.css', import.meta.url), 'utf8')
])

const routes = new Map([
    ['/', { type: 'text/html', body: page() }],
    ['/client.js', { type: 'text/javascript', body: client }],
    ['/index.css', { type: 'text/css', body: css }]
])

const server = createServer((req, res) => {
    const route = routes.get((req.url ?? '/').split('?')[0])
    if (!route) {
        res.writeHead(404, { 'content-type': 'text/plain' })
        res.end('Not found')
        return
    }
    res.writeHead(200, { 'content-type': `${route.type}; charset=utf-8` })
    res.end(route.body)
})

server.listen(PORT, HOST, () => {
    const { port } = server.address() as AddressInfo
    console.log(`Listening on http://${HOST}:${port}`)
})

async function bundleClient ():Promise<string> {
    const { outputFiles } = await build({
        entryPoints: [fileURLToPath(new URL('client.ts', import.meta.url))],
        bundle: true,
        write: false,
        format: 'esm',
        conditions: ['hydrate']
    })
    return outputFiles[0].text
}
