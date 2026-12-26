# The CommonJS build throws while it loads and never defines `md-input`

- **Property:** `every-format-defines-element` -- every shipped JS format, loaded as a consumer would, evaluates, registers `md-input`, exports `MarkdownInput` and renders the same DOM
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, an advertised format does not work at all
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `every-format-defines-element`

## Repro

```sh
CHAOS_REPRO='every-format-defines-element=AAMAAAAACgEAAAAFAQABAA==' node --test test/chaos/package.test.ts
```

## Hegel blob

`AAMAAAAACgEAAAAFAQABAA==`

Trace: `.scratch/faults/traces/every-format-defines-element.hegel.txt`

## Minimal counterexample

```ts
const load_1 = { entry: "cjs", tool: "esbuild" };
const markup_1 = "<md-input></md-input>";
```

## Observed

A page that loads a bundle of
`require('@substrate-system/markdown-input')` gets
`TypeError: (0 , import_debug.default) is not a function`.
`customElements.get('md-input')` stays undefined, nothing is exported and
the element is left as authored. The same page loading the source renders
normally.

## Expected

The same definition, exports and DOM as the source. README "Common JS"
shows this `require` call, and ADR-007 says the right format is picked
automatically.

## Cause

`src/index.ts:3` calls the default export of `@substrate-system/debug` at
module top level. Because `package.json:3` says `"type": "module"`,
esbuild emits `__toESM(require("@substrate-system/debug"), 1)` in
`dist/index.cjs`, and that flag makes `default` the whole
`module.exports` object, not its `default` property. The call throws
before `MarkdownInput.define()` (`src/index.ts:111`) is reached.

## Fault injection

None: no injected fault is needed.

## Notes

The consumer in this test has `@substrate-system/debug` installed, to step
around `consumer-install-runtime-deps.md`. Without it, the bundle fails
earlier. The emitted rolldown bundle has the same interop flag (read, by
hand), so this is not specific to esbuild as the consumer's bundler.

All ES module loads agree with the source on DOM, exports and errors
(`every-format-defines-element-esm` passes): `index.js` through two
bundlers, and `index.min.js` directly and through two bundlers.
