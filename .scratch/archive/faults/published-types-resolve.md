# TypeScript consumers get no types for the package

- **Property:** `published-types-resolve` -- a strict TypeScript consumer of the packed package compiles with the published types
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, blocks strict TypeScript users, no effect at run time
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-types.test.ts`
- **Test id:** `published-types-resolve`

## Repro

```sh
CHAOS_REPRO='published-types-resolve=AXicY2EAAi5GBgTFCGMAAAJmACc=' node --test test/chaos/package-types.test.ts
```

## Hegel blob

`AXicY2EAAi5GBgTFCGMAAAJmACc=`

Trace: `.scratch/faults/traces/published-types-resolve.hegel.txt`

## Minimal counterexample

```ts
const mode_1 = "bundler";
const ext_1 = "mts";
const skipLibCheck_1 = false;
const use_1 = "class";
```

## Observed

A strict consumer file that imports `MarkdownInput` fails with TS7016:
there is no declaration file for the module, although the tarball holds
one. The evidence file for this property also records TS2339 for
`document.createElement('md-input').example`.

## Expected

The import compiles. ADR-007 says the ESM build ships "with `.d.ts`
declarations".

## Cause

`package.json` has no `types` field and no `types` condition in `exports`
(`package.json:26-41`), and `tsc` writes the declarations to
`dist/src/index.d.ts`, not next to `dist/index.js` where TypeScript would
look by itself.

## Fault injection

None: no injected fault is needed.

## Notes

The input space is 3 resolution modes, 2 consumer module kinds,
`skipLibCheck` on and off, and 4 ways to use the package.

With a `types` condition added to a copy of the tarball, every ES module
consumer compiles, also with `skipLibCheck` off
(`published-types-resolve-found-esm` passes). What is still wrong after
that is in `published-types-resolve--node16-cjs.md`,
`published-types-resolve--css.md` and
`published-types-resolve--query-helpers.md`.
