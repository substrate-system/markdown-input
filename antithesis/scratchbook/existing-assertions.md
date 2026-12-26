---
sut_path: /Users/nick/code/markdown-input
commit: 73a30d8a274b2542f65778d4a2e9b7c87337c534
updated: 2026-12-23
external_references: []
---

# Existing Antithesis Assertions

## Summary

The codebase has no existing Antithesis instrumentation. Every
assertion suggested in the property catalog and in the evidence files
is therefore **missing**, not present or partially present.

The scan ran on a working tree with uncommitted changes
(`src/index.ts`: class renamed from `Example` to `MarkdownInput`;
`package.json`: `@hegeldev/hegel` added to `devDependencies`). Those
changes are part of the commit named above, and the scan was repeated
against it with the same result.

## What was scanned

Search terms, case-insensitive: `antithesis`, `assert_always`,
`assertAlways`, `assert_sometimes`, `assert_reachable`,
`assert_unreachable`, `alwaysOrUnreachable`.

Files searched: every `.ts`, `.js`, `.json`, `.html`, `.yml` and `.md`
file in the repo, excluding `node_modules/`, `.git/`, `.claude/` and
`.agents/` (the last two hold agent skills, not SUT code).

## Results

| File | Line | Assertion type | Message |
|---|---|---|---|
| (none) | | | |

Outside `antithesis/` itself (this scratchbook, which is research
output and also excluded), the only match for `antithesis` is
`skills-lock.json`, which records
the installed `antithesis-research` agent skill. It is tooling
metadata, not instrumentation.

No Antithesis SDK package is installed: there is no
`node_modules/@antithesishq/` directory, and `package.json` lists no
Antithesis dependency.

## Related, non-Antithesis checks

- `test/index.ts` holds one tapzero test (`t.ok(el)` after
  `waitFor('md-input')`). It is a plain test assertion, not an SDK
  assertion.
- `@hegeldev/hegel` (a property-based testing library) is in
  `devDependencies` but nothing in the repo imports it yet.

## Assumptions

- The Antithesis JavaScript SDK, if adopted, would be imported from an
  `@antithesishq/*` package. No other SDK naming was searched for.

## Open Questions

- None.
