import { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import {
    check,
    discard,
    makeConsumer,
    PACKAGE,
    packedPackage,
    tempDir
} from './package/lib.ts'

/**
 * The published types, compiled the way a strict consumer of the packed
 * package would. The consumer has the package and the dependencies it
 * declares, and nothing else.
 */

let base:string
let consumer:string

before(async () => {
    base = tempDir('types')
    consumer = makeConsumer(base, 'consumer', await packedPackage(base))
})

after(() => discard(base))

const BUNDLER:ts.CompilerOptions = {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler
}
const NODE16:ts.CompilerOptions = {
    module: ts.ModuleKind.Node16,
    moduleResolution: ts.ModuleResolutionKind.Node16
}
const NODENEXT:ts.CompilerOptions = {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext
}

/**
 * Compile consumer files in one program. Returns the diagnostics, as
 * `TS<code> <file>: <message>`.
 */
function compile (
    label:string,
    ext:'mts'|'cts',
    sources:Record<string, string>,
    options:ts.CompilerOptions
):string[] {
    const files = Object.entries(sources).map(([name, source]) => {
        const file = path.join(consumer, `${label}-${name}.${ext}`)
        writeFileSync(file, source)
        return file
    })
    const program = ts.createProgram(files, {
        target: ts.ScriptTarget.ES2022,
        lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
        types: [],
        strict: true,
        noEmit: true,
        // Without this a missing stylesheet would compile.
        noUncheckedSideEffectImports: true,
        ...options
    })
    return ts.getPreEmitDiagnostics(program).map(d => {
        const where = d.file ? path.relative(consumer, d.file.fileName) : ''
        return `TS${d.code} ${where}: ` +
            ts.flattenDiagnosticMessageText(d.messageText, ' ')
    })
}

/**
 * Ways a consumer uses an entry that renders. A line that has to be an
 * error shows that the types did not turn into `any`.
 */
const uses = (entry:string) => ({
    render: `import { MdInput } from '${entry}'
        export const html:string = MdInput.render(
            { name: 'body', required: true, 'input-id': 'field' },
            { children: 'text' }
        )
        // @ts-expect-error -- name is a string
        MdInput.render({ name: { not: 'a string' } })`,
    class: `import { MdInput } from '${entry}'
        export const tag:string = MdInput.TAG
        export const el:HTMLElement = new MdInput()`,
    'type-only': `import type { MdInputElement } from '${entry}'
        export function name (el:MdInputElement):string|null {
            return el.name
        }
        export function wrong (el:MdInputElement):number {
            // @ts-expect-error -- name is no number
            return el.name
        }`
})

const hydrateUses = (entry:string) => ({
    class: uses(entry).class,
    'no-render': `import { MdInput } from '${entry}'
        // @ts-expect-error -- the hydrate build has no render
        MdInput.render({})`
})

const CONSUMERS = [
    { id: 'bundler', ext: 'mts', options: BUNDLER },
    { id: 'node16-esm', ext: 'mts', options: NODE16 },
    { id: 'node16-cjs', ext: 'cts', options: NODE16 },
    { id: 'nodenext-esm', ext: 'mts', options: NODENEXT },
    { id: 'nodenext-cjs', ext: 'cts', options: NODENEXT }
] as const

const ENTRIES = { default: PACKAGE, generic: `${PACKAGE}/generic` }

// A strict consumer compiles against the published types, with and
// without a check of the declaration files themselves.
for (const { id, ext, options } of CONSUMERS) {
    check(
        `published-types-resolve-${id}`,
        'published types compile in a strict consumer',
        async () => {
            for (const [name, entry] of Object.entries(ENTRIES)) {
                for (const skipLibCheck of [false, true]) {
                    const label = `${id}-${name}`
                    assert.deepEqual(compile(label, ext, uses(entry), {
                        ...options, skipLibCheck
                    }), [], `${label}, skipLibCheck ${skipLibCheck}`)
                }
            }
        }
    )
}

// The conditions that pick a build for the browser pick its types too.
check(
    'published-types-resolve-conditions',
    'each condition leads to the types of its own build',
    async () => {
        for (const [name, entry] of Object.entries(ENTRIES)) {
            for (const [condition, sources] of Object.entries({
                workerd: uses(entry),
                browser: uses(entry),
                hydrate: hydrateUses(entry)
            })) {
                const label = `${condition}-${name}`
                assert.deepEqual(compile(label, 'mts', sources, {
                    ...BUNDLER, customConditions: [condition]
                }), [], label)
            }
        }
    }
)

// The stylesheets are for bundlers and ES modules.
check(
    'published-types-resolve-css',
    'a side-effect import of a stylesheet compiles',
    async () => {
        const sources = {
            css: `import '${PACKAGE}/css'\n`,
            'min-css': `import '${PACKAGE}/min/css'\n`
        }
        for (const { id, ext, options } of CONSUMERS) {
            if (ext !== 'mts') continue
            const label = `css-${id}`
            assert.deepEqual(compile(label, ext, sources, options), [], label)
        }
        assert.notDeepEqual(
            compile('css-missing', 'mts', {
                css: `import '${PACKAGE}/no-such.css'\n`
            }, BUNDLER),
            [],
            'an import that resolves to nothing should not compile'
        )
    }
)
