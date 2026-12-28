# Glossary

The vocabulary of `<md-input>`. Standard web-component terms
(`connectedCallback`, light DOM, hydration, ESM/CJS) are not defined
here -- see
[MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_components).

## Element

The parts of the element, and what a page writes.

**Editor** -- The one `<markdown-area>` inside an `<md-input>`. It is the
form field and the textbox: it owns the value, validation, the selection
and undo. See [ADR-013](adr/ADR-013-plain-wrapper.md).
_Avoid_: textarea, input, inner element.

**Toolbar** -- An `<md-toolbar>` element. It has `role="toolbar"` and
holds command buttons. An `<md-input>` renders one before its editor, and
a page can use one alone, with a target. See
[ADR-023](adr/ADR-023-md-toolbar-element.md).
_Avoid_: menu, button bar.

**Command button** -- A `<button>` in a toolbar that names a format
command in `data-command`. A page can write its own between the tags of
`<md-toolbar>`.
_Avoid_: tool, action button.

**Built-in button** -- One of the nine command buttons that the package
provides. A toolbar with nothing between its tags shows all nine.
_Avoid_: default button (a default value is the editor's starting text).

**Target** -- The element that a toolbar's `for` attribute names, by its
id. The toolbar formats it. A toolbar inside an `<md-input>` needs no
target, because it formats the editor.
_Avoid_: editor (an editor is inside an `<md-input>`).

**Format command** -- A named edit that `format()` applies to the
selection, such as `bold` or `task-list`. A command button names its
command in `data-command`.
_Avoid_: action, shortcut (a shortcut is a key that runs a command).

**Format** -- What a format command gives text, such as bold or a
bulleted list. Text has a format, and a command adds it or takes it off.
_Avoid_: style (a style is CSS).

**Active** -- A command button is active when all of the selection has
its command's format, or while its format is pending, and inactive
otherwise. A bare caret inside formatted text counts as having the
format. Pressing an active button takes the format off, and pressing an
inactive one adds it.
_Avoid_: selected (the selection is text), on, highlighted.

**Pending format** -- A format that a command has turned on at a bare
caret. The text does not change until the user types, and the typed text
then has the format. Moving the caret drops it. The editor holds it.
_Avoid_: format mode, sticky format.

**Forwarded attribute** -- One of the thirteen attributes that an
`<md-input>` copies to its editor and keeps in step, such as `name` or
`placeholder`. `input-id` is forwarded as `id`. See
[ADR-016](adr/ADR-016-forwarded-attributes.md).
_Avoid_: reflected attribute (reflection is between a property and an
attribute of the same element).

**Default value** -- The text the editor starts with, and goes back to
when its form is reset. It is read once from the content between the
tags of `<md-input>`, or is given to `MdInput.render()` as `children`.
_Avoid_: initial value, `value` attribute (there is none).

**Fallback textarea** -- A `<textarea>` that a page writes between the
tags of `<md-input>`. It is a working form field when the script never
arrives. When the element renders, its text becomes the default value
and the textarea is removed. See
[ADR-014](adr/ADR-014-content-model.md).

## Builds

One import path has three builds. Export conditions choose between them.
See [ADR-020](adr/ADR-020-conditional-builds.md).

**Server build** -- The build for Node and Workers, and for anything that
sets no other condition. It has `MdInput.render()`, loads without a DOM,
and is the only build that also ships as CommonJS.

**Client build** -- The build for browsers, under the `browser`
condition. It has `MdInput.render()`, and renders an `<md-input>` that is
empty or has content.

**Hydrate build** -- The build for a browser where every `<md-input>` was
rendered on a server, under the `hydrate` condition. It has no render
code, and an empty `<md-input>` is an error.
_Avoid_: light build, client build.

## Testing

**Bare twin** -- A `<markdown-area>` with no `<md-input>` around it, that
has the same content and forwarded attributes as an `<md-input>` and goes
through the same steps. The editor is correct when it agrees with its
bare twin. See [ADR-019](adr/ADR-019-twin-parity.md) and
[ADR-021](adr/ADR-021-test-seams.md).
_Avoid_: reference element, control (a control is a form field).
