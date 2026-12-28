# Spec: command buttons show the active formats

**Status:** ready-for-agent

Source: a design session with the owner on 2026-12-26, against `wip`
at `348b208` (version 0.0.1), with `microtags` 0.1.15 and
`@substrate-system/markdown-area` 0.0.10 in `package.json`. Every
decision under Implementation Decisions is the owner's answer of that
day, except the ones listed under "Details filled in" in Further
Notes. The terms Toolbar, Command button, Built-in button, Target,
Editor, Format, Active and Pending format are used as
`docs/GLOSSARY.md` defines them.

This spec is the second of two. The first is in the `markdown-area`
repo, at `.scratch/active-formats/spec.md`. It gives the editor a
method, `activeFormats()`, and an event,
`markdown-area:formatchange`, and it defines when a format command is
active. This spec only shows that answer on the buttons. The part of
it that follows an editor needs a `markdown-area` release with that
work. The rest needs nothing and can be built at once. See "What
waits for the editor" below.

## Problem Statement

A user puts the caret in bold text, or selects the items of a list.
Every button in the toolbar looks the same as before. Nothing says
that Bold or "Bulleted list" applies to the selection, so the user
cannot tell whether a press will add the format or take it off.

A user who presses Bold with nothing selected gets no sign from the
toolbar that the next typed text will be bold.

A screen reader announces each command button as a plain button. It
cannot say that a format is on.

A page author who wants to style the button of an active command has
nothing to select it by.

## Solution

Every command button is active or inactive. It is active when all of
the selection has its command's format, or when that format is
pending, and it carries that state as `aria-pressed`.

An active button has the border that a button under the pointer has
today. A button under the pointer gets a lighter border instead, so
the two can be told apart.

The buttons of an `<md-input>` follow its editor. The buttons of a
standalone toolbar follow its target. A page with a target of its own
kind can set the active commands itself, with one attribute on the
toolbar.

## User Stories

1. As a user, I want the Bold button to have a border while my caret
   or selection is in bold text, so that I know the format is on.
2. As a user, I want several buttons to be active at once, such as
   Bold and "Bulleted list" for bold text in a list item, so that I see
   every format the text has.
3. As a user, I want a button to become active when I press it with
   nothing selected, so that I know my next typed text gets the
   format.
4. As a user, I want the buttons to keep their state while focus is
   in the toolbar, so that I can see it when I press or move between
   buttons.
5. As a user, I want a lighter border on the button under my pointer,
   so that I can tell it from an active one.
6. As a user of a screen reader, I want each command button announced
   as pressed or not pressed, so that I know which formats are on.
7. As a user, I want no button of a disabled toolbar to look active,
   so that a button I cannot use does not look usable.
8. As a page author, I want the buttons I wrote myself to show the
   state too, so that a custom toolbar works like the built-in one.
9. As a page author, I want to select an active button in CSS by one
   attribute, so that I can give it my own look.
10. As a page author, I want a standalone toolbar to follow its target
    with no code from me, so that `for` is all I write.
11. As a page author with my own kind of target, I want to tell the
    toolbar which commands are active, so that its buttons show the
    state of my editor.
12. As a page author who renders on a server, I want the rendered
    buttons to carry the state attribute already, so that nothing
    changes in the markup when the page loads.

## Implementation Decisions

### The state on the buttons

- Every command button carries `aria-pressed`, `"true"` when it is
  active and `"false"` when it is not. That attribute is the only
  carrier of the state: assistive technology reads it, and the
  stylesheet and a page's CSS select by it. There is no class and no
  `data-` attribute for it.
- A command button is any `<button>` with `data-command`, at any depth
  in the toolbar, as today. A page's own command buttons get the
  attribute too. A button with no `data-command` never gets it.
- A button is active when its `data-command` is one of the toolbar's
  active commands and the toolbar is not `disabled`. While the toolbar
  is `disabled`, every command button is inactive.
- The toolbar writes only a difference, so markup that already agrees
  is left alone.
- Nothing watches for new buttons. A button that is added later gets
  the attribute when the active commands or `disabled` next change, as
  it gets `disabled` today.

### The `active` attribute

- `<md-toolbar>` has a new prop, `active`: the active commands as
  names separated by spaces. No attribute, or an empty one, means that
  no command is active.
- It is the single input of the state. The toolbar reads nothing else
  to decide what a button shows.
- A name that no button has is ignored. The names are not checked
  against a list, as `data-command` is not, so `underline` works for a
  page's own button.
- Three writers set it:
  - a toolbar with a `for` target keeps it in step with the target;
  - an `<md-input>` sets it on its toolbar;
  - a page with a target of its own kind sets it by hand.
- A value that a page writes by hand is replaced at the next change,
  when the toolbar follows a target or is inside an `<md-input>`.

### Following a target

- A toolbar with `for` listens for `markdown-area:formatchange` on its
  root node, the document or the shadow root that it is in. When the
  event comes from the element with that id, it calls the target's
  `activeFormats()` and writes the result to its own `active`
  attribute. An empty result removes the attribute.
- It also reads the target once at setup and whenever `for` changes.
- The target is looked up for each event, as it is for a click, so a
  target that is added or replaced after the toolbar is followed.
- A target can be any element. One with no `activeFormats()` method is
  never read: the toolbar writes nothing, every button stays as the
  `active` attribute says, and nothing throws.
- The toolbar does not stop the event. A page can listen for it too.
- The buttons keep the state while the target does not have focus. The
  editor keeps its selection then, and fires no event.

### Inside `<md-input>`

- The host listens on itself for `markdown-area:formatchange`, which
  bubbles from its editor. When the event comes from its own editor,
  it calls the editor's `activeFormats()` and writes the result to the
  `active` attribute of its toolbar.
- It also reads the editor once at setup, and again for an editor
  that replaces the rendered one while the document loads.
- The parts are looked up for each event, as the listener for
  `md-toolbar:format` does.
- With `input-id`, the toolbar has a `for` and follows the same editor
  by itself as well. Both write the same value, and only a difference
  is written.
- `<md-input>` gets no new method, property, attribute or event of its
  own. [ADR-017](../../docs/adr/ADR-017-no-custom-events.md) stands.
  A page that wants the list asks the editor, and the editor's event
  bubbles out of the host.
- A `disabled` or `readonly` `<md-input>` disables its toolbar, so its
  buttons are inactive. The attribute is still kept in step, so the
  state is right when the toolbar is enabled again.

### Rendered markup

- The built-in buttons carry `aria-pressed="false"` in their markup,
  from `buttonHtml()` and from the render function, on a server too.
  Setup then has nothing to write on a rendered toolbar.
- `MdToolbar.render({ active })` writes the attribute on the host and
  `aria-pressed="true"` on the built-in buttons that it names, unless
  `disabled` is given too.
- `MdInput.render()` never writes `active`. Its toolbar is rendered
  with every button inactive.
- `children` given to `MdToolbar.render()` are written as they are.
  Setup adds the attribute to them in the browser.
- Server markup from before this change has no `aria-pressed`. Setup
  adds it, so a page whose server and client differ by this change
  still works. There is no breaking change.
- The markup stays well-formed XML.

### Stylesheet

- An active button has the `currentcolor` border, which is today's
  hover border.
- A button under the pointer has a lighter border:
  `color-mix(in srgb, currentcolor 40%, transparent)`. It needs no new
  variable and follows the page's text color on a light or a dark
  page.
- An active button under the pointer keeps the full border.
- A disabled button has no border, whatever its `aria-pressed` says.
- The rules select `[aria-pressed="true"]`, nested in the button rule.
  They cover a page's own buttons, as the other button rules do.
- The focus outline does not change.

### What waits for the editor

- These need no new editor and come first: the `active` prop,
  `aria-pressed` on the buttons from it, `disabled`, the rendered
  markup and the stylesheet.
- These need a `markdown-area` release that has `activeFormats()` and
  `markdown-area:formatchange`: following a target, and the wiring in
  `<md-input>`. A `^` range on a `0.0.x` version matches that one
  version, so the range in `package.json` is edited by hand to that
  release. The line under the table in `docs/adr/INDEX.md` names the
  versions and changes with it.
- The toolbar modules still import only types from `markdown-area`.

### Documents

- **ADR-025**, new: the toolbar shows the active commands from an
  `active` attribute and carries them as `aria-pressed`. It records
  the alternative that was turned down, an `<md-input>` that writes
  the buttons of its toolbar directly, and why the wrapper and a
  standalone toolbar share one input. ADR-023 stays current.
  `docs/adr/INDEX.md` gets a row.
- The README's "Toolbar" section: the `active` attribute, the
  `aria-pressed` hook with an example of a page's own CSS, and that a
  standalone toolbar follows its target.
- `docs/GLOSSARY.md` has "Format", "Active" and "Pending format" since
  the session. Check them against what is built.
- `AGENTS.md` gets what the work teaches, under "Source and browser
  suite".
- Run `npm run toc` if a README heading changes.

## Testing Decisions

A good test here does what a page or a user does (write markup, put a
selection in an editor, click a button, set an attribute) and checks
what the page can observe: the `aria-pressed` of each button, the
`active` attribute of the toolbar, the target's `value`, and errors on
the window. No test reads a CSS value, the docs or the text of
rendered HTML beyond its structure.

This is new behaviour, so its tests fail first. A test that passes at
once has to be shown to fail against a broken copy, as `AGENTS.md`
describes.

The owner confirmed these seams. All exist already.

- **Browser element seam** (`test/index.ts`, in `npm test`).
  - The standalone toolbar area. Without an editor: `active` set by
    hand presses the buttons that it names and no others; removing it
    releases them; a `disabled` toolbar has none pressed and gets them
    back when it is enabled; a page's own command button follows, one
    with `data-command="underline"` too; a button with no
    `data-command` gets no attribute; setup writes nothing on rendered
    markup. With a target: a selection in bold text presses Bold, and
    moving it out releases it; two formats press two buttons; a press
    on a button flips its state; a press at a bare caret presses the
    button and the typed text has the format; the state stays when the
    target loses focus; a target added after the toolbar is followed;
    a target with no `activeFormats()` leaves the buttons alone and
    throws nothing.
  - The `<md-input>` area. The same selection, press and pending
    cases through the host's own toolbar; a `readonly` host has no
    pressed button; the editor's event still reaches a listener on the
    page.
  - Prior art: `test/browser/md-toolbar.ts` and
    `test/browser/toolbar.ts`, with `mount()`, `parts()`, `press()`
    and `select()` from `test/browser/_helpers.ts`. To see which
    attributes setup writes, observe a mounted container and read
    `takeRecords()`, as `AGENTS.md` describes.
  - A caret move reaches the editor through `selectionchange`, which
    is not synchronous. Wait for `markdown-area:formatchange` before
    reading the buttons.
  - `typeText()` selects the end of the value first, and that drops a
    pending format. To type into one, call
    `document.execCommand('insertText')` right after the press.
- **Generic seam** (`test/generic.ts`). One check that a standalone
  toolbar follows its target on another signal engine.
- **Node seam** (`test/ssr.ts`). Every built-in button from
  `MdToolbar.render()`, `MdInput.render()` and `buttonHtml()` carries
  `aria-pressed`. `MdToolbar.render({ active })` writes the attribute
  on the host and marks the named buttons only, and `disabled` wins.
  Prior art: the `MdToolbar.render()` tests in that file, with
  `attrsOf()`.
- **Hydrate seam** (`test/hydrate.ts`). The server-rendered standalone
  toolbar on that page still keeps its nodes and gets no attribute
  write when it upgrades, and its buttons follow the bare editor.
- **Chaos regression seam** (`test/chaos/`, `npm run test:chaos`). No
  new property. The suite is kept green: the mutants in
  `tooling.test.ts` that name source text, and any file that compares
  the toolbar's markup.

The tests of a toolbar with no editor come with the first part of the
work. The ones with a target or an `<md-input>` wait for the editor's
release.

`npm test` and `npx stylelint src/*.css` must exit 0. The chaos files
that changed must pass on Chromium and on WebKit, and the whole chaos
suite is run once at the end.

## Out of Scope

- When a format command is active, pending formats, and every change
  to what a command does. They are the editor's, in the first spec.
- A new method, property or event on `<md-input>`.
- An observer for buttons added after setup.
- Clearing the state when `for` changes to a target that has no
  `activeFormats()`.
- A toolbar that follows the `disabled` or `readonly` of its target.
- A target in another shadow root or document than the toolbar.
- Another look for an active button, such as a filled background, and
  rules for forced colors.
- Customizing the toolbar of an `<md-input>`.
- New chaos properties. A bare twin has no buttons to compare with.
- New commands, and a built-in Underline button.
- The version number of the release.

## Further Notes

**Read, not run.** These were not prototyped. The first ticket that
needs one should check it before anything is built on it:

- `MdToolbar.render()` writes a prop that it is given as an attribute
  of the host, as it does for `for`.
- `lightningcss` keeps `color-mix()` with `currentcolor` as it is in
  the built stylesheet, plain and minified. It cannot be worked out
  ahead of time, because `currentcolor` is known only on the page.
- `stylelint` accepts the new rules. It wants `currentcolor` in lower
  case.
- `markdown-area:formatchange` reaches a listener on the document or
  on a shadow root from an editor inside it.

**Details filled in.** The session did not ask these. They follow from
its answers, and the owner can change them:

- `buttonHtml()` writes `aria-pressed="false"` too, so a button that a
  page picks agrees from the start.
- A standalone toolbar listens on its root node and filters by the
  target's id, so that a target added later is followed.
- An empty result removes the `active` attribute.
- A target with no `activeFormats()` is not read, and the toolbar then
  writes nothing, so a page's own `active` stays.
- With `input-id`, both the wrapper and the toolbar write the
  attribute.
- The attribute is kept in step while the toolbar is disabled.
- `MdInput.render()` never writes `active`.
- The generic suite gets one check.
- The split into a part that needs no editor release and a part that
  does.

## Comments
