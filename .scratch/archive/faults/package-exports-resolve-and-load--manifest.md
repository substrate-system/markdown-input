# The package manifest cannot be resolved through the package name

- **Property:** `package-exports-resolve-and-load` -- every declared `exports` specifier and condition pair names a file that ships
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, affects tools that read a dependency manifest
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `package-exports-resolve-and-load-manifest`

## Repro

```sh
CHAOS_REPRO='package-exports-resolve-and-load-manifest=AXicY2IAAi5GBgQFAAEFABk=' node --test test/chaos/package.test.ts
```

## Hegel blob

`AXicY2IAAi5GBgQFAAEFABk=`

Trace: `.scratch/faults/traces/package-exports-resolve-and-load-manifest.hegel.txt`

## Minimal counterexample

```ts
const condition_1 = "import";
const resolver_1 = "node";
```

## Observed

`import.meta.resolve('@substrate-system/markdown-input/package.json')`
maps to `dist/package.json.js`, and `require.resolve` of it to
`dist/package.json.cjs`. Neither file exists, so `require` gives
MODULE_NOT_FOUND.

## Expected

A tool can read the manifest of an installed package by name. Many
bundler plugins and version checks do. This is an ordinary expectation,
no document in the repo promises it.

## Cause

The catch-all pattern `./*` (`package.json:37-40`) captures
`./package.json` and appends an extension. Without the pattern, Node would
answer ERR_PACKAGE_PATH_NOT_EXPORTED, which tools tend to handle; with it
the error looks like a broken install.

## Fault injection

None: no injected fault is needed.

## Notes

Raised by the swarm's reviewer; it is not a separate entry in the catalog. The same pattern turns `/index.css`, `/index.js`
and `/dist/index.js` into MODULE_NOT_FOUND (checked by hand with
`require.resolve`). Those are not reported, since nothing claims them.
