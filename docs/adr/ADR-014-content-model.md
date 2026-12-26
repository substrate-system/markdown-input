# ADR-014: Content is text or a fallback textarea, and nodes are moved

**Date:** 2026-12-24

Supersedes [ADR-003](ADR-003-light-dom.md), together with
[ADR-012](ADR-012-light-dom-refs.md). Follows `markdown-area`'s ADR-017.

## Context

The template read its children as an HTML string and wrote them back
through `innerHTML`. The chaos suite traced 64 of its 127 fault reports
to that. Markup that was inert on the page ran as script when it was
parsed again, and nodes lost their state and their listeners.

`<markdown-area>` takes its default value from what is between its tags:
text, or a fallback `<textarea>` that is a working form field when the
script never arrives. `<md-input>` should be written the same way.

## Decision

Three things are supported between the tags:

- **Nothing.** The host is rendered with an empty editor.
- **Text or a fallback `<textarea>`.** The host is rendered around the
  content, and the content goes into the editor. The editor takes its
  default value from it, by its own rules.
- **Rendered markup**, from `MdInput.render()`, a clone or a reparse. It
  upgrades in place ([ADR-012](ADR-012-light-dom-refs.md)).

The page's own nodes are moved, never serialized and parsed again.
`microtags` passes a placeholder to the render function as `children`.
`src/render.ts` writes that placeholder between the editor's tags, and
`microtags` puts the original nodes in its place. The placeholder is the
only `children` that is written as markup. Any other value is default
value text, given to `MdInput.render()`, and is escaped.

Everything else is unsupported: form controls, embeds, other elements, a
bare `<markdown-area>` with no toolbar, or a nested `<md-input>`. It is
moved into the editor with the rest, and the editor reads it as text.
Unsupported content gains no script execution and no active nodes from
the upgrade.

### Whitespace

A host that holds only whitespace is rendered as an empty one, and the
whitespace is dropped. A bare `<markdown-area>` keeps it as its default
value. The owner accepted this difference on 2026-12-23. It is the one
accepted difference between the editor and its bare twin.

## Consequences

A page can move from `<markdown-area>` to `<md-input>` by changing the
tag name. Escaping, the leading newline and the fallback textarea work
as they do there.

This needs `microtags` 0.1.13. Up to 0.1.12, `microtags` wrote the
rendered markup first and moved the page's nodes in afterwards. The
nested editor set itself up in between, while it was empty, and the
content was lost. The release after 0.1.12 attaches a host's content
with the page's nodes already in place.

Moving text drops the reader's selection from it. When a script arrives
late, `src/keep-selection.ts` saves a selection in a host's text before
the element is defined, and restores it in the editor.
A boundary beside a fallback textarea goes to the start or the end of the
editor's text. Restoring is best effort, and never throws.

What happens when the parser is still adding content is in
[ADR-019](ADR-019-twin-parity.md).
