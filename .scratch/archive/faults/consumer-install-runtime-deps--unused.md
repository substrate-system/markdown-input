# Three of four runtime dependencies are never imported by shipped code

- **Property:** `consumer-install-runtime-deps` -- every runtime import in the shipped files is satisfied by the declared dependencies
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, probably unfinished scaffold; costs install size only
- **Engines:** chromium: not run, webkit: not run (no browser is involved)
- **Test file:** `test/chaos/package.test.ts`
- **Test id:** `consumer-install-runtime-deps-unused`

## Repro

```sh
CHAOS_REPRO='consumer-install-runtime-deps-unused=AAEAAAAACgEAAAAA' node --test test/chaos/package.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAA`

Trace: `.scratch/faults/traces/consumer-install-runtime-deps-unused.hegel.txt`

## Minimal counterexample

```ts
const dependency_1 = "@github/markdown-toolbar-element";
```

## Observed

The shipped `index.js` and `index.cjs` import only
`@substrate-system/web-component` and `@substrate-system/debug`. The
declared dependencies `@github/markdown-toolbar-element` (the shrunk
case), `@substrate-system/markdown-area` and `microtags` are not imported
by any of them.

## Expected

A runtime dependency is used at run time. Ordinary expectation of the
`dependencies` field, no document promises it.

## Cause

`package.json:42-47` declares them, and `src/index.ts:1-2` has the only two
imports. `README.md` says the component builds on `markdown-area`, so
these look like dependencies of code that is not written yet.

## Fault injection

None: no injected fault is needed.

## Notes

Raised by the swarm's reviewer; it is not a separate entry in the catalog. It checks one dependency per case and Hegel reports the
first; the other two were confirmed from the list of imports in the error.

In the hand-assembled install the three packages and what they need take
about 8.5 MB of disk, next to 0.4 MB for `web-component`. `microtags` also
declares an optional peer `preact@^11.2.0`. A consumer on Preact 10 might
get a peer conflict from it at install time (not run, no registry).
