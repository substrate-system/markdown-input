# ADR-022: A host that lost a part builds it again

**Date:** 2026-12-25

**Status:** Current

## Context

A rendered `<md-input>` has two children, a toolbar and an editor
([ADR-012](ADR-012-light-dom-refs.md)). They are in light DOM, so a page
script can take one out, or move it to another place.

What the host does then comes from `microtags`, not from this repo. When
a host connects and a single ref does not resolve, `microtags` fills the
host from its render function, and treats what is left in the host as
the page's content. Without that it could only throw an error about
missing refs. This was observed on `microtags` 0.1.15.

A chaos test found the case where it shows. The page moved the editor
elsewhere in its form, and the host was later removed and put back. The
form then had two fields with one name.

## Decision

The toolbar and the editor belong to the host. Taking one out is
**unsupported**. The behavior is accepted as it is:

- **A move inside one task renders nothing.** `microtags` does not tear
  the host down for it. A host without its toolbar, its editor or both
  stays as the page left it.
- **A connect after a lasting removal builds what is missing.** When the
  host was out of the document for a task or longer, it has one toolbar
  and one editor again, whichever parts were taken out. The toolbar
  formats the new editor, the forwarded attributes are on it, and no
  error reaches the window.

The owner chose on 2026-12-25 to document this, and not to ask
`microtags` for a host that never renders twice.

## Consequences

The new editor is a new node, and some state is lost with the old one:

- When the editor was taken out, the new one is empty. The default value
  went with the old editor.
- When only the toolbar was taken out, the old editor counts as content.
  It is moved into the new editor and read as text, as other unsupported
  content is ([ADR-014](ADR-014-content-model.md)). The typed text
  becomes both the value and the default value, so a form reset no
  longer returns to the authored text. The undo history and the
  selection are gone.

An editor that the page moved elsewhere in the form stays a form field.
Together with the rebuilt one, the form submits the name twice.

A bare twin cannot agree with the host here, since a `<div>` around a
twin renders nothing. The twin parity of
[ADR-019](ADR-019-twin-parity.md) does not change: it is about content
and timing, for a host that has both of its parts.

A page that needs the editor in another place should use a bare
`<markdown-area>`. The README says so.

`test/browser/moves.ts` pins both halves of the rule, so a `microtags`
release that changes either one fails `npm test`.
