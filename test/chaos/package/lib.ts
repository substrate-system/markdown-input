import { test } from 'node:test'
import { spawn, execFileSync } from 'node:child_process'
import {
    chmodSync,
    constants,
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync
} from 'node:fs'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'
import { REPO_ROOT } from '../harness/index.ts'

/**
 * Throwaway copies of the repo, and throwaway projects that consume the
 * packed package. Nothing here writes inside the repo, and nothing here
 * can reach a real registry, a real git remote or real credentials: see
 * `sealedEnv`.
 */

export const PACKAGE = '@substrate-system/md-input'
const MODULES = path.join(REPO_ROOT, 'node_modules')
const SHIM = fileURLToPath(new URL('./shim.mjs', import.meta.url))

const dirs = new Set<string>()
process.on('exit', () => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** A temp directory, removed by `discard` or when the process exits. */
export function tempDir (label:string):string {
    const root = realpathSync(os.tmpdir())
    const dir = mkdtempSync(path.join(root, `md-input-${label}-`))
    dirs.add(dir)
    return dir
}

export function discard (dir:string|undefined) {
    if (!dir) return
    rmSync(dir, { recursive: true, force: true })
    dirs.delete(dir)
}

/**
 * An environment with an empty home directory, no git identity from the
 * machine, and a registry address nothing listens on. `npm_*` values
 * and the variables `node --test` sets for its children are dropped.
 */
export function sealedEnv (
    home:string,
    extra:Record<string, string> = {}
):Record<string, string> {
    mkdirSync(home, { recursive: true })
    const env:Record<string, string> = {}
    for (const [key, value] of Object.entries(process.env)) {
        if (value === undefined) continue
        if (/^(npm_|NODE_|GIT_|CHAOS_|DEBUG)/i.test(key)) continue
        if (/token|secret|password|ssh_auth/i.test(key)) continue
        env[key] = value
    }
    return {
        ...env,
        HOME: home,
        CI: 'true',
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_TERMINAL_PROMPT: '0',
        npm_config_userconfig: path.join(home, '.npmrc'),
        npm_config_globalconfig: path.join(home, 'global-npmrc'),
        npm_config_cache: path.join(home, 'npm-cache'),
        npm_config_registry: 'http://127.0.0.1:9/',
        npm_config_update_notifier: 'false',
        npm_config_audit: 'false',
        npm_config_fund: 'false',
        ...extra
    }
}

export interface Ran {
    /** Exit code, or null when the process was killed on timeout. */
    code:number|null;
    out:string;
}

/**
 * Run a command, collect stdout and stderr together. On timeout the
 * whole process group this call started is killed.
 */
export function run (
    command:string,
    args:string[],
    opts:{
        cwd:string;
        env:Record<string, string>;
        timeoutMs?:number;
    }
):Promise<Ran> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            cwd: opts.cwd,
            env: opts.env,
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe']
        })
        let out = ''
        child.stdout.on('data', chunk => { out += chunk })
        child.stderr.on('data', chunk => { out += chunk })
        const timer = setTimeout(() => {
            try {
                process.kill(-child.pid!, 'SIGKILL')
            } catch (_err) {
                child.kill('SIGKILL')
            }
        }, opts.timeoutMs ?? 180_000)
        child.on('error', err => {
            clearTimeout(timer)
            reject(err)
        })
        child.on('close', code => {
            clearTimeout(timer)
            resolve({ code, out })
        })
    })
}

export interface ToolPlan {
    failAt?:number;
    mode?:'before'|'after';
}

export interface RepoCopy {
    /** Holds the copy, the home directory and the plan. */
    base:string;
    dir:string;
    env:Record<string, string>;
}

/** Tracked files of the package, without the notes on testing it. */
function trackedFiles ():string[] {
    return execFileSync('git', ['ls-files', '-z'], {
        cwd: REPO_ROOT,
        encoding: 'utf8'
    }).split('\0').filter(file => {
        return file && !/^(antithesis|\.scratch)\//.test(file) &&
            existsSync(path.join(REPO_ROOT, file))
    })
}

/**
 * Copy the tracked files into a temp directory. `node_modules` there is
 * a real directory of links to the installed packages, with its own
 * `.bin`, so a tool can be replaced by the shim without touching the
 * repo.
 */
export function copyRepo (
    label:string,
    plan:Record<string, ToolPlan> = {}
):RepoCopy {
    const base = tempDir(label)
    const dir = path.join(base, 'repo')
    for (const file of trackedFiles()) {
        const to = path.join(dir, file)
        mkdirSync(path.dirname(to), { recursive: true })
        cpSync(path.join(REPO_ROOT, file), to)
    }

    const modules = path.join(dir, 'node_modules')
    mkdirSync(path.join(modules, '.bin'), { recursive: true })
    for (const name of readdirSync(MODULES)) {
        if (name.startsWith('.')) continue
        if (!name.startsWith('@')) {
            symlinkSync(path.join(MODULES, name), path.join(modules, name))
            continue
        }
        mkdirSync(path.join(modules, name))
        for (const sub of readdirSync(path.join(MODULES, name))) {
            symlinkSync(
                path.join(MODULES, name, sub),
                path.join(modules, name, sub)
            )
        }
    }

    const planFile = path.join(base, 'plan.json')
    writeFileSync(planFile, JSON.stringify(plan))
    for (const tool of readdirSync(path.join(MODULES, '.bin'))) {
        const from = path.join(MODULES, '.bin', tool)
        if (!existsSync(from)) continue
        const real = realpathSync(from)
        const to = path.join(modules, '.bin', tool)
        if (!plan[tool]) {
            symlinkSync(real, to)
            continue
        }
        const words = [process.execPath, SHIM, tool, real, planFile]
        writeFileSync(to, '#!/bin/sh\nexec ' +
            words.map(word => `'${word}'`).join(' ') + ' "$@"\n')
        chmodSync(to, 0o755)
    }
    return { base, dir, env: sealedEnv(path.join(base, 'home')) }
}

export function npm (
    repo:RepoCopy,
    args:string[],
    extra:Record<string, string> = {},
    timeoutMs?:number
):Promise<Ran> {
    return run('npm', args, {
        cwd: repo.dir,
        env: { ...repo.env, ...extra },
        timeoutMs
    })
}

/** Relative paths of every file under a directory, sorted. */
export function listFiles (dir:string):string[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => {
            return path.relative(dir, path.join(entry.parentPath, entry.name))
        })
        .sort()
}

/** A target, or conditions that lead to one. */
export type ExportEntry = string|{ [condition:string]:ExportEntry }

export interface Manifest {
    name:string;
    version:string;
    main?:string;
    scripts:Record<string, string>;
    types?:string;
    exports:Record<string, ExportEntry>;
    dependencies?:Record<string, string>;
    peerDependencies?:Record<string, string>;
    peerDependenciesMeta?:Record<string, { optional?:boolean }>;
}

/** What `npm install` brings along: dependencies and required peers. */
function requires (manifest:Manifest):string[] {
    const { dependencies, peerDependencies, peerDependenciesMeta } = manifest
    return [
        ...Object.keys(dependencies ?? {}),
        ...Object.keys(peerDependencies ?? {}).filter(name => {
            return !peerDependenciesMeta?.[name]?.optional
        })
    ]
}

export function manifestOf (dir:string):Manifest {
    return JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
}

export interface ExportTarget {
    /** The subpath, such as `./min/*`. */
    key:string;
    /** The conditions that lead to the target, outermost first. */
    conditions:string[];
    target:string;
    types?:string;
}

/**
 * Every target in an exports map. `types` is for the compiler, so it is
 * kept beside the module it describes and is no target of its own.
 */
export function exportTargets ({ exports }:Manifest):ExportTarget[] {
    const walk = (
        key:string,
        entry:ExportEntry,
        conditions:string[]
    ):ExportTarget[] => {
        if (typeof entry === 'string') {
            return [{ key, conditions, target: entry }]
        }
        const { types, ...rest } = entry
        return Object.entries(rest).flatMap(([name, value]) => {
            const found = walk(key, value, name === 'default' ?
                conditions :
                [...conditions, name])
            return typeof types === 'string' ?
                found.map(item => ({ ...item, types })) :
                found
        })
    }
    return Object.entries(exports).flatMap(([key, entry]) => {
        return walk(key, entry, [])
    })
}

/**
 * A test that has a small, fixed set of cases and tries all of them, so
 * it needs no generator.
 */
export function check (id:string, name:string, body:()=>Promise<void>) {
    test(`${id}: ${name}`, {
        skip: !!process.env.CHAOS_REPRO,
        timeout: 600_000
    }, body)
}

/**
 * Run independent cases a few at a time. All of them finish, so that no
 * process or directory outlives the test, and then the first error is
 * thrown.
 */
export async function inParallel<T> (
    items:readonly T[],
    fn:(item:T)=>Promise<void>,
    limit = 4
):Promise<void> {
    const queue = [...items]
    const errors:unknown[] = []
    await Promise.all(Array.from({ length: limit }, async () => {
        while (queue.length) {
            try {
                await fn(queue.shift()!)
            } catch (err) {
                errors.push(err)
            }
        }
    }))
    if (errors.length) throw errors[0]
}

/**
 * Build and pack a copy of the repo, and unpack the tarball. Returns the
 * directory of the unpacked package.
 */
export async function packedPackage (base:string):Promise<string> {
    const repo = copyRepo('pack')
    try {
        const built = await npm(repo, ['run', 'build'])
        if (built.code !== 0) throw new Error('build failed:\n' + built.out)
        const packed = await npm(repo, [
            'pack', '--ignore-scripts', '--pack-destination', repo.base
        ])
        if (packed.code !== 0) throw new Error('pack failed:\n' + packed.out)
        const tarball = readdirSync(repo.base).find(f => f.endsWith('.tgz'))
        const unpacked = path.join(base, 'unpacked')
        mkdirSync(unpacked, { recursive: true })
        execFileSync('tar', [
            '-xzf', path.join(repo.base, tarball!), '-C', unpacked
        ])
        return path.join(unpacked, 'package')
    } finally {
        discard(repo.base)
    }
}

/** Where Node would find `name` when `from` imports it, in the repo. */
function installedAt (name:string, from:string):string|undefined {
    for (let dir = from; ; dir = path.dirname(dir)) {
        const at = path.join(dir, 'node_modules', name)
        if (existsSync(path.join(at, 'package.json'))) return at
        if (dir === path.dirname(dir) || dir === REPO_ROOT) return undefined
    }
}

/**
 * A project that installed the package: the unpacked tarball plus the
 * closure of its declared dependencies, copied out of the repo's
 * `node_modules` because no registry may be used. A package that
 * nothing declares is absent, as it is after a clean install.
 */
export function makeConsumer (
    base:string,
    label:string,
    packed:string
):string {
    const dir = path.join(base, label)
    const modules = path.join(dir, 'node_modules')
    mkdirSync(modules, { recursive: true })
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'consumer', version: '1.0.0', private: true
    }))
    cpSync(packed, path.join(modules, PACKAGE), { recursive: true })

    const own = manifestOf(packed)
    const queue = requires(own)
        .map(name => ({ name, from: REPO_ROOT }))
    const done = new Set<string>()
    for (const { name, from } of queue) {
        const at = installedAt(name, from)
        if (done.has(name)) continue
        if (!at) throw new Error(`${name} is not installed in the repo`)
        done.add(name)
        cpSync(at, path.join(modules, name), {
            recursive: true,
            dereference: true,
            // Clone the blocks where the file system can.
            mode: constants.COPYFILE_FICLONE
        })
        const next = manifestOf(at)
        for (const dep of requires(next)) {
            queue.push({ name: dep, from: at })
        }
    }
    return dir
}

/**
 * Remember results by input. These checks are deterministic and cost
 * seconds, and Hegel asks for the same case again while it shrinks.
 */
export function remember<A, R> (
    fn:(arg:A)=>Promise<R>
):(arg:A)=>Promise<R> {
    const results = new Map<string, Promise<R>>()
    return arg => {
        const key = JSON.stringify(arg)
        let pending = results.get(key)
        if (!pending) {
            pending = fn(arg)
            results.set(key, pending)
        }
        return pending
    }
}

/** The tail of a command's output, for an error message. */
export function tail (text:string, lines = 12):string {
    return text.trimEnd().split('\n').slice(-lines).join('\n')
}
