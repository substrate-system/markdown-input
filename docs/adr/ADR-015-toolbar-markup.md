# ADR-015: The toolbar is markup with `data-command`

**Status:** Superseded by [ADR-023](ADR-023-md-toolbar-element.md)

**Date:** 2026-12-24

Follows `markdown-area`'s ADR-030.

## Context

The editor has `format(command)`, which does the same as its keyboard
shortcuts and is made for toolbar buttons. What is left for a toolbar is
nine buttons that name a command.

`@github/markdown-toolbar-element`, a dependency before the rewrite,
drives a real `<textarea>` and cannot drive this editor. A toolbar
element of our own would be a second custom element to define, render on
a server and hydrate, with nothing to do that plain markup cannot.

## Decision

The toolbar is plain markup inside the host, written by `toolbarHtml()`
in `src/toolbar.ts`. It is an element with `role="toolbar"` and an
accessible name, and it holds nine `<button type="button">` elements in
this order:

| `data-command` | Name |
| --- | --- |
| `heading` | Heading |
| `bold` | Bold |
| `italic` | Italic |
| `quote` | Quote |
| `code` | Code |
| `link` | Link |
| `unordered-list` | Bulleted list |
| `ordered-list` | Numbered list |
| `task-list` | Task list |

**Commands.** `data-command` holds the format command. It is a public
attribute, for a page's CSS and tests. A click calls
`format(command)` on the editor and does nothing else. Selection, focus,
undo and the `input` event are the editor's.

**Icons.** Each button shows an inline SVG that takes `currentColor` and
is hidden with `aria-hidden`. The button's name is its `aria-label`, and
`title` repeats it. The markup is well-formed XML, so that it also
parses in an XHTML document, and it has no `style` attribute, so that it
works under a strict `style-src`.

**Keyboard.** The toolbar is one tab stop, with a roving `tabindex`. The
first button has `tabindex="0"` in the rendered markup, and the button
that had focus last has it after that. Left and Right move between
buttons and stop at the ends. Home and End go to the first and the last
button. A key with Alt, Ctrl or Meta is left to the browser.

**State.** All nine buttons are disabled while the host has `disabled`
or `readonly`. A disabled `<fieldset>` around the host disables them
natively.

**`aria-controls`.** The toolbar gets `aria-controls` only when the host
has `input-id`, because only then does the editor have a known `id`. The
component makes no ids, so markup from a server and from a browser
cannot collide.

## Consequences

The toolbar is in the server's markup, and hydration has only listeners
to add.

A page can style, rename or hide a single button through
`[data-command="..."]`. Changing a value of `data-command`, or removing
one, is a breaking change.

A command that the editor gains does not show up here by itself. It
needs a row in `COMMANDS`. `format('underline')` exists and has no
button.
