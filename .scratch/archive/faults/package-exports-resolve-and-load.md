# `require` of every minified subpath names a file that is never built

- **Property:** `package-exports-resolve-and-load` -- every declared `exports` specifier and condition pair names a file that ships
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, only the `require` side of the minified subpaths
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `package-exports-resolve-and-load`

## Repro

```sh
CHAOS_REPRO='package-exports-resolve-and-load=AAIAAAAACgEAAAAHAAoBAAAAAA==' node --test test/chaos/package.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAAHAAoBAAAAAA==`

Trace: `.scratch/faults/traces/package-exports-resolve-and-load.hegel.txt`

## Minimal counterexample

```ts
const pair_1 = {
    specifier: "@substrate-system/markdown-input/min/index",
    condition: "require",
    target: "./dist/index.min.cjs",
};
const resolver_1 = "node";
```

## Observed

`require.resolve('@substrate-system/markdown-input/min/index')` in a
consumer project fails with MODULE_NOT_FOUND: the map points at
`dist/index.min.cjs`, which is not in the tarball. `import` of the same
specifier works. `./index.min`, which the `./*` pattern accepts, has the
same gap. Both resolvers tried, Node and esbuild, are in the input space.

## Expected

Every specifier and condition the `exports` map declares names a shipped
file. ADR-007 says `exports` picks the right format automatically.

## Cause

`package.json:33-36` declares `"require": "./dist/*.min.cjs"`, and no
script writes a `.min.cjs`: `build-esm:min` (`package.json:16`) uses
`--format=esm` only. ADR-007 lists no minified CommonJS variant, so the
declaration looks like the wrong half.

## Fault injection

None: no injected fault is needed.

## Notes

Every other declared pair resolves
(`package-exports-resolve-and-load-not-min-cjs` passes). The pairs are
read from the packed `package.json` and the shipped files, so a new
export is covered without touching the test.
