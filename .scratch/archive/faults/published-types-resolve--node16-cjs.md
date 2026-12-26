# Even with a `types` condition, a `node16` CommonJS consumer does not compile

- **Property:** `published-types-resolve` -- a strict TypeScript consumer of the packed package compiles with the published types
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** Low, hidden behind `published-types-resolve.md` and limited to one consumer kind
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package-types.test.ts`
- **Test id:** `published-types-resolve-found`

## Repro

```sh
CHAOS_REPRO='published-types-resolve-found=AXicY2EAAi5GIMEEoRgZoXwGAAKSACo=' node --test test/chaos/package-types.test.ts
```

## Hegel blob

`AXicY2EAAi5GIMEEoRgZoXwGAAKSACo=`

Trace: `.scratch/faults/traces/published-types-resolve-found.hegel.txt`

## Minimal counterexample

```ts
const mode_1 = "node16";
const ext_1 = "cts";
const skipLibCheck_1 = false;
const use_1 = "class";
```

## Observed

The tarball is patched with a `types` condition for `dist/src/index.d.ts`.
A `.cts` file under `moduleResolution: node16` then fails with TS1479: the
declaration file is an ES module and cannot be reached with `require`.

## Expected

A consumer that takes the `require` condition finds matching types. The
package declares that condition and the README advertises `require`. No
document says which resolution modes are supported.

## Cause

The one declaration file is read as an ES module because `package.json:3`
says `"type": "module"`. The build writes no CommonJS declarations
(`.d.cts`) for `dist/index.cjs`.

## Fault injection

None: no injected fault is needed.

## Notes

This does not reproduce on the package as shipped, where the missing types
hide it. The patch is applied to a temp copy in the test's `before` hook.
The question only matters if CommonJS stays supported, see
`every-format-defines-element--cjs-interop.md`.
