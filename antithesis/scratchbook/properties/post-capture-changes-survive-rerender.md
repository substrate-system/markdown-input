# Changes made after capture survive a re-render

## What led here

`#slotted` is filled once (`src/index.ts:52-56`) and never updated. `render`
rebuilds the whole subtree from it on every connect
(`src/index.ts:101-108`). The `MutationObserver`
(`src/index.ts:61-69`) sees additions and only logs; it watches direct
children only, so changes inside the `ul` are not seen at all.

## Property statement

Moving or reconnecting the element leaves its content the same as just
before the move: nothing added is lost, nothing edited reverts, and nothing
removed comes back.

## Failure scenario

Host code renders into the list, edits an item, or deletes an item (for
example content the user asked to remove), then the element is moved by a
sort, a drag and drop, or a framework reorder.

## Observed (ran it)

- `<input><span>orig</span>`, then span text set to `edited`, an `em`
  appended to an `li`, and a third `li` added. After `body.append(el)` the
  list held only the original `input` and `span orig`.
- `<span>secret</span>`, its `li` removed, element moved: the `li` with
  `secret` was back.

Exception, from reading: an element with no authored element children has
an empty `#slotted`, so it recaptures on reconnect (self-capture, covered
by the lifecycle lens).

## Verdict

Violated by the current code.

## Instrumentation (all MISSING, per existing-assertions.md)

Workload: `const before = el.cloneNode(true)` is unsafe here because
cloning into the document upgrades; compare `el.innerHTML` strings taken
immediately before and after the move:
`assertAlways(before === after, 'md-input: moving the element does not
change its content')`.
SUT side: in `connectedCallback`, when `#slotted` is non-empty:
`assertReachable('md-input: re-render from a previously captured
snapshot')`.

## Open Questions

- Is the captured snapshot intended to be authoritative, with later DOM
  changes unsupported? ADRs do not say. If so, this becomes a
  documentation question, though resurrecting removed content would still
  need a decision. `(needs human input)`

### Investigation Log

#### Is the captured snapshot intended to be authoritative?

- Examined: README.md, docs/GLOSSARY.md, docs/adr/*, src/*, example/*, test/index.ts, package.json, CI workflows.
- Found: `src/index.ts:38-41` describes `#slotted` as the children "as
  they were authored, captured before the first render replaces them".
  ADR-003 says authored children are destroyed on re-render unless the
  component reads them first. Both explain why children are captured.
  `src/index.ts:81-83` avoids re-rendering on attribute changes so that
  nodes are not thrown away. The observer at `src/index.ts:61-69` only
  logs additions.
- Not found: any statement that changes made after capture are
  unsupported, or that they should be kept.
- Conclusion: `(needs human input)`.

## Additional evidence (evaluation gap: document adoption)

Ran `/private/tmp/claude-501/s/193664394812/scratchpad/exp-gap-streaming/taskb.cjs`,
section B1, Chromium 1255 and WebKit 2388, same results. A rendered
`<md-input>` was adopted into a `DOMParser` document, a
`createHTMLDocument` document and an iframe's document, then back. Neither
the base class nor `src/index.ts` defines `adoptedCallback`.

- `adoptNode` alone detaches the element and does not re-render. Content,
  including an `li` the host added after the first render, is intact.
- Appending in the other document re-renders from `#slotted`. The added
  `li` was gone, in all three document kinds. VIOLATED, by the same
  mechanism as a move in one document; nothing new is caused by adoption.
- `other.body.append(el)` without an explicit `adoptNode` does the same.
- Elements captured at first connect survived every crossing.
- `setAttribute('example', v)` still updated the `<p>` in the other
  document, and the value was kept on the way back.
- A slotted custom element is rebuilt in the other document. In a document
  with no window it stays undefined, and it is upgraded again, as a new
  node, on return. In an iframe without the definition it was undefined in
  Chromium and upgraded in WebKit.

This property should own adoption: the comparison (`innerHTML` before and
after) works unchanged. Take "before" ahead of `adoptNode`, and avoid
custom-element children that write to themselves, whose upgrade state
differs between documents.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I7.6, coverage 2, wildcard W3: check gated on a non-empty first capture (the empty case belongs to reconnect-render-fixed-point), and the generator edits host content only, never the template paragraph that example-text-matches-attribute constrains.
- Gap fill (coverage 10): adoption into another document and back is now in the operation list; an added item was lost on adoption in Chromium and WebKit. See "Additional evidence" above.
