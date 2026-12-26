# host-operations-during-streaming-conserve-content

## What led here
The planned workload has one driver for host operations on a loaded page
and another for chunked delivery of static markup. Nothing operates on an
`<md-input>` while its own HTML is still arriving
(`evaluation/antithesis-fit.md`, U1).

`connectedCallback` runs on every connect. It captures `this.children` if
`#slotted` is empty (`src/index.ts:52-56`) and `render` replaces the
subtree (`:101-108`). Two things can be true during streaming that are
never true after load:
- The parser holds a child open. `render` detaches it, and the parser
  keeps appending the rest of its content to the detached node.
- The children seen by a capture are only a prefix of the authored ones.

## Property
Every authored node of an `<md-input>` in the served HTML is present in
the document after the response finishes, whatever host operations ran on
the element while it was being parsed. Operations that discard the
original themselves (replacing it with a clone, `innerHTML +=` on an
ancestor) are out of scope: a plain element loses content there too.

## Failure scenario
The component script is cached or fast, so `md-input` is defined before its
tag is parsed. The page streams. A layout script, a portal or a sort moves
the element while one of its children is half received. The rest of that
child is gone, with no page error.

## Experiment
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-gap-streaming/`
(`stream.cjs`, `grid.cjs`, `rand.cjs`, `lib.cjs`; temporary). A Node server
sends `Cache-Control: no-store` and writes each chunk only when the driver
says so. The script response is also held and released by the driver, so
each schedule is exact, not a race between timers. Shipped
`dist/index.min.js`.

Markup, one token per authored text:
`<b>T1</b> <pre>T2 | T3</pre> <i>T4</i>`, where `|` is a split inside the
child. Pauses: 0 before the tag, 1 after `T1`, 2 inside the `pre`, 3 after
the `pre`, 4 response finished. The definition lands at one pause, the
operation at another, in both orders when they share one.

Oracle: tokens in the text of the original element and of the body, read
after a sentinel placed after `</md-input>` is present and
`readyState` is `complete`. Three controls per schedule:
- no operation (losses owned by `mid-parse-upgrade-conserves-content`);
- same operations, element never defined (losses caused by the host);
- same operations after the response finished (losses that do not need
  streaming).

## Observed (ran it): VIOLATED
Chromium 1255 and WebKit 2388 gave the same result for every grid schedule,
except that this WebKit build has no `moveBefore`. "Inert" lost nothing in
any schedule.

| Definition at | Operation | Lost | No operation | After load |
|---|---|---|---|---|
| 0, before tag | move at 2, inside child | T3 | none | none |
| 0 | remove at 1, re-append at 2 | T3 | none | none |
| 0 | move at 1, then again at 4 | T2 T3 T4 | none | none (both at 4) |
| 0 | move at 1 or at 3 only | none | none | none |
| 1, between children | move at 2 or 3 | T2 T3 | none | T2 T3 T4 |
| 2, inside child | move at any pause | T3 | T3 | T3 T4 |
| 2 | remove before definition, re-append at 3 | none | T3 | T3 T4 |
| 3 | move at 1, 2 or 3 | none | none | T4 |

"Move" is `append` to another parent; `append` within the same parent,
`remove()` plus `append`, and `moveBefore` (Chromium) lost the same tokens.
A `<p>` or `<textarea>` in place of the `<pre>` gave the same loss.

Operations that lost nothing beyond the no-operation control in this grid:
inserting a clone, `el.example = v`, `setAttribute('example', v)` when no
`<p>` was authored, and typing into a slotted `<textarea>`. (Typed text did
revert when the upgrade came later; that is
`live-form-state-survives-render`.)

Counts: 234 schedules per engine and form. In Chromium the grid was run
with an `async` module and again with inline `import()`, with identical
output. Random schedules (1 to 3 operations, random byte offsets, three
load forms, seeds 7 and 99, 400 each, Chromium): 288 of 800 lost a token.
81 matched the no-operation control entirely, 146 also needed an
operation but the after-load control explained them, and 61 had a loss
that only an operation during streaming produced.

## Which losses are new
1. **New: reconnect while a child is open, definition before the tag.** No
   operation loses nothing, and the same operation after load loses
   nothing. It is the same detachment as in
   `mid-parse-upgrade-conserves-content`, but triggered by a reconnect, not
   by the upgrade. That property's evidence says a definition before the tag
   does not lose content, which holds only without host operations.
2. **New: a partial capture armed by an earlier move.** With the definition
   before the tag, `#slotted` starts empty and the first move fills it with
   a prefix. Nothing is lost then. Any later move, even long after load,
   removes the rest. Without a move during streaming no number of moves
   after load does this.
3. **Not new: move after a partial capture at definition.** Same stale
   snapshot as `post-capture-changes-survive-rerender` and as the move noted
   in `definition-timing-confluence`. Here the parser, not the host, adds
   the later children.
4. **Not new: `example` written before the upgrade over an authored
   `<p>`.** Five grid rows, owned by `attribute-connect-order-commutes` and
   `authored-content-conserved`. Leave authored `<p>` children out of
   schedules that write `example` before definition.

Losses 1 and 2 are why this is a separate property: the existing entries,
as their workloads are written, pass on both. The code path is shared with
`mid-parse-upgrade-conserves-content`. A fix that defers all rendering
until the parser has closed the element would satisfy both; one that only
delays the upgrade render would leave this violated.

## A slotted child that moves its host (no chunking needed)
The parser runs a defined custom element's `connectedCallback` at its start
tag, before its content is parsed. If that callback moves the host, the
child is always open. With both elements defined first and the whole
`<md-input>` in one chunk, `<x-mover>M</x-mover>` lost its own `M` at every
position (first, middle, last); the inert control kept it. A child that
removes the host lost nothing until re-append (not run past that point).
After a partial capture (definition at pause 1) the moving child itself and
the children before it that were not captured are lost too. Script:
`taskb.cjs`, section B2b, and `stream.cjs` kinds `mover` and `movermid`
(Chromium; B2b also in WebKit).

## Suggested assertions (all MISSING, per existing-assertions.md)
Workload:
- `assertAlways(missing.length === 0, 'md-input keeps every streamed child
  through host operations', {missing, definitionOffset, operations})`.
  Preconditions: end sentinel present, response finished, element attached,
  and the definition did not land inside an open child (otherwise the loss
  belongs to `mid-parse-upgrade-conserves-content`).
- `assertSometimes(cond, 'md-input was reconnected while one of its children
  was half parsed')`. `cond`: the element was already upgraded; the
  server's sent offset is inside a child; that child's start tag is in the
  element; the operation is a move or re-append. The parser cannot have
  closed the child, because its end tag was not sent.
- `assertSometimes(cond, 'md-input host operation ran after upgrade and
  before its end tag was sent')`. `cond`: the element was upgraded and the
  sent offset is less than the offset of `</md-input>`. The page records
  that the sentinel was absent, as a cross-check.
- `assertSometimes(cond, 'a slotted child moved md-input while the parser
  was inside that child')`. The child sets the flag in its
  `connectedCallback` when it moves an upgraded host and has no child nodes
  yet, for a child authored with content.

`Always` because no schedule may lose content; `Sometimes` because each
interleaving has to be reached at least once for the `Always` to mean
anything. Nothing is needed on the SUT side.

## Implementation notes
- Check the original element, not only the body. An inserted clone hides a
  loss from a body-wide search (3 of the 800 random schedules).
- "Chunk parsed" cannot be tested by looking for its token in the document:
  after a loss the token goes to a detached node. Keep references to every
  element seen under the host and search those too.
- `readyState === 'loading'` does not show that a child is open. Use the
  sent offset.
- The driver should draw the split offsets, the definition offset, the
  operations and their positions from the Antithesis random source.
- In WebKit 2388 a parser-inserted `async` module script did not define the
  element until the response ended (seen in one debug page and as time-outs
  in the grid). Inline `import()` and an injected module script did. Use
  those for early definitions there.

## Open Questions

- Is defining `md-input` before or during parsing a supported deployment?
  Same question as in `definition-timing-confluence`; both new losses need
  it, so a "no" removes this property. `(needs human input)`
- Is moving an element before it is fully parsed a supported host
  operation? If moves are supported only after load, the statement narrows
  and loss 2 becomes a documentation matter. `(needs human input)`
- Does Firefox behave the same? It affects priority, not the invariant.
  `(partial: violated in Chromium and WebKit; Firefox not observed)`

### Investigation Log

#### Is defining `md-input` before or during parsing supported?

- Examined: the log for the same question in
  `definition-timing-confluence.md`, and `src/index.ts:49-51`.
- Found: the comment there says an element created by the parser has no
  children in the constructor. It does not say the same is true of
  `connectedCallback` when the definition comes first, as it was here.
- Not found: a list of supported load modes.
- Conclusion: `(needs human input)`.

#### Is moving an element before it is fully parsed supported?

- Examined: `src/index.ts`; the log for "Is moving an element a supported
  host operation?" in `reconnect-render-fixed-point.md`.
- Found: no statement about moves at any time.
- Not found: a rule that hosts wait for load.
- Conclusion: `(needs human input)`.

#### Does Firefox behave the same?

- Examined: a cached Firefox build (revision 1572) with the same harness.
- Found: the driver could not evaluate script in a page that was still
  loading ("Execution context was destroyed"), so no schedule ran.
- Not found: any Firefox result.
- Conclusion: partial.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Self-review: the `Always` is limited to tokens placed inside element children. Bare text is dropped at every first render (authored-content-conserved) and an authored `<p>` can be overwritten when `example` is set (attribute-connect-order-commutes); without the limit this check would report those defects under its own message. For the host-operations property the search is scoped to the original element.
