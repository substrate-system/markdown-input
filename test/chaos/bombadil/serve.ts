import { build } from 'esbuild'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ChaosServer, REPO_ROOT } from '../harness/index.ts'
import type { Reply } from '../harness/index.ts'

/**
 * Pages for the Bombadil specifications, on top of the chaos server.
 *
 * - `/example/`: the example page as shipped, script delivered whole.
 * - `/example-late/`: the same page, script head held for 3 seconds.
 * - `/example-lost/`: the same page, connection reset for the script.
 * - `/ops.html`: host operations behind buttons, see `ops.html`.
 *
 * As a command it serves the pages for as long as another command
 * runs, and exits with that command's status:
 *
 *     node test/chaos/bombadil/serve.ts [--port 4173] -- <command>
 *
 * Without a command it serves until it is interrupted.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url))
const JS = 'text/javascript; charset=utf-8'

/**
 * Bombadil records no state until a navigation has finished loading,
 * module script included. It therefore cannot see how long a page
 * stays hidden while its script is pending, and a longer delay would
 * only spend the time limit. This checks that a late script still
 * reveals the page, not that it does so by a deadline.
 */
const LATE_MS = 3_000

/**
 * Bundle `example/index.ts` in memory. The stylesheet import is
 * applied by script, as the dev server does.
 */
async function buildExample ():Promise<string> {
    const result = await build({
        entryPoints: [path.join(REPO_ROOT, 'example/index.ts')],
        bundle: true,
        write: false,
        outdir: path.join(REPO_ROOT, 'never-written'),
        format: 'esm',
        platform: 'browser',
        target: 'es2022',
        absWorkingDir: REPO_ROOT,
        tsconfig: path.join(REPO_ROOT, 'tsconfig.json'),
        logLevel: 'silent'
    })
    const text = (ext:string) => result.outputFiles
        .find(file => file.path.endsWith(ext))?.text ?? ''
    return 'document.head.append(Object.assign(' +
        'document.createElement("style"), { textContent: ' +
        JSON.stringify(text('.css')) + ' }));\n' + text('.js')
}

export async function startPages ():Promise<ChaosServer> {
    const [html, script, ops] = await Promise.all([
        readFile(path.join(REPO_ROOT, 'example/index.html')),
        buildExample(),
        readFile(path.join(HERE, 'ops.html'))
    ])
    const server = await ChaosServer.start()
    const deliveries:Record<string, Reply> = {
        example: {},
        'example-late': { before: LATE_MS },
        'example-lost': { fault: 'reset' }
    }
    for (const [name, delivery] of Object.entries(deliveries)) {
        server.route(`/${name}/`, { body: html })
        server.route(`/${name}/index.ts`, {
            type: JS,
            body: script,
            ...delivery
        })
    }
    server.route('/ops.html', { body: ops })
    server.route('/favicon.ico', { status: 204 })
    return server
}

/**
 * Make the server reachable on a fixed port too. `ChaosServer` picks a
 * free port, and a repro command needs one that can be written down.
 */
function relay (server:ChaosServer, port:number):Promise<net.Server> {
    const target = Number(new URL(server.origin).port)
    const front = net.createServer(client => {
        const upstream = net.connect(target, '127.0.0.1')
        client.on('error', () => upstream.destroy())
        upstream.on('error', () => client.destroy())
        client.on('close', () => upstream.destroy())
        upstream.on('close', () => client.destroy())
        client.pipe(upstream).pipe(client)
    })
    return new Promise((resolve, reject) => {
        front.once('error', reject)
        front.listen(port, '127.0.0.1', () => resolve(front))
    })
}

async function main (argv:string[]) {
    const cut = argv.indexOf('--')
    const own = cut < 0 ? argv : argv.slice(0, cut)
    const command = cut < 0 ? [] : argv.slice(cut + 1)
    const at = own.indexOf('--port')
    const port = at < 0 ? 4173 : Number(own[at + 1])

    const server = await startPages()
    const front = await relay(server, port)
    const stop = async () => {
        front.close()
        await server.close()
    }
    if (!command.length) {
        console.log(`serving on http://127.0.0.1:${port}/ops.html`)
        process.once('SIGINT', stop)
        process.once('SIGTERM', stop)
        return
    }
    const child = spawn(command[0], command.slice(1), { stdio: 'inherit' })
    process.once('SIGINT', () => child.kill('SIGINT'))
    process.once('SIGTERM', () => child.kill('SIGTERM'))
    process.exitCode = await new Promise<number>((resolve, reject) => {
        child.once('error', reject)
        child.once('exit', code => resolve(code ?? 1))
    }).finally(stop)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    await main(process.argv.slice(2))
}
