# A build that fails part way leaves a partial `dist` that `npm pack` accepts

- **Property:** `build-emits-complete-artifact-set` -- the package build, with the declared toolchain, succeeds with every declared artifact and leaves no packable partial output on failure
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Low, needs a hand-run `npm pack` or a `file:` install after a failed build
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `build-emits-complete-artifact-set-partial`

## Repro

```sh
CHAOS_REPRO='build-emits-complete-artifact-set-partial=AXicY2IAAi5GBjjFCAABBgAa' node --test test/chaos/package.test.ts
```

## Hegel blob

`AXicY2IAAi5GBjjFCAABBgAa`

Trace: `.scratch/faults/traces/build-emits-complete-artifact-set-partial.hegel.txt`

## Minimal counterexample

```ts
const step_1 = { tool: "esbuild", call: 0 };
const mode_1 = "after";
```

## Observed

One tool call of the build is made to fail. The build exits non-zero, as
it should, but `dist` keeps whatever was written up to then. In the
minimal case that is `index.cjs` and its map. `npm pack` then exits 0 on
that tree.

## Expected

A failed build leaves nothing that can be packed. This is the second
invariant of the catalog entry. The catalog also lists "should a failed
build leave an empty `dist`?" as an open question, so this is a contract
question for the owner before it is a bug.

## Cause

`build` (`package.json:18`) empties `dist` first and writes straight into
it, with no cleanup on failure. `prepublishOnly` guards `npm publish`,
and nothing guards `npm pack`.

## Fault injection

Script: `.scratch/faults/inject/build-emits-complete-artifact-set--partial-dist.ts`. Run it with
`node .scratch/faults/inject/build-emits-complete-artifact-set--partial-dist.ts`. It exits 1 when the
fault reproduces.

The script replaces `esbuild` in the copy's `node_modules/.bin` with
`test/chaos/package/shim.mjs`, which fails a chosen call. It uses the
helpers in `test/chaos/package/lib.ts`.

```ts
/**
 * Fails the second esbuild call of `npm run build` in a throwaway copy
 * of the repo, then asks `npm pack` whether it would accept what is
 * left. Exits 1 when a failed build leaves a packable `dist`.
 */
import path from 'node:path'
import {
    copyRepo,
    discard,
    listFiles,
    npm
} from '../../../test/chaos/package/lib.ts'

const repo = copyRepo('inject-build', {
    tsc: { mend: true },
    esbuild: { failAt: 1, mode: 'before' }
})
try {
    const built = await npm(repo, ['run', 'build'])
    const left = listFiles(path.join(repo.dir, 'dist'))
    const pack = await npm(repo, ['pack', '--dry-run', '--ignore-scripts'])
    console.log(`build exit ${built.code}`)
    console.log(`left in dist: ${left.join(' ') || '(nothing)'}`)
    console.log(`npm pack exit ${pack.code}`)
    process.exitCode =
        built.code !== 0 && left.length && pack.code === 0 ? 1 : 0
} finally {
    discard(repo.base)
}
```

## Notes

Today no injection is needed to get here: the compiler error in
`build-emits-complete-artifact-set.md` leaves such a partial `dist` on
every build. The property steps around that error so that the failing step
is an input: each of the 6 tool calls, before or after it writes. Failing
the very first call before it writes is the one harmless case expected,
since `dist` is still empty then.
