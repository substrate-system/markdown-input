# ADR-019: Match a bare twin under any delivery timing

**Date:** 2026-12-24

## Context

A script can arrive before the parser reaches an element, in the middle
of its content, or after it. `microtags` renders a host when it
connects. If the element is defined already, the host connects at its
start tag, before its content exists, and is rendered as an empty one.
The parser then goes on and adds the authored nodes to `<md-input>`,
beside the editor and not in it.

There has to be a rule for what is correct in those cases. "The content
is always the default value" is not it, because the editor itself does
not promise that. Measured on 2026-12-23: a bare `<markdown-area>` that
is defined before its content is parsed ends with the content as its
`value` and the empty string as its `defaultValue`.

## Decision

The requirement is parity with a **bare twin**, a bare `<markdown-area>`
with the same content and the same forwarded attributes. For any timing
of the script relative to the parser, the editor ends with the same
`value` and `defaultValue` as the twin has under the same timing.

`src/adopt.ts` does what that takes. While the document is loading:

- It moves each node that the parser adds beside the editor into the
  editor, in order, as it arrives. A `MutationObserver` on the host's
  child list tells it when. The editor is then in the position of the
  twin, whose content the parser adds directly.
- Server markup brings a toolbar and an editor of its own. When the
  rendered editor is still empty, the served pair takes the place of the
  rendered one and is set up. It is not nested in it.

At `DOMContentLoaded` it moves what is left and stops watching. After
that it does nothing: a node that a page adds to the host stays where
the page put it. A host that connects for the first time after loading
is never watched.

There is one exception. A host that was taken out of the document while
the document was loading has missed what the parser added in that time.
It catches up once, when it is next connected, even if loading is over
by then.

## Consequences

A script can be `async`, inlined early or late without a page author
having to think about it. What the user sees and submits is the same.

`form.reset()` can differ. When the definition came before the content,
the default value is empty and a reset clears the editor. It does the
same on a bare `<markdown-area>`. A module script that is not `async`
runs after parsing, and does not have this problem.

If the twin loses or changes content under some timing, that is a fault
in `markdown-area`, and it is fixed there. The wrapper only has to match
it.

A node that a page script adds to a host while the document is loading
cannot be told from one that the parser adds, so it is moved too.

A host that holds only whitespace is the accepted exception to parity
([ADR-014](ADR-014-content-model.md)).

Timing cannot be tested by building elements in a script. The chaos
suite holds a response back in the middle of an element, and runs the
same schedule on the host and on the twin
([ADR-021](ADR-021-test-seams.md)).
