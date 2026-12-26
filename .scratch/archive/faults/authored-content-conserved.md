# Text written directly inside the element is deleted on first render

- **Property:** `authored-content-conserved` -- after the first render of a complete element, every authored element and every text that is not blank is present exactly once, in order.
- **Catalog status:** violated
- **Kind:** logic
- **Severity:** High, the natural payload of a markdown input disappears with no error
- **Engines:** chromium: reproduced, webkit: reproduced
- **Test file:** `test/chaos/rerender-content.test.ts`
- **Test id:** `authored-content-conserved`

## Repro

```sh
CHAOS_REPRO='authored-content-conserved=AXicY2NgYGBkZOBiBNIMLCDSACQChFAxAAXFAFY=' node --test test/chaos/rerender-content.test.ts
```

## Hegel blob

`AXicY2NgYGBkZOBiBNIMLCDSACQChFAxAAXFAFY=`

Trace: `.scratch/faults/traces/authored-content-conserved.hegel.txt`

## Minimal counterexample

```
const children_1 = [{ kind: "text", text: "0" }];
const example_1 = null;
const route_1 = "detached";
```

## Observed

`<md-input>` holding one text node renders its template and nothing else.
The property lists the authored nodes found inside the element: expected
`['~0~0']` (the text `0` with the test's `~0~` tag), found `[]`. No error is
thrown. It happens on all four routes: built with DOM calls, `innerHTML`,
upgrade of parsed markup, and a cloned template.

## Expected

The text is still in the element after the render. The doc comment on
`#slotted` (`src/index.ts:38-41`) promises "the light DOM children as they
were authored, captured before the first render replaces them", and the
README calls this a component "for editing markdown text". No document says
outright that text is a supported child, see the open question.

## Cause

`src/index.ts:53` captures `this.children`, which holds elements only. Text
nodes are never recorded, and the `innerHTML` assignment at
`src/index.ts:102` then replaces every child node. A fix has to decide what
authored text means: initial markdown value, or one more slotted node.

## Fault injection

None: no injected fault is needed.

## Notes

- Comments are lost the same way. The catalog leaves them out, so the
  property does not count them.
- Siblings that step around this fault:
  `authored-content-conserved--paragraph.md` and
  `authored-content-conserved--example-markup.md`.
- `authored-content-conserved--no-overwrite` (500 cases) and
  `authored-content-conserved--moving-child` (300 cases, a child that moves
  or removes its host from its own `connectedCallback`) pass.
- Question for the owner: is authored text meant to be the initial value?
