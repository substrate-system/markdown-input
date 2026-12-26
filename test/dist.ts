/**
 * The built package in Node. `npm run test:dist` builds first. The
 * bundle is piped to `node -`, so paths start at the working directory,
 * which npm sets to the root of the repo.
 */
import { test } from '@substrate-system/tapzero'
import { spawnSync } from 'node:child_process'
import {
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
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = realpathSync(process.cwd())
const DIST = join(ROOT, 'dist')
const NAME = '@substrate-system/md-input'
const MANIFEST = JSON.parse(
    readFileSync(join(ROOT, 'package.json'), 'utf8')
)

/** All that shipped code may import, and all that it installs. */
const RUNTIME = [
    '@preact/signals-core',
    '@substrate-system/markdown-area',
    'microtags'
]

/** Each entry, with the module in `dist` that holds each build. */
const ENTRIES = [
    {
        path: '.',
        name: NAME,
        server: 'server',
        client: 'index',
        hydrate: 'hydrate'
    },
    {
        path: './generic',
        name: `${NAME}/generic`,
        server: 'generic-server',
        client: 'generic',
        hydrate: 'generic-hydrate'
    }
]

/**
 * A consumer's file. The last call is an error only while the types
 * resolve, so it fails the check if `MdInput` turns into `any`.
 */
const consumer = (name:string) => `
    import { MdInput } from '${name}'

    export const html:string = MdInput.render({})
    // @ts-expect-error -- name is a string
    MdInput.render({ name: { not: 'a string' } })
`

/** The stylesheet is for bundlers, so only an ES module imports it. */
const withCss = (name:string) => `
    import '${NAME}/css'
    ${consumer(name)}
`

/** The hydrate build's types say that it has no render statics. */
const hydrateConsumer = (name:string) => `
    import { MdInput } from '${name}'

    export const tag:string = MdInput.TAG
    export const host:HTMLElement = new MdInput()
    // @ts-expect-error -- there is no render
    MdInput.render({})
    // @ts-expect-error -- there is no renderParts
    MdInput.renderParts({})
`

interface Consumer {
    file:string;
    code:(name:string) => string;
    module:string;
    resolution:string;
    conditions?:string[];
}

const CONSUMERS:Consumer[] = [
    {
        file: 'index.ts',
        code: withCss,
        module: 'esnext',
        resolution: 'bundler'
    },
    {
        file: 'index.mts',
        code: withCss,
        module: 'node16',
        resolution: 'node16'
    },
    {
        file: 'index.cts',
        code: consumer,
        module: 'node16',
        resolution: 'node16'
    },
    {
        file: 'hydrate.ts',
        code: hydrateConsumer,
        module: 'esnext',
        resolution: 'bundler',
        conditions: ['hydrate']
    }
]

test('the build emits a module and types for each source module', t => {
    const names = readdirSync(join(ROOT, 'src'))
        .filter(file => file.endsWith('.ts'))
        .map(file => basename(file, '.ts'))

    t.ok(names.includes('index'), 'should find the source modules')
    for (const name of names) {
        t.ok(inDist(name + '.js'), `should emit ${name}.js`)
        t.ok(inDist(name + '.d.ts'), `should emit ${name}.d.ts`)
    }
})

test('the build emits both stylesheets', t => {
    t.ok(inDist('index.css'), 'should emit index.css')
    t.ok(inDist('index.min.css'), 'should emit index.min.css')
})

for (const { path, name, server, client, hydrate } of ENTRIES) {
    const rendering = [
        { condition: null, file: `dist/${server}.js` },
        { condition: 'workerd', file: `dist/${server}.js` },
        { condition: 'browser', file: `dist/${client}.js` }
    ]

    for (const { condition, file } of rendering) {
        const flags = condition ? ['--conditions', condition] : []

        test(`${path} under ${condition ?? 'no condition'}`, t => {
            const loaded = runModule(`
                const { MdInput } = await import('${name}')
                report({
                    url: import.meta.resolve('${name}'),
                    render: typeof MdInput.render,
                    renderParts: typeof MdInput.renderParts,
                    output: typeof MdInput.render({})
                })
            `, flags)

            t.equal(fromRoot(loaded.url), file,
                `should resolve to ${file}`)
            t.equal(loaded.render, 'function', 'should have render')
            t.equal(loaded.renderParts, 'function',
                'should have renderParts')
            t.equal(loaded.output, 'string', 'should render a string')
        })
    }

    test(`${path} under hydrate has no render code`, t => {
        const loaded = runModule(`
            const { MdInput } = await import('${name}')
            report({
                url: import.meta.resolve('${name}'),
                element: typeof MdInput,
                render: 'render' in MdInput,
                renderParts: 'renderParts' in MdInput,
                support: Symbol.for('microtags.render') in globalThis
            })
        `, ['--conditions', 'hydrate'])

        t.equal(fromRoot(loaded.url), `dist/${hydrate}.js`,
            `should resolve to dist/${hydrate}.js`)
        t.equal(loaded.element, 'function', 'should export the element')
        t.equal(loaded.render, false, 'should not have render')
        t.equal(loaded.renderParts, false, 'should not have renderParts')
        t.equal(loaded.support, false,
            'should not register render support')
    })

    test(`every condition of ${path} has its own types`, t => {
        const targets = conditionTargets(MANIFEST.exports[path])

        t.ok(targets.length > 0, 'should find the conditions')
        for (const { path, target } of targets) {
            t.ok(isFile(target.types), `${path} should have types`)
            t.ok(isFile(target.default), `${path} should have a module`)
        }
    })

    test(`require() of ${path} loads the server build`, t => {
        const loaded = runCommonJs(`
            const { MdInput } = require('${name}')
            report({
                file: require.resolve('${name}'),
                render: typeof MdInput.render,
                output: typeof MdInput.render({})
            })
        `)

        t.equal(relative(ROOT, loaded.file), `dist/${server}.cjs`,
            'should resolve to the server build')
        t.equal(loaded.render, 'function', 'should have render')
        t.equal(loaded.output, 'string', 'should render a string')
    })

    test(`only the server build of ${path} has CommonJS files`, t => {
        t.ok(inDist(`${server}.cjs`), `should emit ${server}.cjs`)
        t.ok(inDist(`${server}.d.cts`), `should emit ${server}.d.cts`)
        for (const build of [client, hydrate]) {
            t.ok(!inDist(`${build}.cjs`), `should not emit ${build}.cjs`)
            t.ok(!inDist(`${build}.d.cts`),
                `should not emit ${build}.d.cts`)
        }
    })
}

test('main and types name files that exist', t => {
    t.ok(isFile(MANIFEST.main), 'should have the main file')
    t.ok(isFile(MANIFEST.types), 'should have the types file')
})

test('every minified file loads, and none is a server build', t => {
    const names = readdirSync(DIST)
        .filter(file => file.endsWith('.min.js'))
        .map(file => basename(file, '.min.js'))

    t.deepEqual(
        names.sort(),
        ENTRIES.flatMap(entry => [entry.client, entry.hydrate]).sort(),
        'should have the client and hydrate builds'
    )
    const clients = ENTRIES.map(entry => entry.client)
    for (const name of names) {
        const loaded = runModule(`
            const min = await import('${NAME}/min/${name}')
            report({
                element: typeof min.MdInput,
                render: 'render' in min.MdInput
            })
        `)
        t.equal(loaded.element, 'function', `should load min/${name}`)
        t.equal(loaded.render, clients.includes(name),
            'should have render in the client build only')
    }
})

test('the minified files are ES modules only', t => {
    t.throws(
        () => runCommonJs(`report(require.resolve('${NAME}/min/index'))`),
        /ERR_PACKAGE_PATH_NOT_EXPORTED/,
        'should not resolve for require'
    )
})

test('the stylesheets resolve and have types', t => {
    for (const path of ['css', 'min/css']) {
        const url = runModule(
            `report(import.meta.resolve('${NAME}/${path}'))`
        )
        t.ok(isFile(fromRoot(url)), `should resolve ${path} to a file`)
        t.ok(isFile(MANIFEST.exports[`./${path}`].types),
            `should have types for ${path}`)
    }
})

test('the manifest resolves', t => {
    const loaded = runCommonJs(
        `report(require('${NAME}/package.json').name)`
    )
    t.equal(loaded, NAME, 'should load package.json')
})

test('a module resolves by its explicit path', t => {
    const url = runModule(
        `report(import.meta.resolve('${NAME}/server'))`
    )
    const file = runCommonJs(
        `report(require.resolve('${NAME}/server'))`
    )

    t.equal(fromRoot(url), 'dist/server.js', 'should resolve for import')
    t.equal(relative(ROOT, file), 'dist/server.cjs',
        'should resolve for require')
})

for (const { path, name } of ENTRIES) {
    for (const consumer of CONSUMERS) {
        const { file, code, module, resolution, conditions } = consumer

        test(`${file} of ${path} type-checks under ${resolution}`, t => {
            const dir = tempDir()
            try {
                installPackage(dir)
                writeFileSync(join(dir, file), code(name))
                writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
                    compilerOptions: {
                        module,
                        moduleResolution: resolution,
                        customConditions: conditions,
                        target: 'es2022',
                        lib: ['es2022', 'dom', 'dom.iterable'],
                        types: [],
                        strict: true,
                        noEmit: true,
                        noUncheckedSideEffectImports: true
                    },
                    files: [file]
                }))
                const result = spawnSync(process.execPath, [
                    join(ROOT, 'node_modules/typescript/bin/tsc'),
                    '-p',
                    dir
                ], { encoding: 'utf8' })

                t.equal(result.stdout, '', 'should report no errors')
                t.equal(result.status, 0, 'should exit 0')
            } finally {
                rmSync(dir, { recursive: true })
            }
            t.ok(!existsSync(dir), 'should remove the project')
        })
    }
}

test('a build that fails leaves no dist', t => {
    const dir = tempDir()
    try {
        copyRepo(dir)
        writeFileSync(join(dir, 'src/broken.ts'),
            'export const broken:string = 1\n')
        const result = spawnSync('npm', ['run', 'build'], {
            cwd: dir,
            encoding: 'utf8'
        })

        t.ok(result.stdout.includes('src/broken.ts'),
            'should report the type error')
        t.notEqual(result.status, 0, 'should exit non-zero')
        t.ok(!existsSync(join(dir, 'dist')), 'should remove dist')
    } finally {
        rmSync(dir, { recursive: true })
    }
})

test('the runtime dependencies are what shipped code imports', t => {
    t.deepEqual(Object.keys(MANIFEST.dependencies).sort(), RUNTIME,
        'should depend on the three packages')

    const imported = new Set<string>()
    for (const file of readdirSync(DIST)) {
        if (!file.endsWith('.js')) continue
        const code = readFileSync(join(DIST, file), 'utf8')
        bareImports(code).forEach(name => imported.add(name))
    }
    t.deepEqual([...imported].sort(), RUNTIME,
        'should import those packages and no others')
})

test('the default entry does not load preact', t => {
    const urls = loadedUrls(NAME)

    t.ok(fromPackage(urls, '@preact/signals-core').length > 0,
        'should load the signal engine')
    t.deepEqual(fromPackage(urls, 'preact'), [],
        'should not load preact')
})

test('the generic entry loads no signal engine', t => {
    const urls = loadedUrls(`${NAME}/generic`)

    t.ok(fromPackage(urls, 'microtags').length > 0,
        'should load microtags')
    t.deepEqual(fromPackage(urls, '@preact/signals-core'), [],
        'should not load Preact signals')
})

const EDITOR_NAME = '@substrate-system/markdown-area'

for (const names of [[NAME, EDITOR_NAME], [EDITOR_NAME, NAME]]) {
    test(`${names.join(' and then ')} share an engine`, t => {
        const loaded = runModule(`
            import { registerHooks } from 'node:module'
            const engines = []
            registerHooks({
                resolve (specifier, context, nextResolve) {
                    const result = nextResolve(specifier, context)
                    if (specifier === '@preact/signals-core') {
                        engines.push({
                            from: context.parentURL,
                            url: result.url
                        })
                    }
                    return result
                }
            })
            await import('${names[0]}')
            await import('${names[1]}')
            const { MdInput } = await import('${NAME}')
            report({ engines, html: MdInput.render({ name: 'a' }) })
        `)
        const engines:{ from:string, url:string }[] = loaded.engines
        const importers = engines.map(({ from }) => from)

        t.ok(importers.some(url => fromRoot(url).startsWith('dist/')),
            'should import the engine from md-input')
        t.ok(fromPackage(importers, EDITOR_NAME).length > 0,
            'should import the engine from markdown-area')
        t.equal(new Set(engines.map(({ url }) => url)).size, 1,
            'should resolve both imports to one file')
        t.equal(loaded.html.match(/<markdown-area[\s>]/g)?.length, 1,
            'should render one editor')
    })
}

/** The modules that an import loads in a fresh Node process. */
function loadedUrls (name:string):string[] {
    return runModule(`
        import { registerHooks } from 'node:module'
        const urls = []
        registerHooks({
            load (url, context, nextLoad) {
                urls.push(url)
                return nextLoad(url, context)
            }
        })
        await import('${name}')
        report(urls)
    `)
}

function fromPackage (urls:string[], name:string):string[] {
    return urls.filter(url => url.includes(`/node_modules/${name}/`))
}

interface Target {
    types?:string;
    default?:string;
}

/**
 * The innermost objects of an exports entry, each with the conditions
 * that lead to it. A bare string is a target that has no types.
 */
function conditionTargets (
    entry:string|Record<string, any>,
    path = '.'
):{ path:string, target:Target }[] {
    if (typeof entry === 'string') {
        return [{ path, target: { default: entry } }]
    }
    if ('default' in entry) return [{ path, target: entry }]

    return Object.entries(entry).flatMap(([condition, value]) => {
        return conditionTargets(value, `${path} ${condition}`)
    })
}

/** The names of the packages that an ES module imports. */
function bareImports (code:string):string[] {
    const imports = /\b(?:from|import)\s*\(?\s*["']([^"'.][^"']*)["']/g

    return Array.from(code.matchAll(imports), ([, path]) => {
        const parts = path.split('/')
        return parts.slice(0, path.startsWith('@') ? 2 : 1).join('/')
    })
}

/**
 * Run a module in a fresh Node process and return what it passes to
 * `report()`. Conditions are fixed for a whole process.
 */
function runModule (code:string, flags:string[] = []):any {
    return runNode(['--input-type=module', ...flags], code)
}

/**
 * The same for CommonJS. Node can `require()` an ES module by default,
 * which would hide a file that is not CommonJS.
 */
function runCommonJs (code:string):any {
    return runNode([
        '--input-type=commonjs',
        '--no-experimental-require-module'
    ], code)
}

function runNode (flags:string[], code:string):any {
    const script = `
        const report = data => console.log(JSON.stringify(data))
        ${code}
    `
    const result = spawnSync(process.execPath, [...flags, '-e', script], {
        cwd: ROOT,
        encoding: 'utf8'
    })
    if (result.status !== 0) throw new Error(result.stderr)
    return JSON.parse(result.stdout)
}

function tempDir ():string {
    return realpathSync(mkdtempSync(join(tmpdir(), 'md-input-')))
}

/**
 * Put the built package in a project as npm would: its published files,
 * with links to its dependencies beside it.
 */
function installPackage (dir:string):void {
    const modules = join(dir, 'node_modules')
    const target = join(modules, NAME)

    mkdirSync(target, { recursive: true })
    cpSync(DIST, join(target, 'dist'), { recursive: true })
    cpSync(join(ROOT, 'package.json'), join(target, 'package.json'))

    for (const name of Object.keys(MANIFEST.dependencies)) {
        const link = join(modules, name)
        mkdirSync(dirname(link), { recursive: true })
        symlinkSync(join(ROOT, 'node_modules', name), link)
    }
}

/** What a build reads, with a link to the installed packages. */
function copyRepo (dir:string):void {
    const sources = [
        'src',
        'scripts',
        'package.json',
        'tsconfig.json',
        'tsconfig.build.json'
    ]
    for (const name of sources) {
        cpSync(join(ROOT, name), join(dir, name), { recursive: true })
    }
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'))
}

function fromRoot (url:string):string {
    return relative(ROOT, fileURLToPath(url))
}

function isFile (path?:string):boolean {
    return !!path && existsSync(join(ROOT, path))
}

function inDist (file:string):boolean {
    return existsSync(join(DIST, file))
}
