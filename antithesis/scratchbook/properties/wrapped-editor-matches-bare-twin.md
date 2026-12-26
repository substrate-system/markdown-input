# Wrapped editor matches bare twin

## What led here

`evaluation/wildcard.md` W4 and W2: every content property in the catalog
is stated over the scaffold's DOM, and none over the text a user sees and
submits. The README says `md-input` "builds on" `markdown-area`, a
form-associated editor that is installed (0.0.5) and that `src/index.ts`
does not import. The property can still run today if the workload supplies
the editor as a slotted child.

## Property statement

For any sequence of host operations and typing, a named `markdown-area`
inside `<md-input>` and a twin inside a plain `<div>`, put through the same
sequence, agree on:

- `value`
- `defaultValue`, and so what `form.reset()` restores
- the full ordered list of `FormData` entries of the owning form

## Code paths

- `src/index.ts:52-56`: children are captured once, as `outerHTML`.
- `src/index.ts:101-108`: every connect rebuilds them with `innerHTML`, so
  the editor becomes a new node.
- `node_modules/@substrate-system/markdown-area/dist/element.js`: the value
  is the host's `textContent`; `extractDefault` takes the default value from
  that text at setup; `_defaultValue`, the custom validity message and undo
  history live in a closure and a `WeakMap` keyed by the node (`wasSetUp`).
  A move of the same node keeps them. A new node starts from its text.

This gives two distinct losses:

1. Reconnect: the new editor comes from the snapshot taken at first
   connect, so the value goes back to the authored text.
2. Late first render: the snapshot is taken after typing, so the typed text
   is serialized and `value` survives, but it also becomes `defaultValue`.
   A later form reset no longer restores the authored text.

## What was run

Directory (temporary):
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-gap-editor-twin/`.
`md.js` is `src/index.ts` at 73a30d8 bundled with the `build-esm:min`
flags, `ma.js` is `markdown-area` bundled with esbuild. Pages came over HTTP
from an ephemeral port. Text was typed with real key events. The two
wrappers sat in two forms on one page. Engines: headless Chromium 159
(revision 1255) and WebKit 27.2 (revision 2388).

### Named scenarios (`a.cjs`, run twice)

"Same" means all compared fields were equal. Both engines agreed on every
row except `moveBefore`, which this WebKit build does not support.

| Operations | `md-input` against `div` |
|---|---|
| type | same |
| type, reset | same |
| type, set `example` | same |
| type, toggle `disabled` on an ancestor fieldset in place | same |
| type, then clone (with or without reset), or reparse | same (see "Attribution") |
| type, move | value and entry `orig`; twin `orig typed` |
| type, `moveBefore` (Chromium) | as for move |
| type, remove, reinsert | as for move |
| type, move into a disabled fieldset | value `orig`; twin `orig typed`; no entries on either side |
| set `value` by script, move | `orig`; twin `script` |
| set `defaultValue`, move, reset | `orig`; twin `newdef` |
| set `name`, move | entry `body=orig`; twin `renamed=orig` |
| set `disabled` on the editor, move | submits `body=orig`; twin submits nothing |
| `setCustomValidity`, move | valid; twin invalid |
| type, define `md-input` | `value` same; `defaultValue` `orig typed`; twin `orig` |
| type, define `md-input`, reset | `orig typed`; twin `orig` |
| script sets default `D` and value `V`, define `md-input`, reset | `V`; twin `D` |
| no typing, either definition order | same |
| content with three leading newlines, editor defined first | `\nhi`; twin `\n\nhi` |

### How many `FormData` entries

- Two: the host moves the editor out of the wrapper into the form, then
  moves the wrapper. The snapshot brings the editor back, and the form
  submits `body=orig typed` and `body=orig`. The twin submits one entry.
- Zero: `md-input` captured a `label` first, the host appended the editor
  later, the user typed, the wrapper moved. The editor is gone, and nothing
  is submitted. The twin submits `orig typed`.
- One where there should be none: the host removes the editor, then moves
  the wrapper. The editor returns and submits.

### Definition during parsing (`c.cjs`, one run per engine)

The document was sent in two chunks split inside the editor's text, and
`md-input` was defined between them. The value and the single entry were
`first xxx ` in `md-input` and `first xxx second` in the `div`. The rest of
the text is lost without an error.

### The fallback textarea

`markdown-area` documents a child `<textarea>` as a working form field
before its script loads. With text typed into it, `md-input` defined and
`markdown-area` never delivered, `FormData` went back to `orig`; the twin
kept `orig typed`. When `markdown-area` was defined first, both twins fell
back to `orig`: the editor reads `defaultValue` from the textarea.

### Random sequences (`c.cjs`)

60 seeded sequences of up to 8 operations, compared after every operation,
stopped at the first difference. Operations: type, set `value`, set
`defaultValue`, set `name`, move, remove and reinsert, reset, clone, wrap in
fieldset, toggle fieldset, set `example`, define `md-input`.

| Pair | Diverged |
|---|---|
| `div` against `div` (control) | 0 of 60, 480 steps |
| `md-input` against `div` | 27 of 60 |

The counts were the same in both engines. First differing operation:
reinsert 9, wrap in fieldset 7, late definition 6, move 5. No clone, reset,
`example` or typing step was ever first. The control shows that the oracle
itself did not produce differences.

### Undo

Typing, moving, typing and undoing (`e.cjs`) ended at the authored text in
both wrappers. That sequence does not show whether history was lost, so
nothing is claimed about undo.

## Verdict

Violated by the current code, in both engines.

## Attribution: `md-input` or `markdown-area`?

- The twin removes the editor's own behavior from the result. Anything
  `markdown-area` does alike in both wrappers cancels, right or wrong.
  Two examples where both sides changed the user's state: a clone or
  reparse makes the typed text the new default, and the editor drops text
  typed into its fallback textarea. This property says nothing about them.
- A difference is caused by the wrapper. In every failing row the cause was
  `md-input` replacing the node or dropping it.
- The visible form of a difference still depends on the editor. Losing one
  leading newline comes from the editor's trim rule applied a second time.
  An editor that serialized its default would hide the `defaultValue` row.
- So this checks that `md-input` is transparent, not that the editor works.
  A run that passes does not validate `markdown-area`.
- Overlap: the move row has the same cause as
  `live-form-state-survives-render`, the late row with leading newlines the
  same as `slotted-component-load-order`, and the zero-entry row the same as
  `post-capture-changes-survive-rerender`. What is new is the oracle, which
  names no template structure, plus `defaultValue`, reset and entry count.

## If `md-input` later renders the editor itself

Keep the property and change the twin to a bare `<markdown-area>` with the
same authored text, name and attributes.

- Apply host operations to the `<md-input>` and to the bare editor.
- Read the form side from the owning form, which needs no knowledge of
  `md-input` internals. Read `value` and `defaultValue` through whatever API
  `md-input` publishes. If it has none, `FormData` after a reset still shows
  the default.
- Entry count becomes the main risk: a wrapper that copies `name` inward, or
  is itself form-associated, can submit twice or not at all.
- Attributes that `md-input` forwards (`name`, `disabled`, `required`)
  become operations.

Two guards for that design. Neither can be reached now, because `md-input`
has no `name` handling and no prerendering. Use `AlwaysOrUnreachable`:

- "md-input with its own name submits exactly one entry for that name"
- "md-input upgraded from prerendered editor markup keeps the prerendered value"

## Oracle design (implementability.md I7)

- No clone is ever made as a snapshot. The "before" state is the twin, a
  live element that went through the same steps. Cloning is only an
  operation, applied to both sides.
- Nothing compares nodes, `outerHTML` or `isEqualNode`. The compared values
  are strings and a list of name and value pairs.
- Compare only after the page has settled: the response has finished, a
  sentinel after the wrappers is present, `markdown-area` is defined, and
  two animation frames plus a task have passed. The editor restyles in an
  animation frame and adopts foreign writes in a message task.
- Both twins are on one page and use one editor bundle, so a fault cannot
  delay the editor for one side only. Slot no children with network loads.
- Put the twins in separate forms, so equal names do not mix and a reset
  hits one twin.
- Stop a sequence at its first difference. Later steps would repeat one
  cause under other messages.
- Compare the whole `FormData` list, not the first match, so zero and two
  entries are seen.
- Take the twin's result as the expected value. Do not expect the authored
  or typed text, because the editor normalizes newlines.
- Typing needs focus and a known caret. WebKit put text at the start when
  only the End key was used, so set the selection first.
- Run a `div` against `div` pair in the same driver as a control.

## Instrumentation (all MISSING, per existing-assertions.md)

Workload, after every settled step:

- `Always` "wrapped markdown-area value equals its plain twin"
- `Always` "wrapped markdown-area defaultValue equals its plain twin"
- `Always` "form around md-input submits the same entries as its plain twin"
- `Sometimes`
  "a wrapped markdown-area holding unsaved text was moved with its md-input": `value !== defaultValue` before a move
- `Sometimes`
  "md-input was defined after its wrapped markdown-area was edited"
- `Sometimes`
  "a wrapped markdown-area and its twin were compared after a form reset"

`Always` fits because the twins must agree at every settled point. The
`Sometimes` anchors matter because typing alone never diverges: a run that
never moves or defines late would pass and prove nothing.

No SUT-side assertion is needed. The three `Always` messages stay separate
because the causes separate them: a move breaks `value`, a late definition
breaks only `defaultValue`, and a resurrected editor breaks only the entries.

## Open Questions

- Is slotting a `markdown-area` in `md-input` a supported use, or will
  `md-input` render its own editor? It decides the twin (`div` around the
  editor, or a bare editor). The property holds its value either way.
  `(needs human input)`
- What will `md-input` expose as `value` and `defaultValue`, and which
  element will be form-associated? It decides how the check reads state and
  whether the entry count guard applies.
  `(partial: markdown-area's API is documented; md-input states none)`
- Must an editor that the host removed or took out of `md-input` stay out
  after a move? If the first capture is authoritative by design, the
  two-entry and unwanted-entry cases are intended, and those operations
  leave the generator. `(needs human input)`

### Investigation Log

#### Is slotting supported, or will md-input render the editor?

- Examined: README.md, `src/index.ts`, `package.json`, the entries in
  `property-catalog.md` that mention `markdown-area`, `evaluation/wildcard.md`.
- Found: the README's "builds on" claim, a declared dependency, no import.
- Not found: any statement of which design is intended.

#### What will md-input expose?

- Examined: `src/index.ts`; the attribute, property and form sections of the
  `markdown-area` README; its `element.js`.
- Found: `markdown-area` has `value`, `defaultValue`, `name`, `form`,
  validity, and reset, disabled and restore callbacks. `md-input` reflects
  only `example` and is not form-associated.
- Not found: any planned value or form API for `md-input`.

#### Must a removed editor stay out?

- Examined: `src/index.ts:27-31` and `:49-56`, ran both cases.
- Found: the comments say the children are captured "as they were authored,
  captured before the first render replaces them". The code reuses that
  capture on every connect.
- Not found: whether later host edits are meant to be discarded.
