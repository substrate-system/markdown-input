# Importing the stylesheet from TypeScript is a compile error

- **Property:** `published-types-resolve` -- a strict TypeScript consumer of the packed package compiles with the published types
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, a documented import fails under TypeScript 6 defaults
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-types.test.ts`
- **Test id:** `published-types-resolve-css`

## Repro

```sh
CHAOS_REPRO='published-types-resolve-css=AXicY2IAAi5GBgQFAAEFABk=' node --test test/chaos/package-types.test.ts
```

## Hegel blob

`AXicY2IAAi5GBgQFAAEFABk=`

Trace: `.scratch/faults/traces/published-types-resolve-css.hegel.txt`

## Minimal counterexample

```ts
const subpath_1 = "css";
const mode_1 = "bundler";
```

## Observed

`import '@substrate-system/markdown-input/css'` in a strict TypeScript 6
file fails with TS2882: no module or type declarations for the side-effect
import. The import does resolve at run time.

## Expected

An import that `exports` declares can be written in TypeScript. The
TypeScript used is the version this repo itself asks for.

## Cause

`./css` and `./min/css` (`package.json:31-32`) point at `.css` files with no
declaration beside them, and TypeScript 6 checks side-effect imports by
default. The usual ambient `declare module '*.css'`, which Vite and others
supply, does not help: the specifier ends in `/css`, not `.css`.

## Fault injection

None: no injected fault is needed.

## Notes

Found while widening the types property, not in the catalog. Checked by
hand with `tsc`: adding the ambient `*.css` declaration still gives
TS2882, and `--noUncheckedSideEffectImports false` makes it pass. The test
uses the tarball with the `types` condition, so this is not the fault in
`published-types-resolve.md`.
