/**
 * Write a `.d.cts` file for each CommonJS file in `dist`, from the
 * `.d.ts` file beside it. TypeScript reads `.d.ts` files in this package
 * as ES modules, so `require` needs its own. Run this after the
 * CommonJS build and the declarations.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const siblings = /((?:from|import)\s*\(?\s*['"]\.\/[^'"]+)\.js(['"])/g

// microtags has a CommonJS build, but its types are for ES modules only.
// A CommonJS declaration can name them with a type import that sets the
// resolution mode. An import for side effects has no types to name.
const microtagsEffect = /^import ['"]microtags\/[^'"]+['"];\n/gm
const microtagsNames =
    /^import (?:type )?\{([^}]*)\} from (['"]microtags\/[^'"]+['"]);/gm

const names = readdirSync('dist')
    .filter(file => file.endsWith('.cjs'))
    .map(file => file.slice(0, -'.cjs'.length))

for (const name of names) {
    const types = readFileSync(`dist/${name}.d.ts`, 'utf8')
        .replace(siblings, '$1.cjs$2')
        .replace(microtagsEffect, '')
        .replace(microtagsNames, (_, imported, from) => {
            const list = imported.replace(/\btype /g, '')
            return `import type {${list}} from ${from} ` +
                "with { 'resolution-mode': 'import' };"
        })
    writeFileSync(`dist/${name}.d.cts`, types)
}
