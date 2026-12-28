# ADR-023: The toolbar is an `<md-toolbar>` element

**Date:** 2026-12-26

Supersedes [ADR-015](ADR-015-toolbar-markup.md). Follows
`markdown-area`'s ADR-030.

## Context

ADR-015 made the toolbar plain markup that only `<md-input>` can write.
It said that a toolbar element would have "nothing to do that plain
markup cannot". That holds for a page that wants the nine buttons above
the editor. It does not hold for a page that wants something else:

- a toolbar in another place, such as a sticky header, above a bare
  `<markdown-area>`
- fewer buttons, or other ones
- a button of its own that shares the arrow keys and the tab stop
- to know that an edit came from the toolbar and not from typing

The owner decided on 2026-12-26 that the page should have this control.
Markup inside the host cannot give it.

## Decision

The toolbar is a custom element of its own, `<md-toolbar>`, built with
`microtags` as `<md-input>` is. `<md-input>` imports it and renders one
before its editor ([ADR-024](ADR-024-light-dom-refs.md)). A page can also
use one alone, from its own entry
([ADR-020](ADR-020-conditional-builds.md)).

The host itself has `role="toolbar"` and an accessible name, and the
buttons are its children. A render function writes no host attributes,
so setup adds `role="toolbar"` and `aria-label="Formatting"` when they
are missing. A value that the page wrote stays.

### Built-in buttons

An empty `<md-toolbar>` renders nine `<button type="button">` elements,
in this order:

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

Each button shows an inline SVG that takes `currentColor` and is hidden
with `aria-hidden`. The button's name is its `aria-label`, and `title`
repeats it. The markup is well-formed XML, so that it also parses in an
XHTML document. It has no `style` attribute, so that it works under a
strict `style-src`, and no block element, so that it does not split a
`<p>` around it.

The server and client builds export the buttons in three forms:

- `COMMANDS` is the list, with the command, label and icon path of each.
- `buttonHtml(command)` returns the markup of one button. It writes no
  `tabindex`, because only the toolbar knows its tab stop. It throws a
  `TypeError` for a command with no built-in button.
- `MdToolbar.render(props, { children })` returns a whole toolbar, with
  `children` in place of the nine when it is given. `children` is markup
  and is not escaped.

### Authored buttons

A toolbar with content between its tags keeps that content and renders
nothing. "Empty" has the meaning that `microtags` gives it: no elements,
no comments, and no text other than whitespace.

A command button is any `<button>` with `data-command`, at any depth. The
command is not checked against a list. It is passed on, so
`data-command="underline"` works, although it has no built-in button. A
command that the editor does not know throws a `TypeError` in `format()`,
which reaches the window `error` event.

### The event

A click on a command button that is not disabled dispatches
`md-toolbar:format` from the toolbar, before anything is formatted. The
event bubbles, can be cancelled, and has `detail: { command }`. A click
on a button without `data-command`, or between two buttons, dispatches
nothing.

The event is how a page tells a toolbar edit from typing. The editor's
`input` event is the same for both.

### `for`

When no listener cancelled the event, the toolbar looks for its target:
the element whose id is the value of `for`, in the toolbar's own document
or shadow root. The lookup is done at each click, so the target can arrive
later than the toolbar. The toolbar calls `format(command)` on it.
Selection, focus, undo and the `input` event are the target's.

The target can be any element with a `format()` method. When `for` is
absent or empty, or names no such element, the event is all that happens.
The toolbar module does not define the editor.

The toolbar keeps `aria-controls` equal to `for`, and removes it when
`for` is absent or empty.

### Inside an `<md-input>`

`<md-input>` listens for the event on itself. When it comes from its own
toolbar and is not cancelled, the host calls `preventDefault()` and then
formats its editor, so the toolbar's own `for` path does not format a
second time, even when `format()` throws. The host listens on itself and not on the toolbar, so that a
page's listener on the toolbar runs first and can cancel.

The host gives its toolbar `disabled` while it is `disabled` or
`readonly`, and `for` with the value of `input-id`. Both are written as
attributes, so that a clone or a parsed copy has them. The component makes
no ids, so markup from a server and from a browser cannot collide.

The buttons of an `<md-input>` cannot be chosen. A page that wants its
own uses a standalone toolbar with a bare `<markdown-area>`.

### Keyboard

These rules cover every `<button>` in the toolbar, at any depth, with or
without `data-command`.

The toolbar is one tab stop, with a roving `tabindex`. Setup keeps the
first button that has `tabindex="0"`, or takes the first button when none
has it, and gives every other button `-1`. After that, the button that
had focus last is the tab stop.

Left and Right move to the nearest button in that direction that is not
disabled, and stop at the ends. Home and End go to the first and the last
button that is not disabled. A key with Alt, Ctrl or Meta is left to the
browser.

### `disabled`

The toolbar's `disabled` owns the state of its command buttons. All of
them are disabled while it is set, and all are enabled while it is not,
from setup on. Buttons without `data-command` keep the state that the page
gave them.

Nothing watches for new buttons. One that is added after setup takes the
toolbar's state the next time `disabled` changes.

A standalone toolbar does not follow the `disabled` or `readonly` of its
target. The page sets `disabled` on the toolbar.

## Consequences

There is a second element to define, render on a server and hydrate. In
the hydrate build an empty `<md-toolbar>` stays empty and throws nothing,
because a toolbar without buttons is legal.

`<md-input>` still emits no event of its own
([ADR-017](ADR-017-no-custom-events.md)). The event of its toolbar
bubbles through it.

Server markup from 0.0.1 has another toolbar element, so a newer client
builds the host again ([ADR-022](ADR-022-host-that-lost-a-part.md)).
Server markup and the client script must come from the same version.

A standalone toolbar has to have its content when it connects. One that
the parser reaches after the element is defined is still empty at that
moment. It renders the nine buttons, and the authored ones follow them.
`<md-input>` corrects this for its own toolbar, in `src/adopt.ts`. For a
standalone one, the script has to run after the markup is parsed, as a
`type="module"` script does by default.

`disabled` and `for` are read from the attributes, and a write to the
property is not written back. A clone, or a toolbar that is taken out for
longer than a task, goes by its attributes.

A page can style, rename or hide a built-in button through
`[data-command="..."]`. Changing a value of `data-command`, or removing
one, is a breaking change.

A command that the editor gains works at once in an authored button. A
built-in button for it needs a row in `COMMANDS` in
`src/toolbar-buttons.ts`.
