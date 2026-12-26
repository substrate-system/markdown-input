# 04: `disabled` on the toolbar owns its command buttons

**What to build:** A page author switches a standalone toolbar off and
on with one attribute, for example together with their own editor.
`disabled` on `<md-toolbar>` disables every command button in it and no
other button: a page's own button without `data-command` keeps the
state the page gave it. The toolbar does not follow its target, so the
page sets the attribute itself.

See "`disabled`" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 01

**Touches:** `src/toolbar-element.ts` (the `disabled` prop and `setup`),
`src/toolbar-define-full.ts` (the render function),
`test/browser/md-toolbar.ts`, `test/ssr.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] With `disabled` on the toolbar, every command button in it is
      disabled, built-in or authored, at any depth.
- [ ] Removing `disabled` enables them again.
- [ ] Setting the `disabled` property of the element does what the
      attribute does.
- [ ] A button without `data-command` keeps its state through both
      changes: an enabled one stays enabled, and one the page disabled
      stays disabled.
- [ ] A command button that is added after setup keeps its own state
      until `disabled` next changes, and then takes the toolbar's.
- [ ] A click on a disabled command button fires no `md-toolbar:format`
      event and formats nothing.
- [ ] A toolbar whose target is `disabled` or `readonly` keeps its
      buttons enabled.
- [ ] In Node, `MdToolbar.render({ disabled: true })` writes `disabled`
      on the host and on each of the nine built-in buttons. With
      `children`, they are written as given.
- [ ] Setup writes nothing on markup that was rendered with
      `disabled: true`.
- [ ] `npm test` exits 0.

## Notes

- The spec says `render()` writes `disabled` on the host. Writing it on
  the nine built-in buttons too is filled in here: it follows from the
  rule that server markup is complete and setup has nothing to write on
  it, and `toolbarHtml({ disabled })` does it today.
- No observer watches for new buttons. That is a decision, not an
  omission.
- Today's code for this is `syncToolbar()` in `src/toolbar.ts`, which
  `<md-input>` keeps using until ticket 05.
- Tickets 02 and 03 edit the same files. Expect a rebase.
