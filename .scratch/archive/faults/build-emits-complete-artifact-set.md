# `npm run build` exits 2 and never emits the minified JS or any CSS

- **Property:** `build-emits-complete-artifact-set` -- the package build, with the declared toolchain, succeeds with every declared artifact and leaves no packable partial output on failure
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, CI and `npm publish` both stop here
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `build-emits-complete-artifact-set`

## Repro

```sh
CHAOS_REPRO='build-emits-complete-artifact-set=AAEAAAAACgEAAAAA' node --test test/chaos/package.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/build-emits-complete-artifact-set.hegel.txt`

## Minimal counterexample

```ts
const dist_1 = "absent";
```

## Observed

`npm run build` in a clean copy of the repo exits 2. The compiler prints
TS5011 ("rootDir" must be set explicitly). `dist` is left with
`index.js`, `index.cjs`, their maps, `meta.json` and `dist/src/`.
`index.min.js`, `index.css` and `index.min.css` are missing. What `dist`
held before the build makes no difference.

## Expected

Exit 0 and all the variants ADR-007 lists: CJS, ESM with declarations,
minified ESM, and both stylesheets. `package.json` asks for
`typescript: ^6.0.2` and 6.0.3 is installed, so this is the supported
toolchain.

## Cause

`tsconfig.build.json:1-7` extends `tsconfig.json` with no `rootDir`, and
TypeScript 6 makes that an error when the output layout depends on it.
The `build-esm` script (`package.json:15`) ends with `tsc`, and `build`
(`package.json:18`) is an `&&` chain, so the three later steps never run.
A fix has to decide where declarations should land, `dist/index.d.ts` or
`dist/src/index.d.ts`, which also bears on
`published-types-resolve.md`.

## Fault injection

None: no injected fault is needed.

## Notes

With only the compiler's exit code ignored, the build is complete and
stale files are removed (`build-emits-complete-artifact-set-past-tsc`
passes, 3 distinct cases). The compiler does write its declarations
before it fails. 3 prior states of `dist` are in the input space.

`.github/workflows/nodejs.yml` runs the build before lint and tests, so
CI is expected to fail at the same step (not run).
