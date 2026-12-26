# demo-preserves-origin-debug-setting

## What led here
example/index.ts:4-8 calls `localStorage.setItem('DEBUG', 'md-input')`
when `DEV || MODE !== 'production'`, else `removeItem('DEBUG')`.
`build-example` (package.json) runs with `--mode staging`, and
`gh-pages.yml` deploys that build (sut-analysis), so the published demo
takes the set branch. The key is per origin, not per path, and a GitHub
Pages org origin is shared by all of that org's project pages
(README links substrate-system.github.io/markdown-input/).

With `DEBUG` matching, the component logs attribute old and new values
(src/index.ts:93) and added child nodes (src/index.ts:64) to the console.
Any other page on that origin using the component inherits that.

## Invariant
Loading the demo does not overwrite or delete a `DEBUG` value it did not
create.

## Evidence
Built the demo in a scratch copy with the `build-example` flags
(`NODE_ENV=development vite --mode staging`). The bundle holds only
`localStorage.setItem("DEBUG", "md-input")`: the set branch is taken
(`DEV` is true because of `NODE_ENV=development`, and `MODE` is
`staging`). A plain `vite build` holds only `removeItem("DEBUG")`, so the
other branch destroys an existing value too.

Ran both builds in headless Chromium 1255 (`exp-oq-d/run.cjs`) with
`DEBUG` seeded to `other-app:*`: the `build-example` page left `md-input`,
the plain build left nothing (`null`). Console output of the component
with `DEBUG='md-input'` was also run (run.mjs): the line for an attribute
change carried the new value verbatim, and the added-node line listed the
node.

Current code: VIOLATED (ran it).

## Instrumentation (all MISSING)
- Workload: seed `DEBUG` with a sentinel, open the built demo, then
  `assertAlways(localStorage.getItem('DEBUG') === sentinel, 'demo page
  leaves the existing DEBUG setting intact')`.
- Related check on a consumer page with no `DEBUG`:
  `assertAlways(componentConsoleLines === 0, 'md-input logs nothing while
  DEBUG is unset')`.

## Antithesis angle
Deterministic. Only needs the demo page in the test server.

## Open Questions

- Is enabling debug logging on the public demo intended? If yes, the
  property narrows to "does not destroy an existing value".
  `(needs human input)`
- Do other apps on that origin use `DEBUG`? Outside this repo; it sets the
  priority. `(needs human input)`

### Investigation Log

#### Is enabling debug logging on the public demo intended?

- Examined: `example/index.ts:4-8`, `package.json` `build-example`, `.github/workflows/gh-pages.yml`, README, `docs/`, the debug package README; built and ran the demo.
- Found: The code enables logging on purpose for anything that is not production mode, and the deployed build uses `--mode staging`. The debug package README says logs are wanted in staging. The README calls the deployed page the live demo.
- Not found: A statement that the public demo is meant to be the logging build, or that overwriting a visitor's value is acceptable.
- Conclusion: Needs human input. The invariant (do not overwrite or delete a value the page did not create) is violated by either branch.

#### Do other apps on that origin use `DEBUG`?

- Examined: The repo only (scope rule). README demo URL.
- Found: The demo is published under a path on `substrate-system.github.io`; storage is per origin.
- Not found: Anything about other pages on that origin.
- Conclusion: Needs human input.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I4: the demo build references `/markdown-input/assets/...`; no command seeded `DEBUG` before opening it. Both are now required of the topology.
