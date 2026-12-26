# 02: A page picks from the built-in buttons

**What to build:** A page author who wants only some of the nine
commands, or another order, gets the markup of a built-in button from
the package and writes it between the tags of `<md-toolbar>`. A server
author passes the same markup to `MdToolbar.render()` as `children` and
gets complete markup. The package exports the built-in buttons in three
forms: the `COMMANDS` list, `buttonHtml(command)` and
`MdToolbar.render(props, { children })`.

See "Buttons" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 01

**Touches:** `src/toolbar-buttons.ts` (`COMMANDS`, `buttonHtml`),
`src/toolbar-define-full.ts` (exports `COMMANDS` and `buttonHtml`, and
the render function's use of `children`), `test/ssr.ts`,
`test/browser/md-toolbar.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `COMMANDS` has nine entries in the order of the built-in buttons,
      each with a command, a label and an icon path.
- [ ] `buttonHtml(command)` returns the markup of one `<button>`. Parsed
      in a browser, it has the attributes and the icon of the built-in
      button for that command in an empty toolbar, except `tabindex`,
      which it does not have.
- [ ] `buttonHtml()` throws a `TypeError` for a command with no built-in
      button, such as `underline`.
- [ ] A toolbar written with three `buttonHtml()` buttons between its
      tags shows those three in the written order, and a click on each
      formats the target.
- [ ] In Node, `MdToolbar.render({}, { children })` writes the children
      in place of the nine buttons, as they are.
- [ ] `MdToolbar.render({})` and `MdToolbar.render({}, { children: '' })`
      both write all nine.
- [ ] `MdToolbar.render({ for: 'notes' }, { children })` writes `for` on
      the host.
- [ ] Markup from `MdToolbar.render()` with three authored buttons keeps
      its nodes when it connects, and a click formats the target.
- [ ] `npm test` exits 0.

## Notes

- microtags passes `children` as `""` when none is given (checked in
  ticket 01's prototype), so "without children" means empty or absent.
- Authored buttons get their tab stop in ticket 03. Do not write
  `tabindex` in `buttonHtml()`.
- The entries that export these names by a package path come in ticket
  06. Here they are exported from `src/toolbar-define-full.ts`.
- To test server markup before it upgrades, parse it in a `<template>`
  and look at it before you append it, as `AGENTS.md` describes.
