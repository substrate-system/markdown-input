# 03: Arrow keys and one tab stop cover every button

**What to build:** A keyboard user meets a standalone toolbar as one
control. It is one tab stop, whatever the page wrote between the tags.
Left and Right move between the buttons, Home and End go to the first
and the last, and a disabled button is skipped, so focus never lands on
a button that cannot be used. This covers every `<button>` in the
toolbar, at any depth, with or without `data-command`, so a page's own
button shares the arrow keys and the tab stop.

See "Keyboard and tab stop" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 01

**Touches:** `src/toolbar-element.ts` (`setup`),
`test/browser/md-toolbar.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] On an empty toolbar, setup writes no attribute on the nine
      built-in buttons.
- [ ] Authored buttons with no `tabindex`: after setup the first button
      has `tabindex="0"` and every other one `-1`.
- [ ] Authored buttons where a later button has `tabindex="0"`: that
      button stays the tab stop. Where two have it, the first of them
      stays and the other gets `-1`.
- [ ] Right moves focus to the nearest button after the current one
      that is not disabled, and Left to the nearest one before it. At
      either end focus stays where it is.
- [ ] Home moves focus to the first button that is not disabled, and
      End to the last.
- [ ] A handled key is `preventDefault()`ed. A key with Alt, Ctrl or
      Meta, and any other key, is not, and focus stays.
- [ ] The button that had focus last is the tab stop: it has
      `tabindex="0"` and every other button `-1`, whether focus came by
      a key or another way.
- [ ] A button nested in another element inside the toolbar takes part
      in all of the above.
- [ ] A button without `data-command` takes part in all of the above,
      and a click on it still fires no `md-toolbar:format` event.
- [ ] `npm test` exits 0.

## Notes

- Today's code for this is `wireToolbar()` in `src/toolbar.ts`. It
  matches `button[data-command]` only and does not skip disabled
  buttons. `<md-input>` keeps using it until ticket 05, so leave it as
  it is.
- Prior art for the tests: the keyboard tests in
  `test/browser/toolbar.ts`. Dispatch a synthetic `keydown` on the
  focused button.
- Setup writes only what differs. To show that it writes nothing,
  observe attribute mutations on markup from `MdToolbar.render()` that
  was parsed in a `<template>` and then appended.
- Tickets 02 and 04 edit the same two files. Expect a rebase.
