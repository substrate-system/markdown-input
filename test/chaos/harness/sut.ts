import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

/**
 * Bundles of the system under test, built in memory from `src/`.
 *
 * Nothing here writes into the repo, and nothing here patches the
 * source: the tests run against the component exactly as it is.
 */

export const REPO_ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../..'
)

export interface SutOptions {
    format?:'esm'|'iife'|'cjs';
    minify?:boolean;
    /**
     * Extra source appended after the component module, for a test
     * that needs a second module in the same bundle.
     */
    entry?:string;
}

const cache = new Map<string, Promise<string>>()

/**
 * Bundle `src/index.ts` (or another entry) with its dependencies into
 * one browser script and return the source text.
 */
export function buildSut (opts:SutOptions = {}):Promise<string> {
    const format = opts.format ?? 'esm'
    const entry = opts.entry ?? path.join(REPO_ROOT, 'src/index.ts')
    const key = JSON.stringify([format, !!opts.minify, entry])
    let pending = cache.get(key)
    if (!pending) {
        pending = build({
            entryPoints: [entry],
            bundle: true,
            write: false,
            format,
            minify: !!opts.minify,
            keepNames: true,
            platform: 'browser',
            target: 'es2022',
            absWorkingDir: REPO_ROOT,
            tsconfig: path.join(REPO_ROOT, 'tsconfig.build.json'),
            logLevel: 'silent'
        }).then(result => result.outputFiles[0].text)
        cache.set(key, pending)
    }
    return pending
}

/**
 * The component stylesheet, as written in `src/index.css`.
 */
export function readCss ():Promise<string> {
    return readFile(path.join(REPO_ROOT, 'src/index.css'), 'utf8')
}
