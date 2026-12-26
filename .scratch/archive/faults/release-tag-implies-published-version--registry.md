# A registry failure after the push strands the tag, and a rerun skips the version

- **Property:** `release-tag-implies-published-version` -- after a release attempt, any pushed tag has a published version built from the tagged commit on the release branch
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Low, developer tooling, and repairable by hand with `npm publish`
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-release.test.ts`
- **Test id:** `release-tag-implies-published-version-registry`

## Repro

```sh
CHAOS_REPRO='release-tag-implies-published-version-registry=AAMAAAAACgEAAAADAAoBAAAAAAEA' node --test test/chaos/package-release.test.ts
```

## Hegel blob

`AAMAAAAACgEAAAADAAoBAAAAAAEA`

Trace: `.scratch/faults/traces/release-tag-implies-published-version-registry.hegel.txt`

## Minimal counterexample

```ts
const fault_1 = "down-503";
const bump_1 = "patch";
const retry_1 = false;
```

## Observed

The registry answers 503 to every publish. npm tries 3 times and gives up,
and the release exits 1. By then `v0.0.1` is on the remote. A dropped
connection and a 401 end the same way. In the script, a second `npm
version patch` against a healthy registry then releases `v0.0.2`, and
`v0.0.1` stays without a package.

## Expected

Once a release attempt has ended, the tag has a published version, or no
tag is public.

## Cause

`postversion` (`package.json:23`) pushes the tag before the registry is
asked for anything, and there is no step that retracts or resumes. Running
`npm version` again always bumps first, so it can not repair the version
that was stranded.

## Fault injection

Script: `.scratch/faults/inject/release-tag-implies-published-version--registry.ts`. Run it with
`node .scratch/faults/inject/release-tag-implies-published-version--registry.ts`. It exits 1 when the
fault reproduces.

The script starts a stub registry on 127.0.0.1 that refuses every publish
of the first attempt (`down-503` by default, `reset` or `denied` as an
argument), then releases again with a healthy one. The stub, the git
remote and the isolation from real credentials are in
`test/chaos/package/release.ts`.

```ts
/**
 * Runs `npm version patch` in a throwaway copy of the repo, against a
 * bare git remote on disk and a stub registry on 127.0.0.1 that answers
 * 503 to every publish. Then releases again with a healthy registry.
 * Exits 1 when a pushed tag has no published version.
 *
 * Usage: node <this file> [down-503|reset|denied]
 */
import { judgeTags, release } from '../../../test/chaos/package/release.ts'
import type { ReleaseFault } from '../../../test/chaos/package/release.ts'

const seen = await release({
    bump: 'patch',
    fault: (process.argv[2] ?? 'down-503') as ReleaseFault,
    retry: true,
    mend: ['stylelint', 'tsc']
})
console.log(`npm version exits: ${seen.exits.join(', then ')}`)
for (const { tag, published } of seen.tags) {
    console.log(`${tag}: pushed, ${published ? '' : 'NOT '}published`)
}
process.exitCode = judgeTags(seen).length ? 1 : 0
```

## Notes

stylelint and the compiler are mended here, so the registry is the only
thing that can fail. A single 503 is survived, because npm retries, and so
is a publish whose answer is lost: the version is in the registry even
though the command fails.

The reviewer also raised that this scoped package sets no
`publishConfig.access`, so a first publish might be restricted and be
refused after the tag is pushed. UNVERIFIED. npm sends `access: null`
(read in its `libnpmpublish`), so the real registry decides, and the stub
cannot stand in for that. The documentation of the npm used here (12.2.3) says new
packages default to public, which speaks against it.
