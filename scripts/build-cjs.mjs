/**
 * Build the CommonJS files: the server entry and the modules it shares.
 * Each module stays its own file, so an import of `./name.js` has to
 * become `./name.cjs`. A `.js` file in this package is an ES module.
 */
import { readdirSync } from 'node:fs'
import { build } from 'esbuild'

/** Entries that have no CommonJS build. */
const esmOnly = [
    'index.ts',
    'hydrate.ts',
    'generic.ts',
    'generic-hydrate.ts',
    'define-hydrate.ts',
    'toolbar.ts',
    'toolbar-hydrate.ts',
    'toolbar-generic.ts',
    'toolbar-generic-hydrate.ts',
    'toolbar-define-hydrate.ts'
]

const external = [
    'microtags',
    '@preact/signals-core',
    '@substrate-system/markdown-area'
]

const entryPoints = readdirSync('src')
    .filter(file => file.endsWith('.ts') && !esmOnly.includes(file))
    .map(file => `src/${file}`)

const siblingsAsCjs = {
    name: 'siblings-as-cjs',
    setup (builder) {
        builder.onResolve({ filter: /^\.\/.*\.js$/ }, args => ({
            path: args.path.replace(/\.js$/, '.cjs'),
            external: true
        }))
    }
}

try {
    await build({
        entryPoints,
        bundle: true,
        external,
        plugins: [siblingsAsCjs],
        format: 'cjs',
        platform: 'node',
        target: 'es2022',
        keepNames: true,
        sourcemap: true,
        tsconfig: 'tsconfig.build.json',
        outdir: 'dist',
        outExtension: { '.js': '.cjs' }
    })
} catch {
    // esbuild has printed the errors
    process.exitCode = 1
}
