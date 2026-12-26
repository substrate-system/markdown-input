# consumer-install-runtime-deps

## What led here

Protocol contracts lens. ADR-001 states that the runtime dependency sits
in `dependencies` so consumers get it transitively. Checked every bare
import in the shipped files against `package.json`.

## Code

- `src/index.ts:2` imports `@substrate-system/debug`; it is listed only
  in `devDependencies`.
- `dist/index.js` and `dist/index.cjs` keep it external.
  `dist/index.min.js` bundles it.
- None of the declared dependencies depends on it: checked
  `web-component` 0.0.56, `markdown-area` 0.0.5,
  `markdown-toolbar-element` 2.2.3, `microtags` 0.1.12, so hoisting
  would not supply it.

## Observed (run)

Consumer directory holding the packed tarball plus the declared
dependency closure: esbuild bundling `import
'@substrate-system/markdown-input'` failed with `Could not resolve
"@substrate-system/debug"`; Node `import` failed the same way.
VIOLATED. The README's main usage line does not work from a clean
install.

The closure was copied from the repo's `node_modules` rather than
installed from a registry (no installs allowed here), so registry
version selection was not exercised.

## Failure scenario

Every consumer using a bundler without having `debug` for other reasons
gets a build failure. A consumer who happens to have it gets an
unpinned, untested version.

## Instrumentation

MISSING from the codebase (per existing-assertions.md).

- Node step: install the packed tarball into an empty project, bundle
  each JS export, `assertAlways(bundleSucceeded)`, message "md-input
  consumer bundle resolves every runtime import from declared
  dependencies".

## Antithesis angle

Deterministic, no faults. Run once per build. The test container must
use an isolated install (no access to the repo's `node_modules`, which
contains dev dependencies and would hide the defect).

## Open Questions

- Does the test environment have registry access at image build time?
  It decides whether the check does a real install or assembles the
  dependency closure by hand. `(needs human input)`
- Should debug be a runtime dependency, or be removed from shipped code?
  Either satisfies the property, so the invariant does not depend on the
  answer. `(needs human input)`

## Additional evidence (focus: Version Compatibility)

- Because debug is undeclared, the consumer's copy has no version
  constraint. A hoisted debug with a different export shape would throw at
  the top-level `Debug('md-input')` call (`src/index.ts:3`), before
  `define()` (reasoning, not run). The `require` path already fails this
  way with 0.9.68 (see every-format-defines-element).
- With debug present, Node `import` next needs debug's own dependency
  `supports-color`, so the closure in a hand-assembled layout must include
  it.

### Investigation Log

#### Does the test environment have registry access at image build time?

- Examined: `deployment-topology.md`, `.npmrc`, CI workflows,
  `.github/workflows/nodejs.yml`.
- Found: the topology puts the packed tarball in the image and states
  the packaging checks need no network after that. CI runs `npm install`
  against a registry. `.npmrc` sets only `package-lock=false`.
- Not found: anything about where or how an Antithesis image would be
  built.
- Conclusion: needs human input.

#### Should debug be a runtime dependency, or be removed from shipped code?

- Examined: ADR-001, ADR-007, README, `package.json` history
  (`git log -p`), `src/index.ts`.
- Found: `@substrate-system/debug` has been in `devDependencies` since
  the initial commit. ADR-001 discusses only `web-component` as a runtime
  dependency.
- Not found: any statement about debug in shipped code.
- Conclusion: needs human input. The property holds under either fix.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I8: the dependency closure must be resolved at image build time.
