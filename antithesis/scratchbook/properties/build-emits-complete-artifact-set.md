# build-emits-complete-artifact-set

## What led here

Version compatibility lens, toolchain version axis. `typescript` is
`^6.0.2` and no lockfile is tracked, while `tsconfig.build.json` sets no
`rootDir`. ADR-007 promises four build variants.

Deterministic packaging check, no fault or timing dimension.

## Code

`package.json` scripts: `build` is an `&&` chain
`build-cjs -> build-esm -> build-esm:min -> build-css -> build-css:min`,
after `rm -rf ./dist/*`. `build-esm` ends with
`tsc --emitDeclarationOnly --project tsconfig.build.json --outDir dist`.

## Observed

- Run: that `tsc` command with TypeScript 6.0.3 (output redirected to a
  scratch directory) reports TS5011 and exits 2.
- By reading here, reported as run in sut-analysis.md F8: the chain then
  stops, so `index.min.js`, `index.css` and `index.min.css` are missing and
  `dist` is left partial.

Current code: VIOLATES under TypeScript 6.0.3.

`package.json` declares `typescript: ^6.0.2`, so the failing toolchain is
the one the repo itself asks for. This is a defect in the build
configuration, not an unsupported compiler, and the check needs no
version matrix: build with what the declared range installs.

## Failure scenario

CI stops before lint and tests. `npm publish` is blocked by
`prepublishOnly`. `npm pack` does not run that hook, so it could package
the partial `dist` (not run).

## Instrumentation

MISSING from the codebase (per existing-assertions.md). A build step on a
copy of the repo:
`assertAlways(exit === 0 && allArtifactsExist, 'package build exits zero and emits every declared artifact')`.

## Open Questions

- Should a failed build leave an empty `dist`? It decides whether the
  second assertion below (no partial `dist`) is wanted. `(needs human
  input)`

## Additional evidence (focus: Lifecycle Transitions)

Ran it on a scratch copy of the current tree
(`exp-pd-lifecycle/pkg`): `npm run build` exited 2 (TS5011 in
`build-esm`), leaving `index.js`, `index.cjs`, their maps, `meta.json`
and `dist/src/`, with no `index.min.js`, `index.css` or `index.min.css`.
`npm pack --dry-run` on that half-built tree then succeeded (10 files).
So the failure part way is not sticky: `prepublishOnly` guards
`npm publish`, but nothing guards `npm pack` (or a `file:` or link
install), and the leftover `dist` looks plausible. A distinct check for
the same harness, MISSING from the codebase:
`assertAlways(buildExit === 0 || distEmpty, 'failed package build leaves
no partial dist to pack')`. Whether an all-or-nothing `dist` is wanted is
listed under Open Questions.

### Investigation Log

#### Which TypeScript versions should the build support?

- Examined: `package.json`, `git log -p package.json`, `.npmrc`,
  `.github/workflows/nodejs.yml`, `tsconfig.build.json`, installed
  `typescript` 6.0.3.
- Found: the declared range is `^6.0.2`. No lockfile is tracked, so CI
  installs the newest 6.x.
- Not found: any other statement of supported versions.
- Conclusion: resolved. The declared range is the supported toolchain.
  6.0.2 itself was not run.

#### Should a failed build leave an empty `dist`?

- Examined: `package.json` scripts, ADR-007, README.
- Found: `build` empties `dist` first and has no cleanup on failure.
  ADR-007 says publishing unbuilt code "takes deliberate effort", which
  covers `npm publish` through `prepublishOnly`, not `npm pack` or a
  `file:` install.
- Not found: any statement about partial output.
- Conclusion: needs human input.
