# 01: A standalone `<md-toolbar for>` formats its target

**What to build:** A page author writes `<md-toolbar for="notes">`
beside a bare `<markdown-area id="notes">` and gets a working toolbar
with no script of their own. An empty toolbar shows the nine built-in
buttons. A toolbar with content between its tags keeps that content and
renders nothing. A click on a command button first fires a bubbling,
cancelable `md-toolbar:format` event from the toolbar, and then, unless
a listener cancelled it, calls `format(command)` on the target. The
toolbar names itself for assistive technology and says what it
controls.

This is the tracer bullet for
`.scratch/md-toolbar/spec.md`. It covers the sections "The element",
the first two points of "Buttons", and "Formatting: the event and
`for`". `<md-input>` does not use the new element yet (ticket 05), so
its helpers in `src/toolbar.ts` have to keep working.

**Blocked by:** None (can start immediately)

**Touches:** `src/toolbar-buttons.ts` (new: `COMMANDS` and the markup of
a built-in button), `src/toolbar-element.ts` (new: the builder, `setup`,
the `MdToolbarElement` type, `md-toolbar` in `HTMLElementTagNameMap` and
`md-toolbar:format` in `HTMLElementEventMap`),
`src/toolbar-define-full.ts` (new: `MdToolbar` with its render statics),
`src/toolbar.ts` (may take `COMMANDS` from the new module, otherwise
unchanged), `test/browser/md-toolbar.ts` (new area module),
`test/index.ts`, `test/ssr.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] An empty `<md-toolbar>`, and one that holds only whitespace, has
      the nine built-in buttons after it connects, in the order of
      `COMMANDS`. Each is a `<button type="button">` with
      `data-command`, `aria-label`, `title` and one hidden SVG icon. The
      first has `tabindex="0"` and the rest `-1`.
- [ ] A toolbar with content between its tags keeps the same nodes and
      adds none.
- [ ] A click on a command button of `<md-toolbar for="notes">` formats
      the element with that id. Its value equals that of a bare twin
      that got the same `format()` call.
- [ ] A target that is added to the page after the toolbar is formatted
      by a later click.
- [ ] The target is looked up in the toolbar's root node: a toolbar in a
      shadow root formats the target in that root, and not an element
      with the same id in the document.
- [ ] Each click on a command button dispatches one `md-toolbar:format`
      event from the toolbar host. It bubbles, is cancelable, and
      `detail.command` is the button's `data-command`. The target still
      has its old value when a listener runs.
- [ ] When a listener calls `preventDefault()`, the target is not
      formatted.
- [ ] With no `for`, with a `for` that names no element, and with a
      `for` that names an element without a `format()` method, the event
      still fires, nothing else happens, and no error reaches the
      window.
- [ ] The value of `data-command` is passed on as it is. A click on a
      button with a command the editor does not know fires the event
      with that command, and a `TypeError` reaches the window `error`
      event.
- [ ] A click on a button without `data-command`, and a click between
      two buttons, dispatches no event and changes nothing.
- [ ] Setup adds `role="toolbar"` and `aria-label="Formatting"` to a
      host that lacks them, and leaves the values a page wrote.
- [ ] `aria-controls` equals `for` while `for` has a value, follows a
      change of `for`, and is removed when `for` is removed. A
      hand-written `aria-controls` on a toolbar without `for` is
      removed.
- [ ] In Node, `MdToolbar.render({})` returns one `<md-toolbar>` host
      with the nine buttons in order and no `role` or `aria-label`.
      `MdToolbar.render({ for: 'notes' })` has `for` on the host, and
      `attrs` given to `render()` are written on the host.
- [ ] The rendered markup parses as XML, has no `style` attribute and
      holds no block element.
- [ ] Test code that reads `document.querySelector('md-toolbar')` and
      `ev.detail.command` in an `md-toolbar:format` listener type-checks
      with no cast.
- [ ] Every existing test of `<md-input>` still passes, unchanged, and
      `npm test` exits 0.

## Notes

- Checked on 2026-12-26 in headless Chromium with `microtags` 0.1.15,
  in a throwaway prototype: a component with no `r.one` ref renders an
  empty or whitespace-only host and leaves any other host alone;
  `ctx.emit(name, detail, { cancelable: true })` bubbles and returns
  `false` when a listener cancelled it; `for` works as a prop name, and
  the prop follows the attribute. So declare no `r.one` ref.
- The render function gets `children` as `""` when none is given, not
  `undefined`.
- A property write (`toolbar.for = 'x'`) changes the prop and not the
  attribute. Read the prop, not the attribute.
- microtags does not export its builder types, so annotate the builder
  and `MdToolbar` as `src/element.ts` and `src/define-full.ts` do, or
  the build fails with TS2883.
- The toolbar modules import only a type from `markdown-area`. They do
  not define the editor, and they never import `src/engine.js`.
- Until the main entry exports the toolbar (ticket 06), the test module
  imports `src/engine.js` first and then `src/toolbar-define-full.js`,
  so that it also runs when bundled alone.
- `tapout` fails a run on any uncaught error, and a listener in the
  bundle is too late to stop it. The unknown-command test needs the
  error stopped earlier: give `test:browser` a page with `--html` whose
  inline script records errors and stops only the expected one, as
  `test/hydrate.html` does. Keep the `tapout` run last in the script.
- Prior art: `test/browser/toolbar.ts` and the helpers in
  `test/browser/_helpers.ts`.
