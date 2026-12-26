# Comment data inside a child becomes live markup

- **Property:** `captured-content-reparse-adds-no-active-nodes` -- rendering activates nothing that was inert as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, comment data can run script
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `captured-content-reparse-adds-no-active-nodes-comment`

## Repro

```sh
CHAOS_REPRO='captured-content-reparse-adds-no-active-nodes-comment=AXicY2YAAi5GEMnCAGczAgABkwAf' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AXicY2YAAi5GEMnCAGczAgABkwAf`

Trace: `.scratch/faults/traces/captured-content-reparse-adds-no-active-nodes-comment.hegel.txt`

## Minimal counterexample

```ts
const child_1 = {
    k: "el",
    ns: "html",
    tag: "div",
    attrs: [],
    kids: [
        {
            k: "comment",
            text: "--><img src=\"/probe.png\" onerror=\"__chaos.fire('hidden')\">",
        },
    ],
};
```

## Observed

The probe did not run in an element with an undefined name. In `<md-input>` its
`onerror` ran.

## Expected

A comment stays a comment. `createComment` accepts any data and never runs it.

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
Comment data is serialized unescaped, so `-->` inside it ends the comment on the
second parse.

## Fault injection

None: no injected fault is needed.

## Notes

Found with raw-text elements left out of the generator. Needs DOM APIs.
