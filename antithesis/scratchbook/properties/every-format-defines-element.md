# every-format-defines-element

## What led here

Version compatibility lens. The package ships one source in three module
formats and tells consumers any of them will do: README.md:35-48 (ESM and
`require`), ADR-007 ("the right format is picked automatically"). No test
loads any built output; `test/index.ts` imports from `src`.

## Code

- `package.json` `build-cjs`, `build-esm`, `build-esm:min`, and
  `exports["."]`.
- `package.json` has `"type": "module"`. esbuild therefore emits the CJS
  interop call `__toESM(require("@substrate-system/debug"), 1)` in
  `dist/index.cjs`. The second argument forces `default` to be the whole
  `module.exports` object.
- `@substrate-system/debug` CJS builds export `{ __esModule, createDebug,
  default }`, so `(0, import_debug.default)("md-input")` calls an object.
  The call is at module top level (`src/index.ts:3`), before `define()`.

## Scope

This property owns evaluation and behavior of the shipped JS files.
Whether each declared `exports` specifier resolves to a shipped file is
owned by package-exports-resolve-and-load.

## Property

Every shipped JS format, loaded in a browser the way a consumer would
load it, finishes module evaluation, registers `md-input`, exports
`MarkdownInput`, and renders the same DOM for the same input.

## Observed (run)

Headless Chromium, build of the working tree. Markup
`<md-input example="hi"><span>a</span></md-input>`.

| Load path | Result |
|---|---|
| `dist/index.min.js` as module script | defined, renders, accessor present |
| `dist/index.js` bundled by esbuild | same DOM as min |
| `dist/index.cjs` bundled by esbuild via `require` | page error `(0 , import_debug.default) is not a function`; element never defined |
| `dist/index.js` unbundled, no import map | bare specifier error (expected for an unbundled build, not counted) |
| one bundle using both `import` and `require` | same TypeError; the ESM copy had already defined the element, but the entry script never ran its own body |

In Node with a minimal fake `window`/`document`, `require` of the package
failed with the same TypeError and `import` succeeded. So the failure is
independent of the bundler. In Node with no fake DOM it is masked by
`document is not defined`.

Node with all dependencies present and no fake DOM: both `import` and
`require` throw `document is not defined`; the ESM stack points at
`web-component/dist/util.js:16`. The `typeof window` guard in `define()`
is never reached.

ADR-007 line 8 names a Node script that calls `require()` as a consumer
the CJS build is for, and README.md advertises `require`. That is a
claim to test, and the current code fails it.

Current code: VIOLATES for CJS. The cause (the `type: module` interop
flag) is from reading the emitted code, not from a rebuild with the flag
changed. Only `@substrate-system/debug` 0.9.68 was exercised.

## Surface parity and the rename

ESM and min export exactly `MarkdownInput` (read from the emitted
`export` statements); CJS defines the same single key in its export
object. The class was renamed from `Example` in the uncommitted working
tree. `git tag` is empty, the version is 0.0.0 and CHANGELOG.md has no
entries, so nothing in the repo shows a released `Example` export that
this would break. A parity check against the expected name set
`['MarkdownInput']` covers a future accidental rename.
`docs/GLOSSARY.md:42` still says `Example` is exported; that is a doc
statement, not something to test.

## Instrumentation

All MISSING from the codebase (per existing-assertions.md). Workload only:
one page per format, then
`assertAlways(defined && sameDom && exportNamesMatch && noPageError,
'every shipped module format defines md-input with identical behavior')`
with the format name in details. The CJS case needs a prebuilt consumer
bundle in the workload image. A SUT-side assertion cannot help, since the
failing format dies before component code runs.

A separate Node step, also MISSING, for the ADR-007 claim:
`assertAlways(!loadThrew, 'md-input import and require complete in Node
without throwing', {format})`. It is kept apart from the browser check so
that dropping Node support removes one assertion and leaves the other.

## Open Questions

- Is CJS meant to work in a browser bundle? It matters because Node cannot
  load the package at all, so a CJS bundle for the browser is the only way
  `require` could work today. If CJS is to be dropped, the property
  narrows to ESM and min, and the README and ADR-007 claims are what is
  wrong. `(partial: README advertises require and ADR-007 promises the
  right format is picked; neither names a browser bundle using require)`
- Must loading in Node without a DOM (SSR, tooling) succeed? If not, the
  Node assertion is dropped or runs with a DOM supplied. `(partial:
  ADR-007 names Node require() as a consumer; nothing says whether a DOM
  is expected to be present)`

## Related properties

package-exports-resolve-and-load asserts that each declared export
resolves to a shipped file. This property starts from there: the file
evaluates, registers the element and behaves the same across formats.

## Additional evidence (focus: Protocol Contracts)

Independently rerun: `dist/index.cjs` bundled with esbuild and imported
in headless Chromium threw `(0 , import_debug.default) is not a
function`, and `customElements.get('md-input')` stayed undefined.

### Investigation Log

#### Is CJS meant to work in a browser bundle?

- Examined: README "API" and "Common JS", ADR-007, `package.json`
  `exports` and `build-cjs`.
- Found: README.md shows `require('@substrate-system/markdown-input')`.
  ADR-007 says "A bundler wants ESM, a Node script may still
  `require()`" and that `exports` picks the right format automatically.
  A bundler that sees `require` takes the `require` condition, so the
  CJS file does reach browser bundles.
- Not found: a statement that a browser bundle of the CJS build is a
  supported use, or that it is not.
- Conclusion: partial.

#### Is loading in Node (SSR, test tooling) supported?

- Examined: README, ADR-007, ADR-008, `src/index.ts`,
  `web-component/dist/index.js:153` (`typeof window` guard in `define`).
- Found: ADR-007 context names Node `require()`. The base class has a
  `window` guard, but `dist/util.js` touches `document` at module
  evaluation, before the guard. ADR-008 concerns tests in this repo, not
  consumers.
- Not found: any mention of SSR or of a DOM-less load in this repo's
  docs.
- Conclusion: partial. Added as a second assertion for the documented
  claim.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I4: per-format pages must be served over HTTP (prebuilt into `assets` or from a local server in `workload`).
