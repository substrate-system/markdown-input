# package-exports-resolve-and-load

## What led here

Protocol contracts lens. `package.json` `exports` is the public module
contract. ADR-007 lines 21-24 say it picks the right format automatically
and list `./min/*` as a subpath export. README.md:35 says the package
"exposes ESM and common JS".

## Scope

This property owns resolution: every declared (specifier, condition)
pair names a file that ships. Whether a resolved JS file evaluates, in a
browser or in Node, and what it then does, is owned by
every-format-defines-element and is not asserted here.

## Code

- `package.json` `exports`: `.`, `./css`, `./min/css`, `./min/*`
  (`import` -> `*.min.js`, `require` -> `*.min.cjs`), `./*`.
- No build script emits `.min.cjs` (`build-esm:min` is ESM only).
- Base class `dist/util.js` and `dist/index.js` touch `document` and
  `window.HTMLElement` at module evaluation.

## Observed (run)

`npm pack --ignore-scripts` of the throwaway build, extracted into an
empty consumer with only declared dependencies (copied, not installed),
Node 26.

| Specifier | import | require |
|---|---|---|
| `.` | ok | ok (resolves) |
| `./css`, `./min/css` | ok | ok |
| `./index` | ok | ok |
| `./min/index` | ok | MODULE_NOT_FOUND |

The `./*` pattern also accepts specifiers such as
`/index.css` or `/package.json` and maps them to files that do not exist
(`dist/index.css.js`); no document claims those, so they are not part of
the property.

VIOLATED: `require` of `./min/index`.

`require` of `./index.min` also fails to resolve (MODULE_NOT_FOUND),
through the `./*` pattern; `import` succeeds.

ADR-007 line 17 lists four variants and the only minified one is ESM
(`.min.js`); no script builds a `.min.cjs`. So the `require` condition of
`./min/*` is a declaration with nothing planned behind it: the declaration
is the defective part, not a missing build output.

Note: the repo's own `npm run build` currently stops in `build-esm`
(see build-emits-complete-artifact-set), so the throwaway build was made
by other means.

## Instrumentation

All MISSING from the codebase (per existing-assertions.md). This is a
packaging check run by a Node step in the client container after packing.

- For each declared (specifier, condition) pair:
  `assertAlways(resolvedFileExists)`, message "md-input declared export
  resolves to a shipped file", details carry the pair.

Loading each resolved JS target is checked in
every-format-defines-element.

## Antithesis angle

None from fault injection. It is deterministic and needs to run once per
build. A plain CI check would find the same thing.

## Open Questions

- None

### Investigation Log

#### Is loading in Node (SSR, test tooling) supported?

- Examined: README "API", ADR-007, `package.json` `exports`.
- Found: this is a question about evaluation, not resolution.
- Conclusion: moved to every-format-defines-element, which investigates
  and records it.

#### Is the `require` condition of `./min/*` meant to exist?

- Examined: ADR-007, `package.json` scripts and `exports`, README
  "pre-built".
- Found: ADR-007 line 17 names the build variants: CJS, ESM, minified
  bundled ESM and CSS. `build-esm:min` uses `--format=esm` only. The
  README pre-built section copies `.min.js` and `.min.css` only.
- Not found: any script, doc or comment that plans a `.min.cjs`.
- Conclusion: resolved. No minified CJS variant is intended by the docs;
  the declared condition is wrong. The property (every declared pair
  resolves) is unchanged and currently violated.
