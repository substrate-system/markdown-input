import { before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Browser, BrowserContext, Page } from 'playwright'
import {
    existsSync,
    mkdirSync,
    readFileSync,
    statSync,
    writeFileSync
} from 'node:fs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { build } from 'esbuild'
import { rolldown } from 'rolldown'
import * as gs from '@hegeldev/hegel/generators'
import {
    ChaosServer,
    doc,
    launch,
    newContext,
    property,
    REPO_ROOT
} from './harness/index.ts'
import {
    check,
    copyRepo,
    discard,
    exportTargets,
    inParallel,
    listFiles,
    makeConsumer,
    manifestOf,
    npm,
    PACKAGE,
    packedPackage,
    remember,
    run,
    sealedEnv,
    tail,
    tempDir
} from './package/lib.ts'
import type { ToolPlan } from './package/lib.ts'

/**
 * Build and package properties, checked on throwaway copies.
 *
 * One tarball is built for the whole file. `clean` is a project that
 * installed it and nothing else.
 */

let base:string
let packed:string
let clean:string
let server:ChaosServer
let browser:Browser
let context:BrowserContext
let page:Page

before(async () => {
    base = tempDir('package')
    packed = await packedPackage(base)
    clean = makeConsumer(base, 'clean', packed)
    server = await ChaosServer.start()
    browser = await launch()
    context = await newContext(browser)
    page = await context.newPage()
})

after(async () => {
    await context?.close()
    await browser?.close()
    await server?.close()
    discard(base)
})

// ---------------------------------------------------------------- build

/** The entries that have a minified file. */
const MINIFIED = [
    'generic',
    'generic-hydrate',
    'hydrate',
    'index',
    'toolbar',
    'toolbar-generic',
    'toolbar-generic-hydrate',
    'toolbar-hydrate'
]

interface BuildCase {
    /** What `dist` holds before the build. */
    prior:'absent'|'stale'|'nested-stale';
    plan?:Record<string, ToolPlan>;
    /** A build script to break, and whether before or after its work. */
    script?:{ file:string, mode:'before'|'after' };
    /** An npm script to break, for a step that runs no tool. */
    npmScript?:{ name:string, mode:'before'|'after' };
}

async function buildIn ({ prior, plan, script, npmScript }:BuildCase) {
    const repo = copyRepo('build', plan)
    try {
        const dist = path.join(repo.dir, 'dist')
        if (prior !== 'absent') {
            const at = prior === 'stale' ? dist : path.join(dist, 'old')
            mkdirSync(at, { recursive: true })
            writeFileSync(path.join(at, 'stale.js'), 'stale')
        }
        if (script) {
            const file = path.join(repo.dir, script.file)
            const code = readFileSync(file, 'utf8')
            const exit = 'process.exit(1)\n'
            writeFileSync(file, script.mode === 'before' ?
                exit + code :
                code + exit)
        }
        if (npmScript) {
            const { name, mode } = npmScript
            const manifest = manifestOf(repo.dir)
            const line = manifest.scripts[name]
            assert.ok(line, `there is no script ${name}`)
            manifest.scripts[name] = mode === 'before' ?
                'exit 1' :
                `${line} && exit 1`
            writeFileSync(
                path.join(repo.dir, 'package.json'),
                JSON.stringify(manifest)
            )
        }
        const { code, out } = await npm(repo, ['run', 'build'])
        const files = listFiles(dist)
        return {
            code,
            out,
            files,
            empty: files.filter(f => !statSync(path.join(dist, f)).size),
            distExists: existsSync(dist)
        }
    } finally {
        discard(repo.base)
    }
}

/**
 * Every path in `dist` that the manifest names. One with a `*` stands
 * for at least one file.
 */
function namedFiles ():string[] {
    const manifest = manifestOf(REPO_ROOT)
    return [
        manifest.main!,
        manifest.types!,
        ...exportTargets(manifest).flatMap(({ target, types }) => {
            return types ? [target, types] : [target]
        })
    ].map(file => path.relative('dist', file))
        .filter(file => !file.startsWith('..'))
}

// The package build exits zero and emits every file the exports map
// names, whatever `dist` held before.
check(
    'build-emits-complete-artifact-set',
    'the build succeeds and emits every file the exports map names',
    async () => {
        const priors = ['absent', 'stale', 'nested-stale'] as const
        await inParallel(priors, async prior => {
            const seen = await buildIn({ prior })
            assert.equal(seen.code, 0, tail(seen.out))
            const missing = [
                ...namedFiles(),
                ...MINIFIED.map(name => `${name}.min.js`)
            ].filter(name => {
                const [start, end] = name.split('*')
                return !seen.files.some(file => {
                    return end === undefined ?
                        file === name :
                        file.startsWith(start) && file.endsWith(end)
                })
            })
            assert.deepEqual(missing, [], `${prior}: files are missing`)
            assert.deepEqual(seen.empty, [], `${prior}: files are empty`)
            assert.deepEqual(
                seen.files.filter(file => file.endsWith('stale.js')),
                [],
                `${prior}: stale output survived`
            )
        })
    }
)

// A build that fails part way leaves no `dist`, so there is nothing for
// `npm pack` to accept.
check(
    'build-emits-complete-artifact-set-partial',
    'a failed build leaves no dist',
    async () => {
        const modes = ['before', 'after'] as const
        const cases:BuildCase[] = modes.flatMap(mode => [
            ...['build-cjs', 'build-cts'].map(name => ({
                prior: 'stale' as const,
                script: { file: `scripts/${name}.mjs`, mode }
            })),
            ...[
                { tool: 'esbuild', call: 0 },
                { tool: 'tsc', call: 0 },
                { tool: 'esbuild', call: 1 },
                { tool: 'esbuild', call: 2 },
                { tool: 'lightningcss', call: 0 },
                { tool: 'lightningcss', call: 1 },
                { tool: 'lightningcss', call: 2 },
                { tool: 'lightningcss', call: 3 }
            ].map(({ tool, call }) => ({
                prior: 'absent' as const,
                plan: { [tool]: { failAt: call, mode } }
            })),
            {
                prior: 'absent' as const,
                npmScript: { name: 'build-css:types', mode }
            }
        ])
        await inParallel(cases, async arg => {
            const seen = await buildIn(arg)
            const name = JSON.stringify(arg)
            assert.notEqual(seen.code, 0,
                `${name}: the build hid a failing step`)
            assert.equal(seen.distExists, false,
                `${name}: left ${seen.files.join(' ')}`)
        })
    }
)

// -------------------------------------------------------------- exports

type Kind = 'import'|'require'

/** One way for a consumer to reach a target of the exports map. */
interface Way {
    specifier:string;
    kind:Kind;
    /** The condition a consumer turns on, besides the kind. */
    condition?:string;
    /** The shipped file it has to reach, relative to the package. */
    target:string;
}

/**
 * Every way into the package that the exports map declares. A pattern
 * stands for each shipped file that its target matches, so a module
 * that has no CommonJS file is not expected to load through `require`.
 * A key without a pattern wins over one with it.
 */
function waysIn ():Way[] {
    const manifest = manifestOf(packed)
    const { exports } = manifest
    const shipped = listFiles(packed).map(file => './' + file)
    return exportTargets(manifest).flatMap(item => {
        const { key, conditions, target } = item
        const kinds = (['import', 'require'] as const).filter(kind => {
            const other = kind === 'import' ? 'require' : 'import'
            return !conditions.includes(other)
        })
        const condition = conditions.find(name => {
            return name !== 'import' && name !== 'require'
        })
        const [start, end] = target.split('*')
        const names = end === undefined ?
            [''] :
            shipped.filter(file => {
                return file.startsWith(start) && file.endsWith(end)
            }).map(file => file.slice(start.length, -end.length))
                .filter(name => !(key.replace('*', name) in exports))
        assert.ok(names.length, `${key} matches no shipped file`)
        return names.flatMap(name => kinds.map(kind => ({
            specifier: PACKAGE + key.slice(1).replace('*', name),
            kind,
            condition,
            target: path.normalize(target.replace('*', name))
        })))
    })
}

const LOAD_IN_NODE = {
    import: `import { fileURLToPath } from 'node:url'
        const name = process.argv[1]
        const file = fileURLToPath(import.meta.resolve(name))
        const type = file.endsWith('.json') ? 'json' : undefined
        const m = file.endsWith('.css') ?
            {} :
            await import(name, { with: type ? { type } : {} })
        console.log(JSON.stringify({ file, exports: Object.keys(m) }))`,
    require: `const name = process.argv[1]
        const file = require.resolve(name)
        const m = file.endsWith('.css') ? {} : require(name)
        console.log(JSON.stringify({ file, exports: Object.keys(m) }))`
}

/**
 * Resolve and load a subpath in a fresh Node process, since conditions
 * are fixed for a whole process. Node loads no stylesheet, so it only
 * resolves one.
 */
async function loadInNode ({ specifier, kind, condition }:Way) {
    const { code, out } = await run(process.execPath, [
        `--input-type=${kind === 'import' ? 'module' : 'commonjs'}`,
        ...(condition ? ['--conditions', condition] : []),
        '-e',
        LOAD_IN_NODE[kind],
        specifier
    ], { cwd: clean, env: sealedEnv(path.join(base, 'home')) })
    assert.equal(code, 0, tail(out))
    return JSON.parse(tail(out, 1)) as { file:string, exports:string[] }
}

/**
 * Bundle a subpath with exactly the conditions given. Unlike Node, a
 * bundler can leave out `node`, and it loads stylesheets.
 */
async function loadInBundler ({ specifier, kind, condition }:Way) {
    const name = JSON.stringify(specifier)
    const out = await build({
        stdin: {
            contents: kind === 'import' ?
                `import ${name}` :
                `require(${name})`,
            resolveDir: clean
        },
        absWorkingDir: clean,
        bundle: true,
        write: false,
        metafile: true,
        outdir: 'out',
        platform: 'neutral',
        conditions: condition ? [condition] : [],
        logLevel: 'silent'
    })
    const [first] = out.metafile.inputs['<stdin>'].imports
    return { file: path.join(clean, first.path) }
}

async function judgeWays (
    ways:Way[],
    load:(way:Way)=>Promise<{ file:string }>
) {
    const root = path.join(clean, 'node_modules', PACKAGE)
    await inParallel(ways, async way => {
        const name = `${way.kind} of ${way.specifier} ` +
            `(${way.condition ?? 'no condition'})`
        const { file } = await load(way).catch(err => {
            throw new Error(`${name}: ${err.message}`)
        })
        assert.equal(path.relative(root, file), way.target, name)
    })
}

// Each way into the package that the exports map declares leads to its
// own target, and that file ships and loads.
check(
    'package-exports-resolve-and-load',
    'every subpath loads in Node under each of its conditions',
    () => judgeWays(waysIn(), loadInNode)
)

check(
    'package-exports-resolve-and-load-bundler',
    'every subpath loads in a bundler under each of its conditions',
    () => judgeWays(waysIn(), loadInBundler)
)

// The two tests above follow the map, so they pass over a condition
// that the map lost. These are the conditions a consumer relies on.
check(
    'package-exports-resolve-and-load-conditions',
    'every entry can be reached under every condition',
    async () => {
        const ways = waysIn()
        for (const { name } of ENTRIES) {
            const found = ways.filter(way => way.specifier === name)
                .map(({ condition, kind }) => `${condition ?? '-'} ${kind}`)
            assert.deepEqual(found.sort(), [
                '- import',
                '- require',
                'browser import',
                'browser require',
                'hydrate import',
                'hydrate require',
                'node import',
                'node require',
                'workerd import',
                'workerd require'
            ], name)
        }
    }
)

// A consumer's tools can read the manifest through the package name:
// bundler plugins, version checks and framework tooling do this.
check(
    'package-exports-resolve-and-load-manifest',
    'the package manifest can be resolved',
    async () => {
        const ways = (['import', 'require'] as const).map(kind => ({
            specifier: `${PACKAGE}/package.json`,
            kind,
            target: 'package.json'
        }))
        await judgeWays(ways, loadInNode)
        await judgeWays(ways, loadInBundler)
    }
)

// --------------------------------------------------------- dependencies

/** The shipped files that hold code or styles, as absolute paths. */
function shippedFiles (dir:string, types:RegExp):string[] {
    const dist = path.join(dir, 'dist')
    return listFiles(dist)
        .filter(file => types.test(file))
        .map(file => path.join(dist, file))
}

// Every import in the shipped files is met by the dependencies that the
// package declares. The conditions pick which build of a dependency an
// import leads to. Node itself loads the same files, from the same
// install, in `package-exports-resolve-and-load`.
const CONSUMER_CONDITIONS = ['node', 'browser', 'hydrate']

check(
    'consumer-install-runtime-deps',
    'esbuild resolves every import in a clean install',
    async () => {
        const root = path.join(clean, 'node_modules', PACKAGE)
        const entryPoints = shippedFiles(root, /\.(js|cjs|css)$/)
        assert.ok(entryPoints.length, 'should find the shipped files')
        for (const condition of CONSUMER_CONDITIONS) {
            // A failed import makes this throw.
            await build({
                entryPoints,
                absWorkingDir: clean,
                bundle: true,
                write: false,
                outdir: 'out',
                outExtension: { '.js': '.mjs' },
                entryNames: '[name]-[hash]',
                format: 'esm',
                platform: 'neutral',
                conditions: [condition],
                logLevel: 'silent'
            })
        }
    }
)

check(
    'consumer-install-runtime-deps-rolldown',
    'rolldown resolves every import in a clean install',
    async () => {
        const root = path.join(clean, 'node_modules', PACKAGE)
        const input = shippedFiles(root, /\.(js|cjs)$/)
        assert.ok(input.length, 'should find the shipped files')
        for (const condition of CONSUMER_CONDITIONS) {
            const unresolved:string[] = []
            const bundle = await rolldown({
                input,
                cwd: clean,
                platform: 'neutral',
                resolve: { conditionNames: [condition] },
                onLog (_level, log) {
                    if (log.code === 'UNRESOLVED_IMPORT') {
                        unresolved.push(log.message)
                    }
                }
            })
            await bundle.generate({ format: 'esm' })
            await bundle.close()
            assert.deepEqual(unresolved, [], condition)
        }
    }
)

// Every declared runtime dependency is imported by a shipped file, and
// every import is declared. The tests above miss an undeclared package
// that another dependency brings along.
check(
    'consumer-install-runtime-deps-unused',
    'the runtime dependencies are what shipped code imports',
    async () => {
        const { metafile } = await build({
            entryPoints: shippedFiles(packed, /\.(js|cjs)$/),
            bundle: true,
            write: false,
            metafile: true,
            packages: 'external',
            outdir: 'out',
            entryNames: '[name]-[hash]',
            logLevel: 'silent'
        })
        const used = new Set(Object.values(metafile.inputs)
            .flatMap(input => input.imports)
            .filter(({ external }) => external)
            .map(({ path: name }) => {
                const parts = name.split('/')
                return parts.slice(0, name[0] === '@' ? 2 : 1).join('/')
            }))
        const declared = Object.keys(manifestOf(packed).dependencies ?? {})
        assert.ok(declared.length, 'should declare dependencies')
        assert.deepEqual(declared.sort(), [...used].sort())
    }
)

// -------------------------------------------------------------- formats

interface Entry {
    name:string;
    client:string;
    hydrate:string;
    /** The element classes that every build of the entry exports. */
    elements:string[];
}

const ENTRIES:Entry[] = [
    {
        name: PACKAGE,
        client: 'index',
        hydrate: 'hydrate',
        elements: ['MdInput', 'MdToolbar']
    },
    {
        name: `${PACKAGE}/generic`,
        client: 'generic',
        hydrate: 'generic-hydrate',
        elements: ['MdInput', 'MdToolbar']
    },
    {
        name: `${PACKAGE}/toolbar`,
        client: 'toolbar',
        hydrate: 'toolbar-hydrate',
        elements: ['MdToolbar']
    },
    {
        name: `${PACKAGE}/toolbar/generic`,
        client: 'toolbar-generic',
        hydrate: 'toolbar-generic-hydrate',
        elements: ['MdToolbar']
    }
]

/** What the builds that render export besides the elements. */
const BUTTON_EXPORTS = ['COMMANDS', 'buttonHtml']

/** The names a build has to export, sorted. */
function exportsOf (elements:string[], build:'client'|'hydrate'):string[] {
    return build === 'hydrate' ?
        [...elements].sort() :
        [...elements, ...BUTTON_EXPORTS].sort()
}

// Every build exports its elements, and nothing else but the built-in
// buttons, which the hydrate build leaves out. The server build does so
// through `import` and `require`.
check(
    'every-format-defines-element-exports',
    'every build exports its elements and nothing else',
    async () => {
        const ways = ENTRIES.flatMap(entry => {
            const { name, client, hydrate, elements } = entry
            const full = exportsOf(elements, 'client')
            const slim = exportsOf(elements, 'hydrate')
            const min = `${PACKAGE}/min`
            return [
                { specifier: name, want: full },
                { specifier: name, kind: 'require' as const, want: full },
                { specifier: name, condition: 'browser', want: full },
                { specifier: name, condition: 'hydrate', want: slim },
                { specifier: `${min}/${client}`, want: full },
                { specifier: `${min}/${hydrate}`, want: slim }
            ]
        })
        await inParallel(ways, async ({ want, ...way }) => {
            const loaded = await loadInNode({
                kind: 'import',
                ...way,
                target: ''
            })
            assert.deepEqual(
                loaded.exports.filter(name => name !== '__esModule').sort(),
                want,
                JSON.stringify(way)
            )
        })
    }
)

// The server build renders in plain Node, where there is no DOM.
check(
    'every-format-defines-element-node',
    'the server build renders in Node without a DOM',
    async () => {
        const ways = ENTRIES.flatMap(({ name, elements }) => {
            return elements.flatMap(element => {
                const report = `console.log(JSON.stringify({
                    dom: [
                        typeof document,
                        typeof window,
                        typeof HTMLElement
                    ],
                    output: typeof ${element}.render({})
                }))`
                return [
                    {
                        type: 'module',
                        code: `import { ${element} } from '${name}'\n` +
                            report
                    },
                    {
                        type: 'commonjs',
                        code: `const { ${element} } = require('${name}')\n` +
                            report
                    }
                ]
            })
        })
        await inParallel(ways, async ({ type, code: script }) => {
            const { code, out } = await run(process.execPath, [
                `--input-type=${type}`,
                // Node can `require()` an ES module, which would hide a
                // server build that is not CommonJS.
                '--no-experimental-require-module',
                '-e',
                script
            ], { cwd: clean, env: sealedEnv(path.join(base, 'home')) })
            assert.equal(code, 0, `${script}\n${tail(out)}`)
            assert.deepEqual(JSON.parse(tail(out, 1)), {
                dom: ['undefined', 'undefined', 'undefined'],
                output: 'string'
            }, script)
        })
    }
)

/** A build for the browser, and how a page comes to load it. */
interface Load {
    build:'client'|'hydrate';
    entry:'esm'|'cjs'|'min';
    /** `none` is a module script with the minified file, as it is. */
    tool:'esbuild'|'rolldown'|'none';
}

const LOADS:Load[] = (['client', 'hydrate'] as const).flatMap(build => [
    { build, entry: 'esm', tool: 'esbuild' },
    { build, entry: 'esm', tool: 'rolldown' },
    { build, entry: 'cjs', tool: 'esbuild' },
    { build, entry: 'cjs', tool: 'rolldown' },
    { build, entry: 'min', tool: 'none' },
    { build, entry: 'min', tool: 'esbuild' },
    { build, entry: 'min', tool: 'rolldown' }
])

const REPORT = 'globalThis.__exports = Object.keys(m)' +
    '.filter(k => k !== "__esModule" && k !== "default").sort()\n'

/** The script a page loads: one build, the way a consumer bundles it. */
const sourceFor = remember(async (load:Load):Promise<string> => {
    const { entry, tool } = load
    const min = load.build === 'client' ? 'index' : 'hydrate'
    if (tool === 'none') {
        return readFileSync(
            path.join(packed, `dist/${min}.min.js`),
            'utf8'
        )
    }
    const ext = entry === 'cjs' ? 'cjs' : 'mjs'
    const file = path.join(clean, `${load.build}-${entry}-${tool}.${ext}`)
    const name = entry === 'min' ? `${PACKAGE}/min/${min}` : PACKAGE
    writeFileSync(file, (entry === 'cjs' ?
        `const m = require('${name}')\n` :
        `import * as m from '${name}'\n`) + REPORT)
    const conditions = load.build === 'client' ?
        ['browser'] :
        ['hydrate', 'browser']
    if (tool === 'esbuild') {
        const out = await build({
            entryPoints: [file],
            absWorkingDir: clean,
            bundle: true,
            write: false,
            format: 'esm',
            platform: 'browser',
            conditions,
            logLevel: 'silent'
        })
        return out.outputFiles[0].text
    }
    const bundle = await rolldown({
        input: file,
        cwd: clean,
        platform: 'browser',
        resolve: { conditionNames: conditions }
    })
    const { output } = await bundle.generate({ format: 'esm' })
    await bundle.close()
    return output[0].code
})

interface Host {
    attrs:Record<string, string>;
    text:string;
    fallback:boolean;
}

const host = gs.composite(tc => {
    const attrs:Record<string, string> = {}
    for (const name of ['name', 'placeholder', 'aria-label', 'input-id']) {
        const value = tc.draw(gs.optional(gs.text({ maxSize: 8 })))
        if (typeof value === 'string') attrs[name] = value
    }
    if (tc.draw(gs.booleans())) attrs.disabled = ''
    return {
        attrs,
        text: tc.draw(gs.text({ maxSize: 12 })),
        fallback: tc.draw(gs.booleans())
    }
})

function escape (text:string):string {
    return text.replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
}

/** Markup that a page author writes. */
function authored ({ attrs, text, fallback }:Host):string {
    const list = Object.entries(attrs)
        .map(([name, value]) => ` ${name}="${escape(value)}"`).join('')
    const inside = fallback ?
        `<textarea>${escape(text)}</textarea>` :
        escape(text)
    return `<md-input${list}>${inside}</md-input>`
}

/** Markup from the packed server build, which the hydrate build needs. */
async function rendered ({ attrs, text }:Host):Promise<string> {
    const file = path.join(
        clean, 'node_modules', PACKAGE, 'dist/server.js'
    )
    const { MdInput } = await import(pathToFileURL(file).href)
    const { disabled, ...rest } = attrs
    return MdInput.render(
        { ...rest, disabled: disabled !== undefined },
        { children: text }
    )
}

/** Serve one page that loads `source`, and describe what it became. */
async function observe (html:string, head:string, source:string) {
    const scope = server.scope()
    try {
        const type = 'text/javascript; charset=utf-8'
        scope.route('/entry.js', { type, body: source })
        scope.route('/page.html', { body: doc({ head, body: html }) })
        await page.goto(scope.url('/page.html'))
        return await page.evaluate(() => {
            const el = document.querySelector('md-input')!
            const editor = el.querySelector('markdown-area') as any
            const w = window as any
            return {
                errors: w.__chaos.errors.map((e:any) => e.message),
                defined: !!customElements.get('md-input'),
                rendered: w.__chaos.rendered(el),
                exports: w.__exports ?? null,
                value: editor?.value,
                defaultValue: editor?.defaultValue,
                tree: JSON.stringify(w.__chaos.tree(el))
            }
        })
    } finally {
        scope.dispose()
    }
}

// Every build for the browser, loaded as a consumer would, defines the
// element, has its exports and gives the same DOM and editor as the
// source does.
for (const load of LOADS) {
    const { build: name, entry, tool } = load
    property(`the ${name} build works as ${entry} through ${tool}`, {
        id: `every-format-defines-element-${name}-${entry}-${tool}`,
        property: 'every-format-defines-element',
        cases: 20
    }, async tc => {
        const drawn = tc.draw(host, 'host')
        const html = name === 'client' ?
            authored(drawn) :
            await rendered(drawn)
        const module = '<script type="module" src="./entry.js"></script>'
        const probe = '<script type="module">' +
            `import * as m from './entry.js'\n${REPORT}</script>`
        const { exports, ...seen } = await observe(
            html,
            tool === 'none' ? probe : module,
            await sourceFor(load)
        )
        const { exports: _, ...want } = await observe(
            html,
            module,
            `import '${server.url('/sut.js')}'`
        )
        if (!want.defined || !want.rendered || want.errors.length) {
            throw new Error('the reference did not load: ' +
                JSON.stringify(want))
        }
        assert.deepEqual(seen, want)
        assert.deepEqual(exports, exportsOf(ENTRIES[0].elements, name))
    })
}
