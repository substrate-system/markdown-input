# A release pushes its tag first and builds after, so a failing build strands the tag

- **Property:** `release-tag-implies-published-version` -- after a release attempt, any pushed tag has a published version built from the tagged commit on the release branch
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, each attempt leaves a public tag with no package
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-release.test.ts`
- **Test id:** `release-tag-implies-published-version`

## Repro

```sh
CHAOS_REPRO='release-tag-implies-published-version=AXicY2YAAi5GBgTFyAAAAU0AGw==' node --test test/chaos/package-release.test.ts
```

## Hegel blob

`AXicY2YAAi5GBgTFyAAAAU0AGw==`

Trace: `.scratch/faults/traces/release-tag-implies-published-version.hegel.txt`

## Minimal counterexample

```ts
const fault_1 = "none";
const bump_1 = "patch";
const retry_1 = false;
```

## Observed

With the stylelint step passed and nothing injected, `npm version patch`
commits, tags `v0.0.1` and pushes both. `npm publish` then runs the build,
which exits 2, and the release fails. The remote holds `v0.0.1`; the
registry received 0 publish requests.

## Expected

A tag on the remote has a published version. ADR-007 describes `npm
version` as one full release. It also records the order "tag, push, build,
publish", so this property disagrees with a written decision.

## Cause

`postversion` (`package.json:23`) is `git push --follow-tags && npm
publish`, and the build runs only inside `npm publish`, through
`prepublishOnly` (`package.json:24`). Nothing before the push builds. The
build fails today for the reason in
`build-emits-complete-artifact-set.md`. A fix has to decide what must be
proven before the tag becomes public.

## Fault injection

None: no injected fault is needed.

## Notes

The release ran for real, in a repo copy, against a bare git remote on disk
and a stub registry on 127.0.0.1. stylelint still runs there, and only its
exit code is ignored (`release-tag-implies-published-version--stylelint.md`).

No release step runs `npm test`, so a component that fails its test can be
released. Whether that is intended is an open question in the catalog.
