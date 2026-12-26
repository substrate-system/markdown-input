import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
    cp,
    mkdir,
    mkdtemp,
    readFile,
    readdir,
    rm,
    symlink
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { REPO_ROOT } from '../harness/index.ts'
import type { ChaosServer, Reply } from '../harness/index.ts'

const run = promisify(execFile)

/** The base path `build-example` builds the demo for. */
export const BASE = '/markdown-input/'

export interface Demo {
    /** URL path -> response. */
    files:Map<string, Reply>;
    page:string;
    script:string;
    css:string;
}

const TYPES:Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8'
}

/**
 * Build the demo from a copy of the repo in a temp directory, which is
 * removed again afterwards. `deployed` uses the flags of the
 * `build-example` script, `plain` is an ordinary `vite build`.
 * Nothing is written into the repo.
 */
export async function buildDemo (kind:'deployed'|'plain'):Promise<Demo> {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'md-input-demo-'))
    try {
        for (const name of [
            'src', 'example', '_public', 'package.json', 'vite.config.js',
            'tsconfig.json', 'tsconfig.build.json'
        ]) {
            await cp(path.join(REPO_ROOT, name), path.join(dir, name), {
                recursive: true
            })
        }
        // Link the packages one by one. With a link to the directory
        // itself, vite would write its cache into the repo.
        const modules = path.join(REPO_ROOT, 'node_modules')
        await mkdir(path.join(dir, 'node_modules'))
        for (const name of await readdir(modules)) {
            if (name.startsWith('.')) continue
            await symlink(
                path.join(modules, name),
                path.join(dir, 'node_modules', name)
            )
        }
        const env = { ...process.env }
        delete env.NODE_ENV
        if (kind === 'deployed') env.NODE_ENV = 'development'
        await run(process.execPath, [
            path.join(REPO_ROOT, 'node_modules/vite/bin/vite.js'),
            'build',
            ...(kind === 'deployed' ? ['--mode', 'staging'] : []),
            '--base=/markdown-input',
            '--configLoader', 'native'
        ], { cwd: dir, env })

        const out = path.join(dir, 'public')
        const files = new Map<string, Reply>()
        const names = await readdir(out, { recursive: true })
        for (const name of names) {
            const type = TYPES[path.extname(name)]
            if (!type) continue
            files.set(BASE + name, {
                type,
                body: await readFile(path.join(out, name))
            })
        }
        const find = (ext:string) => {
            const hit = [...files.keys()].find(key => key.endsWith(ext))
            if (!hit) throw new Error(`the demo build has no ${ext} file`)
            return hit
        }
        return {
            files,
            page: find('.html'),
            script: find('.js'),
            css: find('.css')
        }
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
}

/** Register every file of the demo, undoing any faulty delivery. */
export function serveDemo (server:ChaosServer, demo:Demo) {
    for (const [name, reply] of demo.files) server.route(name, reply)
}
