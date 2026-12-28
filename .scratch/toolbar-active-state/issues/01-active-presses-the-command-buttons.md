# 01: `active` on a toolbar presses its command buttons

**What to build:** A page author writes the active commands on a
toolbar, as names separated by spaces, and each command button shows
whether its command is one of them. `<md-toolbar active="bold
unordered-list">` gives those two buttons `aria-pressed="true"` and
every other command button `aria-pressed="false"`. That attribute is
the only carrier of the state. `active` is the single input: the
toolbar reads nothing else to decide what a button shows. No editor is
involved in this ticket.

See "The state on the buttons" and "The `active` attribute" in
`.scratch/toolbar-active-state/spec.md`.

**Blocked by:** None

**Touches:** `src/toolbar-element.ts` (`ToolbarProps`, `withProps()`,
`setup`), `test/browser/md-toolbar.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] With `active="bold italic"` on a toolbar, the Bold and Italic
      buttons have `aria-pressed="true"` and the other seven have
      `aria-pressed="false"`.
- [ ] A toolbar with no `active` attribute, or an empty one, has
      `aria-pressed="false"` on every command button.
- [ ] Changing the attribute moves the pressed state to the buttons it
      now names, and removing it releases them all.
- [ ] Setting the `active` property of the element does what the
      attribute does.
- [ ] A page's own command button follows, at any depth, and one with
      `data-command="underline"` too.
- [ ] A button with no `data-command` never gets `aria-pressed`, and
      one that the page wrote on such a button stays as it is.
- [ ] A name in `active` that no button has changes nothing and throws
      nothing.
- [ ] While the toolbar is `disabled`, no command button is pressed,
      whatever `active` says. When it is enabled again, the buttons
      that `active` names are pressed again.
- [ ] A command button that is added after setup has no `aria-pressed`
      until `active` or `disabled` next changes, and then gets it.
- [ ] Setup writes no `aria-pressed` on a button whose markup already
      agrees.
- [ ] `npm test` exits 0.

## Notes

- This is new behaviour, so each test fails first. A test that passes
  at once has to fail against a broken copy of `src`, as `AGENTS.md`
  describes.
- A new prop goes in `ToolbarProps` and in `withProps()`. The value is
  a string, and a page can assign anything to the property, as
  `syncDisabled()` already allows for.
- The names are not checked against `COMMANDS`. `data-command` is not
  checked either.
- Nothing watches for new buttons. That is a decision, not an omission.
- To see which attributes setup writes, observe a mounted container,
  append the markup and read `observer.takeRecords()` at once.
- `<md-input>` does not pass `active` on yet. Its toolbar gets
  `aria-pressed="false"` on every button from setup, which is right.
  Tests in `test/browser/toolbar.ts` that count attribute writes on
  the host's toolbar may need to expect it until ticket 02 renders it.
- The mutant "toolbar not wired" in `test/chaos/tooling.test.ts` names
  lines of `setup`. Ticket 04 updates it. Do not run the chaos suite
  here.
- Ticket 02 edits the same test file. Expect a rebase.
