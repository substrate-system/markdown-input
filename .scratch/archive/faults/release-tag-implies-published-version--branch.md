# If someone else pushed first, the tag is accepted and the branch is rejected

- **Property:** `release-tag-implies-published-version` -- after a release attempt, any pushed tag has a published version built from the tagged commit on the release branch
- **Catalog status:** violated
- **Kind:** chaos
- **Severity:** Medium, a public tag points at a commit that is on no branch
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-release.test.ts`
- **Test id:** `release-tag-implies-published-version-branch`

## Repro

```sh
CHAOS_REPRO='release-tag-implies-published-version-branch=AAMAAAAACgEAAAADAAoBAAAAAAEA' node --test test/chaos/package-release.test.ts
```

## Hegel blob

`AAMAAAAACgEAAAADAAoBAAAAAAEA`

Trace: `.scratch/faults/traces/release-tag-implies-published-version-branch.hegel.txt`

## Minimal counterexample

```ts
const fault_1 = "remote-ahead";
const bump_1 = "patch";
const retry_1 = false;
```

## Observed

Another clone pushes a commit to `main` before the release. `git push
--follow-tags` then updates the refs one by one: the new tag is accepted
and `main` is rejected. The command fails and nothing is published. The
remote is left with `v0.0.1`, whose commit is not on `main`, and which has
no package.

## Expected

A pushed tag is on the release branch and has a published version.

## Cause

`git push --follow-tags` in `postversion` (`package.json:23`) is not
atomic, and no earlier step compares the branch with the remote.

## Fault injection

Script: `.scratch/faults/inject/release-tag-implies-published-version--branch.ts`. Run it with
`node .scratch/faults/inject/release-tag-implies-published-version--branch.ts`. It exits 1 when the
fault reproduces.

The script makes the remote move ahead from a second clone, then runs
`npm version patch`. Everything is in a temp directory.

```ts
/**
 * Runs `npm version patch` in a throwaway copy of the repo after
 * someone else has pushed a commit to the release branch of its bare
 * git remote. Exits 1 when the remote then holds a tag whose commit is
 * not on the branch, or that has no published version.
 */
import { judgeTags, release } from '../../../test/chaos/package/release.ts'

const seen = await release({
    bump: 'patch',
    fault: 'remote-ahead',
    retry: false,
    mend: ['stylelint', 'tsc']
})
console.log(`npm version exit: ${seen.exits[0]}`)
console.log(`publish requests: ${seen.puts}`)
const bad = judgeTags(seen)
for (const line of bad) console.log(line)
process.exitCode = bad.length ? 1 : 0
```

## Notes

The catalog reproduced this with bare git commands. Here the whole `npm
version` run is exercised. The other faults in this property's input
space, a single 503 and a lost publish response, leave a consistent
state. To clean up, the tag has to be deleted from the remote by hand.
