# Loading the package in Node throws `document is not defined`

- **Property:** `every-format-defines-element` -- every shipped JS format, loaded as a consumer would, evaluates, registers `md-input`, exports `MarkdownInput` and renders the same DOM
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Medium, breaks server rendering and any Node tool that imports the package
- **Engines:** chromium: not run, webkit: not run (Node only)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `every-format-defines-element-node`

## Repro

```sh
CHAOS_REPRO='every-format-defines-element-node=AAEAAAAACgEAAAAA' node --test test/chaos/package.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/every-format-defines-element-node.hegel.txt`

## Minimal counterexample

```ts
const entry_1 = "esm";
```

## Observed

`import '@substrate-system/markdown-input'` in a plain Node process ends
with `ReferenceError: document is not defined`. The import has no other
side effect in that process.

## Expected

The import completes. ADR-007 names a Node script that calls `require()` as
a reason to ship CommonJS, and the catalog has this as its second
invariant. No document says whether a DOM is assumed, so the owner may
decide that Node is out of scope.

## Cause

The base class touches the DOM while its modules load:
`node_modules/@substrate-system/web-component/dist/util.js:16` runs
`document.querySelector.bind(document)`, and `index.js` there extends
`window.HTMLElement`. The `if (!window) return` guard in `define()` is
never reached. The cause is upstream.

## Fault injection

None: no injected fault is needed.

## Notes

With a few stand-in DOM globals (`test/chaos/package/dom-stub.mjs`) both ES
module files load in Node (`every-format-defines-element-node-dom`
passes), so the missing DOM is the only obstacle for them. CommonJS then
fails as in `every-format-defines-element--cjs-interop.md`.
