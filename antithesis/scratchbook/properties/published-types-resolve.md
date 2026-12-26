# published-types-resolve

## What led here

Protocol contracts lens. ADR-007 line 17 says ESM ships "with `.d.ts`
declarations", the README carries a "types" badge, and `src/index.ts`
augments `HTMLElementTagNameMap` for consumers.

## Code

- `package.json` has no `types` field and no `types` export condition.
- `tsc` writes declarations to `dist/src/index.d.ts`, not beside
  `dist/index.js`.

## Observed (run)

Consumer file importing the class and doing
`document.createElement('md-input').example = 'x'`, TypeScript from the
repo's `node_modules`, `--strict`, `moduleResolution` bundler, nodenext
and node16: each reported TS7016 (no declaration file) and TS2339
(`example` does not exist on `HTMLElement`). VIOLATED.

In a throwaway copy, adding a `types` condition pointing at
`dist/src/index.d.ts` made the bundler-resolution compile pass, so the
declaration content itself was usable there. Other modes were not rerun.

## Instrumentation

MISSING from the codebase (per existing-assertions.md).

- Node step: compile a fixture consumer against the packed tarball,
  `assertAlways(diagnostics.length === 0)`, message "md-input published
  types compile in a strict consumer".

## Antithesis angle

Deterministic, no faults; a CI check is equally good.

## Open Questions

- Which `moduleResolution` modes and consumer module kinds are supported?
  It decides the fixture matrix. A start is `bundler`, `nodenext` and
  `node16` with an ESM consumer; a CommonJS consumer depends on whether
  CJS is supported (see every-format-defines-element). `(partial: the
  repo compiles itself with Bundler; no doc states consumer modes)`

## Additional evidence (focus: Version Compatibility)

Run separately: TypeScript 6.0.3, `bundler` and `nodenext`, a type-only
use of `MarkdownInput` against a hand-assembled consumer layout. TS7016 in
both.

## Additional evidence (open question pass): after adding `types`

TypeScript 6.0.3, throwaway consumer (`exp-oq-e/t` in the session
scratchpad), build copy of the working tree, `--strict`.

| Resolution, consumer file | As shipped | With `types` condition added |
|---|---|---|
| bundler, `.ts` | TS7016 | pass |
| nodenext, `.mts` | TS7016 | pass |
| node16, `.mts` | TS7016 | pass |
| nodenext, `.cts` using `require` | TS7016 | pass |
| node16, `.cts` using `require` | TS7016 | TS1471 |

The last cell means a `types` condition alone does not serve a `node16`
CommonJS consumer: the single declaration file is read as ESM because the
package is `"type": "module"`. A fixture matrix that includes that case
needs CommonJS declarations as well.

### Investigation Log

#### Which `moduleResolution` modes are supported?

- Examined: `tsconfig.json`, `tsconfig.build.json`, README, ADR-007,
  `package.json`; compiled the fixtures in the table above.
- Found: the repo uses `moduleResolution: Bundler`. ADR-007 promises
  `.d.ts` declarations without naming a mode. As shipped, every mode
  tried fails.
- Not found: a stated list of supported modes or consumer module kinds.
- Conclusion: partial.
