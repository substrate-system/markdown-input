# 08: The buttons of an `<md-input>` follow its editor

**What to build:** A user of an `<md-input>` sees which formats the
selection has, with no code from the page. The host listens on itself
for `markdown-area:formatchange` from its own editor and writes the
editor's active formats to the `active` attribute of its toolbar. The
host gets no new method, property, attribute or event.

See "Inside `<md-input>`" in `.scratch/toolbar-active-state/spec.md`.

**Blocked by:** 01, 06, 07 (shares the function that writes `active`
and the wait in the test helpers)

**Touches:** `src/element.ts` (`setup`, the callback of
`adoptParsedNodes()`), `src/toolbar-element.ts` (only to import the
function from ticket 07), `test/browser/toolbar.ts`,
`test/browser/server-markup.ts`, `README.md` (the "Toolbar" section),
`test/chaos/tooling.test.ts` (`MUTANTS`, if a `from` no longer applies)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] In an `<md-input>`, a selection in bold text gives the host's
      toolbar `active="bold"` and its Bold button
      `aria-pressed="true"`. Moving the selection to plain text
      releases it.
- [ ] A selection in bold text inside a list item presses both Bold
      and "Bulleted list".
- [ ] A press on the host's Bold button with bold text selected
      releases the button, and a press with plain text selected
      presses it.
- [ ] A press on Bold at a bare caret presses the button and changes
      no text. Text that is then inserted with
      `document.execCommand('insertText')` is bold in the editor's
      `value`.
- [ ] The buttons keep their state while focus is in the toolbar.
- [ ] A host that is set up around an editor whose selection is
      already in bold text shows Bold as pressed.
- [ ] After a removal that lasts and a new insert, the buttons follow
      the editor again.
- [ ] An editor from server markup that replaces the rendered one
      while the document loads is followed, as the `stream()` test
      sets it up.
- [ ] A `readonly` host has no pressed button, and so has a `disabled`
      one. The toolbar's `active` attribute is still kept in step, so
      the buttons are right when the host is enabled again.
- [ ] With `input-id`, the buttons follow the editor as without it.
- [ ] A `markdown-area:formatchange` event from an editor that is not
      the host's own, such as one in the page's content inside the
      host or beside it, changes nothing on the host's toolbar.
- [ ] A listener of the page on the host, and one on the document,
      still gets the editor's event.
- [ ] The host has no `active` attribute and no `activeFormats()`
      method, and it fires no event of its own.
- [ ] The README's "Toolbar" section says that the buttons of an
      `<md-input>` show the formats of the selection, and that a page
      asks the editor for the list.
- [ ] `npm test` exits 0.

## Notes

- The parts are looked up for each event, as `formatOnEvent()` does
  for `md-toolbar:format`, because `ctx.refs.editor` can go stale
  while the document loads.
- Set up the adopted editor too: `adoptParsedNodes()` passes it to the
  callback in `setup()`.
- With `input-id` the toolbar has a `for` and follows the same editor
  by itself. Both write the same value, and only a difference is
  written, so there is one attribute write for a change. A test cannot
  tell the two writers apart, and it does not have to.
- `MdInput.render()` never writes `active`. Do not add it to
  `toolbarAttrs()` in `src/forward.ts`: `syncToolbar()` writes only
  `disabled` and `for`.
- ADR-017 stands. Do not add a prop to `Props` or `FORWARDED`.
- Only one element has focus, so finish the steps on the host and
  save its state before you put a bare twin through the same steps.
- `setup` runs again only after a removal that lasts: remove the
  host, wait on a `setTimeout` of 0, then insert it.
- Wait for `markdown-area:formatchange` before reading the buttons,
  with the helper from ticket 07. `typeText()` drops a pending format.
- Each test fails first. One that passes at once has to fail against
  a broken copy of `src`.
- No test is written for the README sentence.
