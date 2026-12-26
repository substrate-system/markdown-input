# `qsa` is typed as one element but returns a NodeList

- **Property:** `published-types-resolve` -- a strict TypeScript consumer of the packed package compiles with the published types
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Medium, correct code fails to compile and wrong code compiles
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/package-types.test.ts`
- **Test id:** `published-types-resolve-helpers`

## Repro

```sh
CHAOS_REPRO='published-types-resolve-helpers=AAIAAAAACgEAAAABAAoBAAAAAA==' node --test test/chaos/package-types.test.ts
```

## Hegel blob

`AAIAAAAACgEAAAABAAoBAAAAAA==`

Trace: `.scratch/faults/traces/published-types-resolve-helpers.hegel.txt`

## Minimal counterexample

```ts
const helper_1 = "qsa";
const selector_1 = "li";
```

## Observed

On a real element, `el.qsa('li')` returns a NodeList. Assigning it to
`NodeListOf<Element>` fails with TS2322, and assigning it to
`Element|null` compiles.

## Expected

The declared return type describes the returned value. The free function
`qsa` in the same package is typed correctly, as `NodeListOf`.

## Cause

Upstream: `qsa` in
`node_modules/@substrate-system/web-component/dist/index.d.ts` is declared
with the return types of `qs`. `MarkdownInput` inherits it. `qs` itself is
right.

## Fault injection

None: no injected fault is needed.

## Notes

Raised by the swarm's reviewer; it is not a separate entry in the catalog. The compile checks use the tarball with a `types`
condition added, because as shipped the consumer sees no types at all.
