# Text inside a `style` or other raw-text child becomes live markup

- **Property:** `captured-content-reparse-adds-no-active-nodes` -- rendering activates nothing that was inert as authored
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, content set through `textContent` can run script
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/serialization-tree.test.ts`
- **Test id:** `captured-content-reparse-adds-no-active-nodes-raw-text`

## Repro

```sh
CHAOS_REPRO='captured-content-reparse-adds-no-active-nodes-raw-text=AXicY2YAAi5GEMnCAGczAgABkwAf' node --test test/chaos/serialization-tree.test.ts
```

## Hegel blob

`AXicY2YAAi5GEMnCAGczAgABkwAf`

Trace: `.scratch/faults/traces/captured-content-reparse-adds-no-active-nodes-raw-text.hegel.txt`

## Minimal counterexample

```ts
const child_1 = {
    k: "el",
    ns: "html",
    tag: "style",
    attrs: [],
    kids: [
        {
            k: "text",
            text: "</style><img src=\"/probe.png\" onerror=\"__chaos.fire('hidden')\">",
        },
    ],
};
```

## Observed

The probe did not run in an element with an undefined name. In `<md-input>` its
`onerror` ran.

## Expected

Content that is inert in any other element stays inert. A host that fills a node
through `textContent` has done the safe thing.

## Cause

`connectedCallback` stores each child as `outerHTML` (`src/index.ts:53-55`) and
`render` parses the strings again through `innerHTML` (`src/index.ts:101-108`).
HTML serialization writes the text of raw-text elements unescaped, so a closing
tag inside it takes effect on the second parse.

## Fault injection

None: no injected fault is needed.

## Notes

The generator covers `style`, `xmp`, `iframe`, `noembed`, `noframes`, `noscript`
and a JSON `script`. This route needs nodes built with DOM APIs; page markup alone
is `captured-content-reparse-adds-no-active-nodes--parsed-markup.md`. Text and
attributes that serialization escapes pass (`...-escaped`).
