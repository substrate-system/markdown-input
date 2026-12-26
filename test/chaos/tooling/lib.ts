import http from 'node:http'
import net from 'node:net'
import type { AddressInfo } from 'node:net'
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    symlinkSync,
    writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { chromium } from 'playwright'
import { copyRepo, npm } from '../package/lib.ts'
import type { Ran, RepoCopy } from '../package/lib.ts'

/**
 * Runs the project's own test command, `npm test`, in a copy of the
 * repo, with a browser suite or component sources chosen by the caller.
 * The installed `tapout` runs unmodified.
 */

/** The last step of `npm test`, which gets the arguments given to it. */
const LAST_STEP = 'test:hydrate'
const LAST_SUITE = 'test/hydrate.ts'

/** The suites of the steps before the last one. */
const EARLIER_SUITES = [
    'test/ssr.ts',
    'test/dist.ts',
    'test/index.ts',
    'test/generic.ts'
]

const PASSING_SUITE = `
import { test } from '@substrate-system/tapzero'
test('stand-in', t => { t.ok(true, 'fine') })
`

/** A run is over well before this, unless something is stuck. */
export const RUN_LIMIT_MS = 240_000

/**
 * A browser cache for the Playwright inside `tapout`. When the build it
 * asks for is not installed, the newest cached one stands in under the
 * expected name. With `debugPort` the browser is started through a
 * wrapper that also opens a DevTools port.
 */
function browserCache (base:string, debugPort?:number):string {
    const require = createRequire(import.meta.url)
    const core = path.dirname(require.resolve('playwright-core/package.json'))
    const { browsers } = JSON.parse(
        readFileSync(path.join(core, 'browsers.json'), 'utf8')
    ) as { browsers:{ name:string, revision:string }[] }
    const wanted = browsers.find(b => b.name === 'chromium-headless-shell')!
    const stem = 'chromium_headless_shell-'

    const parts = chromium.executablePath().split(path.sep)
    const at = parts.findIndex(part => /^chromium-\d+$/.test(part))
    const cache = parts.slice(0, at).join(path.sep)
    const newest = readdirSync(cache)
        .filter(name => name.startsWith(stem))
        .sort((a, b) => {
            return Number(b.slice(stem.length)) - Number(a.slice(stem.length))
        })[0]
    const exact = path.join(cache, stem + wanted.revision)
    const build = existsSync(exact) ? exact : path.join(cache, newest)

    const dir = path.join(base, debugPort ? 'browsers-debug' : 'browsers')
    const to = path.join(dir, stem + wanted.revision)
    if (!debugPort) {
        mkdirSync(dir, { recursive: true })
        if (!existsSync(to)) symlinkSync(build, to)
        return dir
    }
    for (const name of readdirSync(build)) {
        const real = path.join(build, name, 'chrome-headless-shell')
        if (!existsSync(real)) continue
        mkdirSync(path.join(to, name), { recursive: true })
        const wrapper = path.join(to, name, 'chrome-headless-shell')
        writeFileSync(wrapper, '#!/bin/sh\nexec ' +
            `'${real}' --remote-debugging-port=${debugPort} "$@"\n`)
        chmodSync(wrapper, 0o755)
    }
    writeFileSync(path.join(to, 'INSTALLATION_COMPLETE'), '')
    return dir
}

export interface Tap extends Ran {
    /** `N` of the `1..N` line, or null when no plan was printed. */
    plan:number|null;
    ok:number;
    notOk:number;
}

export function parseTap ({ code, out }:Ran):Tap {
    const lines = out.split('\n')
    const plan = lines.map(line => /^1\.\.(\d+)$/.exec(line)?.[1])
        .find(n => n !== undefined)
    return {
        code,
        out,
        plan: plan === undefined ? null : Number(plan),
        ok: lines.filter(line => /^ok \d+/.test(line)).length,
        notOk: lines.filter(line => /^not ok \d+/.test(line)).length
    }
}

/**
 * The output from the line on where npm announces a step of `npm test`,
 * or null when the run never got to that step.
 */
export function outputFrom (step:string, out:string):string|null {
    // npm's versions differ in how they announce a script
    const header = new RegExp(`^(?:>|npm notice run) \\S+ ${step}$`, 'm')
    const at = out.search(header)
    return at < 0 ? null : out.slice(at)
}

interface RunOptions {
    files?:Record<string, string>;
    args?:string[];
    debugPort?:number;
}

export class Project {
    readonly repo:RepoCopy
    /** The files the last run replaced, with their own content. */
    #replaced = new Map<string, string>()
    /** Settles when the last run asked for is over. */
    #last:Promise<unknown> = Promise.resolve()

    constructor () {
        this.repo = copyRepo('tooling')
    }

    /** A file as it is in the repo, whatever the last run replaced. */
    read (file:string):string {
        return this.#replaced.get(file) ??
            readFileSync(path.join(this.repo.dir, file), 'utf8')
    }

    #replace (files:Record<string, string>) {
        const { dir } = this.repo
        for (const [file, content] of this.#replaced) {
            writeFileSync(path.join(dir, file), content)
        }
        this.#replaced.clear()
        for (const [file, content] of Object.entries(files)) {
            this.#replaced.set(file, this.read(file))
            writeFileSync(path.join(dir, file), content)
        }
    }

    /**
     * Run `npm test`. `files` maps paths in the repo to the content they
     * have for this run only. Every run writes into the one copy, so a
     * run starts when the one asked for before it is over.
     */
    run (opts:RunOptions = {}):Promise<Ran> {
        const ran = this.#last.then(() => this.#runNow(opts))
        this.#last = ran.catch(() => {})
        return ran
    }

    async #runNow (opts:RunOptions):Promise<Ran> {
        this.#replace(opts.files ?? {})
        const args = opts.args?.length ? ['--', ...opts.args] : []
        const ran = await npm(this.repo, ['test', ...args], {
            PLAYWRIGHT_BROWSERS_PATH: browserCache(
                this.repo.base,
                opts.debugPort
            )
        }, RUN_LIMIT_MS)
        // A killed run says nothing about the exit code of `npm test`.
        if (ran.code === null) {
            throw new Error('inconclusive: npm test was killed:\n' + ran.out)
        }
        return ran
    }

    /**
     * Run `npm test` with a browser suite of the caller's. It takes the
     * place of the last step's suite, since only that step gets `args`.
     * The other suites are replaced by one that passes, so the exit code
     * is the verdict on `suite`. The result holds the last step's output.
     */
    async runSuite (suite:string, opts:{
        args?:string[];
        debugPort?:number;
    } = {}):Promise<Tap> {
        const earlier = EARLIER_SUITES.map(file => [file, PASSING_SUITE])
        const { code, out } = await this.run({
            ...opts,
            files: { ...Object.fromEntries(earlier), [LAST_SUITE]: suite }
        })
        const own = outputFrom(LAST_STEP, out)
        if (own === null) {
            throw new Error('test bug: the suite never ran:\n' + out)
        }
        return parseTap({ code, out: own })
    }
}

/** A run that exits 0 has a plan, met by a nonzero number of oks. */
export function judgeGreen (tap:Tap) {
    const { code, plan, ok, notOk } = tap
    if (code === 0 && !(plan === ok && ok > 0 && notOk === 0)) {
        throw new Error('npm test exited 0 with ' +
            (plan === null ? 'no plan' : `plan 1..${plan}`) +
            `, ${ok} ok, ${notOk} not ok:\n` + tap.out.trim())
    }
}

async function freePort ():Promise<number> {
    const probe = net.createServer()
    await new Promise<void>(resolve => {
        probe.listen(0, '127.0.0.1', resolve)
    })
    const { port } = probe.address() as AddressInfo
    await new Promise(resolve => probe.close(resolve))
    return port
}

/**
 * One failing test whose body is plain computation, about 200 ms of it,
 * in small steps. Once the page is loaded the CPU is slowed `rate`
 * times over the DevTools protocol, and the computation starts only
 * after that, so the slowdown is the one thing that differs.
 */
export async function runThrottled (
    project:Project,
    rate:number
):Promise<Tap> {
    const debugPort = await freePort()
    let socket:WebSocket|undefined

    const throttle = async () => {
        const list = `http://127.0.0.1:${debugPort}/json/list`
        const targets = await (await fetch(list)).json() as any[]
        const target = targets.find(t => {
            return t.type === 'page' && t.url.startsWith('http://localhost')
        })
        socket = new WebSocket(target.webSocketDebuggerUrl)
        await new Promise((resolve, reject) => {
            socket!.onopen = resolve
            socket!.onerror = reject
        })
        const answered = new Promise(resolve => {
            socket!.onmessage = resolve
        })
        socket.send(JSON.stringify({
            id: 1,
            method: 'Emulation.setCPUThrottlingRate',
            params: { rate }
        }))
        await answered
    }

    const gate = http.createServer((_req, res) => {
        throttle().then(() => 200, () => 500).then(status => {
            res.writeHead(status, { 'access-control-allow-origin': '*' })
            res.end()
        })
    })
    await new Promise<void>(resolve => {
        gate.listen(0, '127.0.0.1', resolve)
    })
    const { port } = gate.address() as AddressInfo

    try {
        return await project.runSuite(`
import { test } from '@substrate-system/tapzero'

function work (n:number) {
    let x = 0
    for (let i = 0; i < n; i++) x += Math.sqrt(i)
    return x
}

test('slow', async t => {
    // How much work takes 10 ms at full speed.
    let n = 1000
    for (let took = 0; took < 10; n *= 2) {
        const start = performance.now()
        work(n)
        took = performance.now() - start
    }
    const res = await fetch('http://127.0.0.1:${port}/')
    if (!res.ok) throw new Error('could not throttle')
    console.log('# throttled')
    for (let i = 0; i < 20; i++) {
        work(n / 2)
        await new Promise(resolve => setTimeout(resolve))
    }
    t.ok(false, 'the component is broken')
})
`, { debugPort })
    } finally {
        socket?.close()
        gate.closeAllConnections()
        await new Promise(resolve => gate.close(resolve))
    }
}
