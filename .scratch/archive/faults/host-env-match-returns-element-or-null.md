# `MarkdownInput.match` throws for `document`, `window` and other event targets

- **Property:** `host-env-match-returns-element-or-null` -- `MarkdownInput.match(node)` returns the nearest `md-input` or `null`.
- **Catalog status:** not in catalog
- **Kind:** logic
- **Severity:** Low, delegated event handlers can hit it, and the declared parameter type is `HTMLElement`
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/host-env-base-class.test.ts`
- **Test id:** `host-env-match-any-target`

## Repro

```sh
CHAOS_REPRO='host-env-match-any-target=AAEAAAAACgEAAAAI' node --test test/chaos/host-env-base-class.test.ts
```

## Hegel blob

`AAEAAAAACgEAAAAI`

Trace: `.scratch/faults/traces/host-env-match-any-target.hegel.txt`

## Minimal counterexample

```
const kind_1 = "document";
```

## Observed

`MarkdownInput.match(document)` throws a `TypeError`. The property also draws
`window`, a detached text node, a shadow root, text directly inside a shadow
root, a fragment, the doctype and an `AbortSignal`.

## Expected

`null`, since none of them is inside an `md-input` element. The function
handles nodes without `matches` on purpose, so it is meant for more than
elements.

## Cause

For a node without `matches` it continues with `parentElement`
(`node_modules/@substrate-system/web-component/dist/util.js:19`) and calls
`matches` on the result (`:20`) without checking that there is one.

## Fault injection

None: no injected fault is needed.

## Notes

- A reviewer in the swarm raised this. The cause is upstream, in
  `@substrate-system/web-component`, not in `src/`.
- Elements, and text or comments inside elements, give the right answer
  (`host-env-match-inside-elements` passes).
