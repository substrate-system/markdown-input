import http from 'node:http'
import type { AddressInfo, Socket } from 'node:net'
import { buildSut, readCss } from './sut.ts'

/**
 * A local HTTP server that decides how every byte is delivered.
 *
 * This is the fault injector for the delivery-timing properties. A
 * test describes a response as a `Reply`: where the body is split,
 * what each piece waits for, and how the response ends (complete,
 * truncated, reset, short, or hanging). Everything is served from
 * 127.0.0.1 with `cache-control: no-store`, so a reload always asks
 * the server again.
 */

/**
 * A pause is a number of milliseconds, or the name of a gate that the
 * test opens when it wants delivery to continue.
 */
export type Pause = number|string

/**
 * How a response ends when it does not end normally.
 *
 * - `reset`: the socket is destroyed after `faultAt` bytes. With
 *   `faultAt` 0 or absent no response head is sent at all.
 * - `truncate`: a well formed 200 whose body is only the first
 *   `faultAt` bytes. The browser sees a complete response.
 * - `short`: the head declares the full length, then the connection
 *   closes after `faultAt` bytes.
 * - `hang`: `faultAt` bytes are sent and the response never finishes.
 */
export type Fault = 'reset'|'truncate'|'short'|'hang'

export interface Reply {
    status?:number;
    type?:string;
    headers?:Record<string, string>;
    body?:string|Buffer;
    /** Waited for before the response head is sent. */
    before?:Pause;
    /** Byte offsets at which the body is cut into separate writes. */
    splitAt?:number[];
    /** `pause[i]` is waited for before piece `i + 1` is written. */
    pause?:Pause[];
    fault?:Fault;
    faultAt?:number;
}

export type Handler = (
    req:http.IncomingMessage,
    res:http.ServerResponse
)=>void|Promise<void>

/**
 * A point in a response where delivery stops until the test says go.
 * `arrived` settles when a response is parked at the gate, so a test
 * can run host operations at exactly that moment.
 */
export class Gate {
    arrived:Promise<void>
    opened:Promise<void>
    #arrive!:()=>void
    #open!:()=>void

    constructor () {
        this.arrived = new Promise(resolve => { this.#arrive = resolve })
        this.opened = new Promise(resolve => { this.#open = resolve })
    }

    open () {
        this.#open()
    }

    /** Called by the server when a response reaches the gate. */
    wait ():Promise<void> {
        this.#arrive()
        return this.opened
    }
}

const NO_STORE = { 'cache-control': 'no-store' }

function sleep (ms:number):Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Wrap fragments in a minimal HTML document.
 */
export function doc (parts:{ head?:string, body?:string } = {}):string {
    return '<!DOCTYPE html><html><head><meta charset="utf-8">' +
        (parts.head ?? '') + '</head><body>' + (parts.body ?? '') +
        '</body></html>'
}

/**
 * Routes and gates that belong to one test case. Paths are served
 * under a unique prefix, so cases never see each other's responses. A
 * path that the scope does not define falls through to the server's
 * shared routes, which lets a case replace `/sut.js` with a faulty
 * delivery while everything else is served normally.
 */
interface ScopeHost {
    origin:string;
    route (path:string, reply:Reply|Handler):void;
    gate (name:string):Gate;
    hits (path:string):number;
    disposePrefix (prefix:string):void;
}

export class Scope {
    readonly prefix:string
    readonly #server:ScopeHost

    constructor (server:ScopeHost, prefix:string) {
        this.#server = server
        this.prefix = prefix
    }

    /** Absolute URL of a path inside this scope. */
    url (path:string):string {
        return this.#server.origin + this.prefix + path
    }

    /** Define a response and return its absolute URL. */
    route (path:string, reply:Reply|Handler):string {
        this.#server.route(this.prefix + path, reply)
        return this.url(path)
    }

    gate (name:string):Gate {
        return this.#server.gate(this.prefix + '#' + name)
    }

    /** How many requests arrived for a path in this scope. */
    hits (path:string):number {
        return this.#server.hits(this.prefix + path)
    }

    /** Remove the routes, open the gates, drop hanging responses. */
    dispose () {
        this.#server.disposePrefix(this.prefix)
    }
}

export class ChaosServer implements ScopeHost {
    origin = ''
    #server:http.Server
    #routes = new Map<string, Reply|Handler>()
    #gates = new Map<string, Gate>()
    #hits = new Map<string, number>()
    #hanging = new Map<Socket, string>()
    #sockets = new Set<Socket>()
    #nextScope = 0

    constructor () {
        this.#server = http.createServer((req, res) => {
            this.#handle(req, res).catch(() => {
                req.socket.destroy()
            })
        })
        this.#server.on('connection', socket => {
            this.#sockets.add(socket)
            socket.on('close', () => {
                this.#sockets.delete(socket)
                this.#hanging.delete(socket)
            })
        })
    }

    /**
     * Start listening on a free port and register the shared routes:
     * `/sut.js` (the bundled component, an ES module), `/sut.min.js`,
     * `/sut.css`, `/blank.html` (no component) and `/defined.html`
     * (component loaded by a module script in the head).
     */
    static async start ():Promise<ChaosServer> {
        const server = new ChaosServer()
        await new Promise<void>(resolve => {
            server.#server.listen(0, '127.0.0.1', resolve)
        })
        const { port } = server.#server.address() as AddressInfo
        server.origin = `http://127.0.0.1:${port}`

        const js = 'text/javascript; charset=utf-8'
        server.route('/sut.js', { type: js, body: await buildSut() })
        server.route('/sut.min.js', {
            type: js,
            body: await buildSut({ minify: true })
        })
        server.route('/sut.css', {
            type: 'text/css; charset=utf-8',
            body: await readCss()
        })
        server.route('/blank.html', { body: doc() })
        server.route('/defined.html', {
            body: doc({
                head: '<script type="module" src="/sut.js"></script>'
            })
        })
        return server
    }

    url (path:string):string {
        return this.origin + path
    }

    route (path:string, reply:Reply|Handler) {
        this.#routes.set(path, reply)
    }

    gate (name:string):Gate {
        let gate = this.#gates.get(name)
        if (!gate) {
            gate = new Gate()
            this.#gates.set(name, gate)
        }
        return gate
    }

    hits (path:string):number {
        return this.#hits.get(path) ?? 0
    }

    /** A fresh namespace for one test case. */
    scope ():Scope {
        return new Scope(this, `/c/${this.#nextScope++}`)
    }

    disposePrefix (prefix:string) {
        for (const key of this.#routes.keys()) {
            if (key.startsWith(prefix + '/')) this.#routes.delete(key)
        }
        for (const [key, gate] of this.#gates) {
            if (key.startsWith(prefix + '#')) {
                gate.open()
                this.#gates.delete(key)
            }
        }
        for (const [socket, owner] of this.#hanging) {
            if (owner.startsWith(prefix + '/')) socket.destroy()
        }
    }

    async close () {
        for (const gate of this.#gates.values()) gate.open()
        for (const socket of this.#sockets) socket.destroy()
        await new Promise<void>(resolve => {
            this.#server.close(() => resolve())
        })
    }

    #lookup (pathname:string):Reply|Handler|undefined {
        const exact = this.#routes.get(pathname)
        if (exact) return exact
        const scoped = /^\/c\/\d+(\/.*)$/.exec(pathname)
        return scoped ? this.#routes.get(scoped[1]) : undefined
    }

    #pause (owner:string, pause:Pause|undefined):Promise<void> {
        if (pause === undefined) return Promise.resolve()
        if (typeof pause === 'number') return sleep(pause)
        const scoped = /^(\/c\/\d+)\//.exec(owner)
        const name = scoped ? scoped[1] + '#' + pause : pause
        return this.gate(name).wait()
    }

    async #handle (req:http.IncomingMessage, res:http.ServerResponse) {
        const pathname = new URL(req.url ?? '/', this.origin).pathname
        this.#hits.set(pathname, this.hits(pathname) + 1)

        const route = this.#lookup(pathname)
        if (!route) {
            res.writeHead(404, { ...NO_STORE, 'content-type': 'text/plain' })
            res.end('not found')
            return
        }
        if (typeof route === 'function') {
            await route(req, res)
            return
        }
        await this.#send(pathname, req, res, route)
    }

    async #send (
        owner:string,
        req:http.IncomingMessage,
        res:http.ServerResponse,
        reply:Reply
    ) {
        const body = Buffer.isBuffer(reply.body) ?
            reply.body :
            Buffer.from(reply.body ?? '', 'utf8')
        const faultAt = Math.max(0, Math.min(
            reply.faultAt ?? 0,
            body.length
        ))

        await this.#pause(owner, reply.before)
        if (req.socket.destroyed) return

        if (reply.fault === 'reset' && faultAt === 0) {
            req.socket.destroy()
            return
        }

        const headers:Record<string, string> = {
            'content-type': reply.type ?? 'text/html; charset=utf-8',
            ...NO_STORE,
            ...reply.headers
        }
        if (reply.fault === 'truncate') {
            headers['content-length'] = String(faultAt)
        } else if (reply.fault === 'short') {
            headers['content-length'] = String(body.length)
        }
        res.writeHead(reply.status ?? 200, headers)
        res.flushHeaders()

        const end = reply.fault ? faultAt : body.length
        const cuts = [...new Set(reply.splitAt ?? [])]
            .filter(offset => offset > 0 && offset < end)
            .sort((a, b) => a - b)
        const edges = [0, ...cuts, end]

        for (let i = 0; i + 1 < edges.length; i++) {
            if (i > 0) await this.#pause(owner, reply.pause?.[i - 1])
            if (req.socket.destroyed) return
            const piece = body.subarray(edges[i], edges[i + 1])
            if (!piece.length) continue
            await new Promise<void>(resolve => {
                res.write(piece, () => resolve())
            })
        }

        if (reply.fault === 'reset' || reply.fault === 'short') {
            req.socket.destroy()
        } else if (reply.fault === 'hang') {
            this.#hanging.set(req.socket, owner)
        } else {
            res.end()
        }
    }
}
