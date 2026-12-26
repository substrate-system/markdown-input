# No release can start: `npm version` stops at the stylelint step

- **Property:** `release-tag-implies-published-version` -- after a release attempt, any pushed tag has a published version built from the tagged commit on the release branch
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, every release is blocked, and nothing is damaged
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-release.test.ts`
- **Test id:** `release-tag-implies-published-version-completes`

## Repro

```sh
CHAOS_REPRO='release-tag-implies-published-version-completes=AAEAAAAACgEAAAAA' node --test test/chaos/package-release.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/release-tag-implies-published-version-completes.hegel.txt`

## Minimal counterexample

```ts
const bump_1 = "patch";
```

## Observed

`npm version patch` in a clean copy, with a working git remote and
registry, exits non-zero in `preversion`. No tag is created and nothing is
pushed. stylelint reports `no-descending-specificity` at
`src/index.css:8`.

## Expected

ADR-007: "`npm version` alone performs a full release". The catalog
mentions this block in passing; here it is run and confirmed.

## Cause

`preversion` (`package.json:21`) runs `stylelint src/*.css`. In
`src/index.css` the selector `md-input` at line 8 comes after
`md-input:not(:defined)` at line 4, which `stylelint-config-standard`
rejects.

## Fault injection

None: no injected fault is needed.

## Notes

This block is what keeps the next report from happening today. Fixing only
the stylesheet exposes `release-tag-implies-published-version--build.md`,
which is worse. CI does not run stylelint, so CI does not show this.
