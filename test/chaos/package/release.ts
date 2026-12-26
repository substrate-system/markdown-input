import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
    copyRepo,
    discard,
    manifestOf,
    npm,
    PACKAGE,
    run
} from './lib.ts'
import type { RepoCopy } from './lib.ts'

/**
 * A whole release, `npm version <bump>`, against throwaway
 * infrastructure: a copy of the repo, a bare git remote on disk and a
 * stub registry on 127.0.0.1. The environment is sealed (see
 * `sealedEnv`), so a real remote, registry or credential is never in
 * reach.
 */

export type Bump = 'patch'|'minor'|'major'

export interface TagState {
    tag:string;
    /** The registry holds this version. */
    published:boolean;
    /** The published package holds a build. The copy starts with none. */
    built:boolean;
    /** The tagged commit updates the docs that `version` writes. */
    documented:boolean;
    /** The tagged commit is on the remote's release branch. */
    onBranch:boolean;
}

export interface ReleaseResult {
    exit:number|null;
    tags:TagState[];
    out:string;
}

class StubRegistry {
    port = 0
    versions = new Map<string, Buffer>()
    #server = http.createServer((req, res) => this.#handle(req, res))

    async start () {
        await new Promise<void>(resolve => {
            this.#server.listen(0, '127.0.0.1', resolve)
        })
        this.port = (this.#server.address() as AddressInfo).port
    }

    async close () {
        this.#server.closeAllConnections()
        await new Promise<void>(resolve => {
            this.#server.close(() => resolve())
        })
    }

    #handle (req:http.IncomingMessage, res:http.ServerResponse) {
        const chunks:Buffer[] = []
        const reply = (status:number, body:unknown) => {
            res.writeHead(status, { 'content-type': 'application/json' })
            res.end(JSON.stringify(body))
        }
        req.on('data', chunk => chunks.push(chunk))
        req.on('end', () => {
            if (req.method !== 'PUT') {
                // No packument: the package was never published before.
                return reply(404, { error: 'not_found' })
            }
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            const version = Object.keys(body.versions)[0]
            if (this.versions.has(version)) {
                return reply(403, { error: 'version already exists' })
            }
            const [tarball] = Object.values(body._attachments) as any[]
            this.versions.set(version, Buffer.from(tarball.data, 'base64'))
            reply(201, { ok: true })
        })
    }
}

export async function release (bump:Bump):Promise<ReleaseResult> {
    const repo:RepoCopy = copyRepo('release')
    const registry = new StubRegistry()
    try {
        await registry.start()
        const host = `127.0.0.1:${registry.port}/`
        const home = path.join(repo.base, 'home')
        // A made-up token: npm refuses to publish without one.
        writeFileSync(
            path.join(home, '.npmrc'),
            `//${host}:_authToken=stub\n`
        )
        const env = {
            npm_config_registry: `http://${host}`,
            // npm's own retries stay on, only their waits are short.
            npm_config_fetch_retry_mintimeout: '10',
            npm_config_fetch_retry_maxtimeout: '50'
        }

        const remote = path.join(repo.base, 'remote.git')
        const git = (cwd:string, ...args:string[]) => {
            return execFileSync('git', [
                '-c', 'user.name=stub',
                '-c', 'user.email=stub@localhost',
                '-c', 'commit.gpgsign=false',
                ...args
            ], { cwd, env: repo.env, encoding: 'utf8', stdio: 'pipe' })
        }
        git(repo.base, 'init', '-q', '--bare', '-b', 'main', remote)
        git(repo.dir, 'init', '-q', '-b', 'main')
        git(repo.dir, 'config', 'user.name', 'stub')
        git(repo.dir, 'config', 'user.email', 'stub@localhost')
        git(repo.dir, 'add', '-A')
        git(repo.dir, 'commit', '-q', '-m', 'start')
        git(repo.dir, 'remote', 'add', 'origin', remote)
        git(repo.dir, 'push', '-q', '-u', 'origin', 'main')

        const ran = await npm(repo, ['version', bump], env, 400_000)

        const tags:TagState[] = []
        const names = git(remote, 'tag', '--list').split('\n')
            .filter(Boolean)
        for (const tag of names) {
            const tarball = registry.versions.get(tag.slice(1))
            const on = await run('git', [
                'merge-base', '--is-ancestor', tag, 'main'
            ], { cwd: remote, env: repo.env })
            let built = false
            if (tarball) {
                const at = path.join(repo.base, 'published', tag)
                mkdirSync(at, { recursive: true })
                const file = path.join(at, 'package.tgz')
                writeFileSync(file, tarball)
                execFileSync('tar', ['-xzf', file, '-C', at])
                const inside = manifestOf(path.join(at, 'package'))
                if (inside.name !== PACKAGE ||
                    'v' + inside.version !== tag) {
                    throw new Error(
                        `${tag} holds ${inside.name} ${inside.version}`
                    )
                }
                built = existsSync(
                    path.join(at, 'package', inside.main!)
                )
            }
            const changed = git(
                remote, 'show', '--name-only', '--format=', `${tag}^{commit}`
            ).split('\n')
            tags.push({
                tag,
                published: !!tarball,
                built,
                documented: changed.includes('CHANGELOG.md'),
                onBranch: on.code === 0
            })
        }
        return { exit: ran.code, tags, out: ran.out }
    } finally {
        await registry.close()
        discard(repo.base)
    }
}
