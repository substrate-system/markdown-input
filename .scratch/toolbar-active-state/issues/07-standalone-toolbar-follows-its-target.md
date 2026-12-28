# 07: A standalone toolbar follows its target

**What to build:** A page author writes `for` on a toolbar and nothing
else, and its buttons show the formats of the target's selection. A
user who puts the caret in bold text sees the Bold button become
active. A press with nothing selected makes the button active, and
the next typed text has the format. The toolbar keeps its own `active`
attribute in step with the target, and the buttons show that
attribute, as ticket 01 built.

See "Following a target" in `.scratch/toolbar-active-state/spec.md`.

**Blocked by:** 01, 06

**Touches:** `src/toolbar-element.ts` (`setup`, `findTarget()`, the
`Target` type), `test/browser/md-toolbar.ts`,
`test/browser/_helpers.ts` (a wait for `markdown-area:formatchange`),
`test/generic.ts`, `test/hydrate.ts`, `test/_package.d.ts` (if the
suite needs a new export), `README.md` ("A standalone toolbar"),
`test/chaos/tooling.test.ts` (`MUTANTS`, if a `from` no longer applies)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] With a toolbar whose `for` names an editor, a selection in bold
      text gives the toolbar `active="bold"` and the Bold button
      `aria-pressed="true"`. Moving the selection to plain text
      removes the attribute and releases the button.
- [ ] A selection in bold text inside a list item presses both Bold
      and "Bulleted list".
- [ ] A press on Bold with bold text selected releases the button, and
      a press with plain text selected presses it.
- [ ] A press on Bold at a bare caret presses the button and changes
      no text. Text that is then inserted with
      `document.execCommand('insertText')` is bold in the target's
      `value`.
- [ ] The buttons keep their state when the target loses focus, to a
      button of the toolbar or to another element.
- [ ] A toolbar that is set up while its target already has a
      selection in bold text shows Bold as pressed, with no event.
- [ ] When `for` changes to another editor, the buttons show that
      editor's formats at once.
- [ ] A target that is added to the page after the toolbar, or that
      replaces an element with the same id, is followed.
- [ ] A target with no `activeFormats()` method is never read: an
      `active` that the page wrote stays, the event from it changes
      nothing, and nothing reaches the window as an error.
- [ ] A `markdown-area:formatchange` event from an editor that `for`
      does not name changes nothing on the toolbar.
- [ ] A value that the page wrote in `active` by hand is replaced at
      the target's next change.
- [ ] A toolbar and its target in one shadow root work as in the
      document.
- [ ] A listener of the page for `markdown-area:formatchange` on the
      document still gets the event.
- [ ] A toolbar with no `for` writes nothing to its `active`
      attribute.
- [ ] On another signal engine (`test/generic.ts`), a standalone
      toolbar presses Bold for a selection in bold text.
- [ ] On the hydrate page, the buttons of the server-rendered
      standalone toolbar follow the bare editor.
- [ ] The README's "A standalone toolbar" part says that the toolbar
      follows its target, that the target needs an `activeFormats()`
      method and the event for that, and that a page with another
      kind of target sets `active` itself.
- [ ] `npm test` exits 0.

## Notes

- The toolbar listens on its root node, the document or the shadow
  root that it is in, and filters by the target's id. The target is
  looked up for each event, as it is for a click. It does not stop the
  event.
- An empty result removes the `active` attribute. Only a difference is
  written.
- Write the function that reads a target and writes `active` on a
  toolbar once, and export it from the toolbar module. Ticket 08 uses
  it for the toolbar of an `<md-input>`.
- The toolbar modules import only types from `markdown-area`, and
  never `src/engine.js`. A test that needs a target imports
  `@substrate-system/markdown-area/generic` itself.
- A caret move reaches the editor through `selectionchange`, which is
  not synchronous. Wait for `markdown-area:formatchange` before you
  read the buttons. Put that wait in `test/browser/_helpers.ts`, since
  ticket 08 needs it too.
- `typeText()` selects the end of the value first, and that drops a
  pending format. To type into one, call
  `document.execCommand('insertText')` right after the press.
- `press()` clicks without moving focus. Call `button.focus()` first
  to test what a user's click does.
- A root node that changes while the toolbar is connected, such as a
  move into a shadow root inside one task, does not run setup again.
  The spec does not ask for that case. A target in another shadow root
  or document than the toolbar is out of scope, and so is clearing the
  state when `for` changes to a target with no `activeFormats()`.
- An element's `name` on the page can hide a member of `document`.
  Keep to `getRootNode()` and `getElementById()` as `findTarget()`
  does.
- Each test fails first. One that passes at once has to fail against
  a broken copy of `src`. For the hydrate seam, change a file in
  `dist/` and run without a build.
- No test is written for the README sentence.
