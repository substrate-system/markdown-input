# ADR-013: A plain wrapper whose editor owns the form field

**Date:** 2026-12-24

Follows `markdown-area`'s ADR-016 and ADR-018.

## Context

`<markdown-area>` is a form-associated element with the role of a
textbox. It holds the value, submits it, validates it, resets it, and
has its own undo history and keyboard shortcuts.

`<md-input>` puts a toolbar above it. The wrapper could be a form field
too, with a `value` that it passes on. There would then be two fields
for one text, two elements to label, and two copies of the value to keep
equal.

## Decision

`<md-input>` is a plain wrapper. The editor owns the value, the form
field, validation, the selection, undo and the keyboard inside the text.

- The host is not form-associated and has no role.
- The host has no `value`, no `format()` and no other API of its own,
  beyond a property for each forwarded attribute
  ([ADR-016](ADR-016-forwarded-attributes.md)).
- A page reaches the editor with `querySelector('markdown-area')`:

```ts
const editor = document.querySelector('md-input markdown-area')
editor.value
editor.format('bold')
```

The wrapper adds the toolbar ([ADR-015](ADR-015-toolbar-markup.md)),
forwards attributes, and moves content into the editor
([ADR-014](ADR-014-content-model.md)).

Out of scope for v1:

- tabs for writing and preview
- a pressed state on the buttons for the format at the caret
- translated or configurable button names

## Consequences

A form sees one field. `FormData`, `form.elements`, `:invalid`, a reset
and a disabled `<fieldset>` all work through the editor, as they do for
a bare `<markdown-area>`.

`document.querySelector('md-input').value` is `undefined`. A page, or a
framework that binds `value`, has to address the editor. The README says
so.

A `<label for>` has to name the editor, not the host. The `input-id`
attribute gives the editor its `id`.

A new feature of the editor needs no change here, unless it comes with
an attribute to forward or a toolbar button.

The buttons are light DOM, so a page can change `aria-label` and `title`
on them itself.
