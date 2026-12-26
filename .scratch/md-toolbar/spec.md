# Spec: the toolbar becomes an `<md-toolbar>` element

**Status:** ready-for-agent

Source: a design session with the owner on 2026-12-26, against `main`
at `1783f6e` (version 0.0.1), with `microtags` 0.1.15 and
`@substrate-system/markdown-area` 0.0.8 in `package.json`. Every
decision under Implementation Decisions is the owner's answer of that
day, except the ones listed under "Details filled in" in Further Notes.
The terms Toolbar, Command button, Built-in button, Target and Editor
are used as `docs/GLOSSARY.md` defines them.

## Problem Statement

The toolbar is markup that only `<md-input>` can write. A page author
gets the nine buttons, in one order, in one place: before the editor,
inside the host.

A page author who wants more control has no way to get it:

- A toolbar cannot stand anywhere else on the page, for example in a
  sticky header, above a bare `<markdown-area>`.
- The buttons cannot be chosen. A comment box that wants only bold,
  italic and link still shows all nine.
- A page cannot add a button of its own to the toolbar and have it
  share the arrow keys and the single tab stop.
- A page cannot tell a toolbar edit from typing, because the only event
  is the editor's `input`.
- The toolbar cannot be imported by itself. Its code is reachable only
  as a helper module of `<md-input>`.

ADR-015 chose this on purpose. It called a toolbar element "a second
custom element to define, render on a server and hydrate, with nothing
to do that plain markup cannot". The owner now wants the consumer to
have the control, which plain markup inside the host cannot give.

## Solution

The toolbar is a custom element of its own, `<md-toolbar>`, in its own
module, with its own entry points and stylesheet. `<md-input>` imports
it and renders one before its editor, so an `<md-input>` looks and
works as it does now: the same nine buttons, the same style, the same
keyboard navigation.

A page can also use `<md-toolbar>` alone:

- An empty `<md-toolbar>` shows the nine built-in buttons.
- `for` names the target by its id. A click on a command button formats
  the target.
- A page can write its own buttons between the tags. The package
  exports the built-in buttons, so a page can pick from them.
- A click on a command button fires an `md-toolbar:format` event first.
  A page can listen to it, or cancel it.

## User Stories

1. As a page author, I want to import `<md-toolbar>` without
   `<md-input>`, so that a page with a bare `<markdown-area>` loads
   only what it uses.
2. As a page author, I want `<md-toolbar for="notes">` to format the
   element with that id, so that I can put the toolbar anywhere on the
   page with no script of my own.
3. As a page author, I want an empty `<md-toolbar>` to show the nine
   built-in buttons, so that the simple case needs no markup.
4. As a page author, I want to write my own command buttons between the
   tags, so that I choose which commands show, in what order and with
   which icons.
5. As a page author, I want to get the markup of a built-in button from
   the package, so that my subset looks like the rest.
6. As a page author, I want a button of my own without `data-command`
   inside the toolbar to share the arrow keys and the one tab stop, so
   that the toolbar stays one control for a keyboard user.
7. As a page author, I want an event before a command button formats,
   so that I can record toolbar edits or cancel one.
8. As a page author, I want `disabled` on the toolbar to disable its
   command buttons, so that I can switch it off with my own editor.
9. As a server author, I want `MdToolbar.render()` to return complete
   markup, with all nine buttons or with the ones I give it, so that
   the browser only has to add listeners.
10. As a user of `<md-input>`, I want the toolbar to look and work as
    it did, so that the change is invisible to me.
11. As a keyboard user, I want the toolbar to be one tab stop, with
    Left, Right, Home and End moving between buttons and skipping the
    disabled ones, so that I never land on a button I cannot use.
12. As a screen reader user, I want the toolbar to say what it
    controls when the page gave it a target, so that I know which field
    a button changes.
13. As a maintainer, I want the decision and its reason in an ADR that
    supersedes ADR-015, so that a reader does not find two records that
    disagree.

## Implementation Decisions

### The element

- `<md-toolbar>` is a `microtags` element with its own render function,
  as `<md-input>` is. It is defined in its own module.
- The host carries `role="toolbar"` and an `aria-label`. The buttons
  are its children. There is no inner wrapper.
- A render function writes only inner HTML, so the host's `role` and
  `aria-label` come from whoever writes the tag. Setup adds
  `role="toolbar"` and `aria-label="Formatting"` when the attribute is
  missing, and leaves a value the page wrote.
- The element has two props, `disabled` (boolean) and `for`.
- It declares no `r.one` ref. By the rule of `microtags`, an empty host
  is then rendered, and a host with any content is taken as rendered
  already and only set up. "Empty" is the `microtags` meaning: no
  element children, no comments, no text other than whitespace.
- Markup rules of ADR-015 stay: the rendered markup is well-formed XML,
  has no `style` attribute and holds no block element.
- `<md-toolbar>` is defined before `<md-input>`, because the module of
  `<md-input>` imports it first.

### Buttons

- An empty `<md-toolbar>` renders the nine built-in buttons, in today's
  order, with today's markup: `type="button"`, `data-command`,
  `aria-label`, `title`, the inline SVG icon, and `tabindex="0"` on the
  first and `-1` on the rest.
- A page can write its own content between the tags. The toolbar uses
  it as it is and renders nothing.
- A command button is any `<button>` with `data-command`, at any depth
  inside the toolbar. The value is not checked against a list. The
  toolbar passes it on, so `data-command="underline"` works. An unknown
  command throws a `TypeError` from the editor's `format()`, and that
  reaches the window `error` event.
- The package exports the built-in buttons in three forms:
  - `COMMANDS`, the list with each command, label and icon path.
  - `buttonHtml(command)`, the markup of one built-in button as a
    string. It writes no `tabindex`. A command with no built-in button
    throws a `TypeError`.
  - `MdToolbar.render(props, { children })`. With `children` it writes
    them in place of the nine. Without, it writes all nine.

### Keyboard and tab stop

- The arrow keys, Home, End, the roving `tabindex` and the stylesheet
  cover every `<button>` in the toolbar, at any depth, with or without
  `data-command`.
- Setup leaves one tab stop. It keeps the first button that has
  `tabindex="0"`, or picks the first button when none has it, and gives
  every other button `-1`. It writes only what differs, so on the
  built-in markup it writes nothing.
- The button that had focus last is the tab stop, as now.
- Left and Right move to the nearest button in that direction that is
  not disabled, and stop at the ends. Home and End go to the first and
  the last button that is not disabled. A key with Alt, Ctrl or Meta is
  left to the browser.

### Formatting: the event and `for`

- A click on a command button dispatches `md-toolbar:format` from the
  toolbar host. The event bubbles, is cancelable, and has
  `detail: { command }`. Nothing is formatted before it.
- When no listener cancelled it, the toolbar looks up its target and
  calls `format(command)` on it. The target is the element whose id is
  the value of `for`, looked up in the toolbar's root node at the time
  of the click, so a target that arrives later works. The target can be
  any element with a `format()` method. With no `for`, no such element
  or no such method, the toolbar does nothing more.
- A click on a button without `data-command`, or between two buttons,
  dispatches nothing.
- The toolbar keeps `aria-controls` equal to `for`: set while `for` has
  a value, removed while it has none.
- The toolbar module imports only a type from `markdown-area`. It does
  not define the editor.

### `disabled`

- The toolbar's `disabled` owns the `disabled` state of its command
  buttons, and of no other button. A page's own buttons keep the state
  the page gave them.
- A button added after setup takes the toolbar's state the next time
  `disabled` changes. No observer watches for new buttons.
- A standalone toolbar does not follow the `disabled` or `readonly` of
  its target. The page sets `disabled` on the toolbar.

### Inside `<md-input>`

- The render function of `<md-input>` writes its toolbar through
  `MdToolbar.render()`, and passes `role`, `aria-label` and, with
  `input-id`, `aria-controls` as attributes. Server markup is then
  complete, and setup has nothing to write on it.
- The toolbar ref is `:scope > md-toolbar`. The code that tells a
  served toolbar from other parsed nodes matches the same element.
- `<md-input>` listens for `md-toolbar:format` on itself. For an event
  from its own toolbar that is not cancelled, it calls `format()` on
  its editor and then `preventDefault()`. There is one path that
  formats, and the toolbar's own `for` path never runs a second time.
  A page cancels a command with a listener on the toolbar, or a
  capturing listener above it.
- `<md-input>` gives its toolbar `disabled` while the host is
  `disabled` or `readonly`, and `for` with the value of `input-id`.
  Both are written as attributes of the toolbar, so that a clone or a
  parsed copy has them.
- The refs of `<md-input>` can go stale while the document loads, as
  `AGENTS.md` says. The listener has to use the toolbar and the editor
  that the host has at the time of the event.
- The toolbar of an `<md-input>` cannot be customized. A page that
  wants its own buttons uses a standalone toolbar with a bare
  `<markdown-area>`. Full server markup with a custom toolbar happens
  to work, since both refs resolve, and is not documented.
- ADR-022 is unchanged: a host that lost its toolbar builds it again.
- `<md-input>` itself still emits no event (ADR-017).

### Entry points and files

- Two new entries, `./toolbar` and `./toolbar/generic`. Each has a
  server, a client and a hydrate build, chosen by the same conditions
  in the same order as the existing entries. Only the server builds
  also ship as CommonJS.
- `./toolbar` registers the Preact engine first. `./toolbar/generic`
  registers no engine, and its modules never import the engine module.
- The explicit `./toolbar` export replaces what the `./*` wildcard
  resolves today, which is the helper module.
- The server and client builds export `MdToolbar` with its render
  statics, `COMMANDS`, `buttonHtml` and the element's type. The hydrate
  builds export `MdToolbar` without render statics and no render code.
  In a hydrate build an empty `<md-toolbar>` stays empty and throws
  nothing, since a toolbar without buttons is legal.
- The main entries (`.` and `./generic`) export the same toolbar names
  as their own build of the toolbar entry.
- Minified client and hydrate builds of the new entries are built with
  the existing ones.
- Source files are flat, with a `toolbar-` prefix, in the shape the
  main element has: `toolbar-element.ts` (builder and setup),
  `toolbar-buttons.ts` (`COMMANDS` and `buttonHtml`),
  `toolbar-define-full.ts`, `toolbar-define-hydrate.ts`, and six entry
  files. `src/toolbar.ts` becomes the client entry of `./toolbar`, and
  the helpers in it now move out.
- The types name `md-toolbar` in `HTMLElementTagNameMap` and
  `md-toolbar:format` in `HTMLElementEventMap`.

### Stylesheet

- The toolbar's rules move to `src/toolbar.css`, under `md-toolbar`,
  with the declarations they have now. The button rules apply to every
  `<button>` in the toolbar.
- `src/index.css` imports it, so `./css` and `./min/css` still hold
  everything.
- The toolbar's stylesheet alone is exported as `./toolbar/css` and
  `./min/toolbar/css`. It does not include the editor's stylesheet.
- No other CSS changes.

### Breaking change

Server markup from 0.0.1 has a `<span role="toolbar">`. A new client
treats such a host as one that lost its toolbar and builds it again.
This is accepted. The changelog is built from commit messages, so the
commit that changes the ref carries a `BREAKING CHANGE:` line that says
server and client must come from the same version.

### Documents

- ADR-023, "The toolbar is an `<md-toolbar>` element", supersedes
  ADR-015. It gives the reason (the consumer gets control), and holds
  `for`, the event, built-in and authored buttons, the keyboard rules,
  `disabled`, and the table of the nine commands. It says that the
  toolbar's event is how a page tells a toolbar edit from typing.
- ADR-024 restates ADR-012 with the toolbar as `<md-toolbar>` and the
  ref `:scope > md-toolbar`, and supersedes it.
- ADR-015 and ADR-012 get a `**Status:** Superseded by ...` line and
  are otherwise left as they are. `docs/adr/INDEX.md` gets both new
  rows and both changed ones.
- ADR-016 gains a line that `input-id` is also the toolbar's `for`.
  ADR-020 gains the new entries. ADR-021 gains the new test modules.
  ADR-017 is not changed.
- The Toolbar entry of `docs/GLOSSARY.md` gets a link to ADR-023. The
  four terms are in the glossary already.
- The README gets a "Toolbar" section: the element, its entries and
  stylesheet, `for`, the event, authored buttons and `buttonHtml`,
  `disabled`, and that server and client must match. Then
  `npm run toc`.
- `example/` gets a section with a standalone `<md-toolbar for>` that
  holds three authored buttons, beside a bare `<markdown-area>`.
  `example-ssr/` shows the same through `MdToolbar.render()`.
- `AGENTS.md` is corrected where it names `toolbarHtml()`, `COMMANDS`
  in `src/toolbar.ts`, ADR-015 as the list of commands, and where a
  new entry goes.

## Testing Decisions

A good test here does what a page or a user does (write markup, click a
button, press a key, set an attribute, listen for an event) and checks
what the page can observe: which element has focus, the `tabindex` and
`disabled` of buttons, the target's `value`, the events that fired and
errors on the window. No test reads the text of rendered HTML beyond
its structure, a CSS value or the docs.

Most of this is new behaviour, so its tests fail first. A test that
passes at once, such as one that pins an `<md-input>` behaviour that
does not change, has to be shown to fail against a broken copy, as
`AGENTS.md` describes.

The owner confirmed these seams. All exist already.

- **Browser element seam** (`test/index.ts`, in `npm test`).
  - A new area module for the standalone toolbar: an empty host renders
    nine buttons; authored content is kept; `for` formats the target,
    also one that is added after the toolbar; the event fires once per
    click with the command, and a cancelled one formats nothing; an
    unknown command reaches the window `error` event; a button without
    `data-command` fires no event but takes part in the arrow keys;
    setup leaves one tab stop on authored buttons; the arrow keys, Home
    and End skip disabled buttons; `disabled` reaches command buttons
    only; `aria-controls` follows `for`; setup adds `role` and
    `aria-label` and keeps the page's own.
  - The existing toolbar area keeps its tests of `<md-input>`, with the
    selector changed. It gains: the host formats once when a click
    fires the event, a listener on the toolbar can cancel a command,
    and `input-id` reaches the toolbar as `for`.
  - Prior art: `test/browser/toolbar.ts`, with `mount()`, `parts()`,
    `press()`, `select()` and `twin()` from `test/browser/_helpers.ts`.
    For a formatted value, compare with a bare twin that got the same
    `format()` call.
- **Generic seam** (`test/generic.ts`). One check that a standalone
  toolbar renders and formats its target on another signal engine.
- **Node seam** (`test/ssr.ts`). `MdToolbar.render()` writes nine
  buttons, writes the given `children` in their place, and writes
  `disabled` and `for` on the host. `MdInput.render()` writes an
  `<md-toolbar>` host with `role` and `aria-label`. `buttonHtml()`
  throws on a command with no built-in button. Prior art: the
  `render()` tests in that file.
- **Package seam** (`test/dist.ts`). One row in `ENTRIES` for each new
  entry, which runs the checks of conditions, types, CommonJS and
  minified files. The two stylesheet exports resolve.
- **Hydrate seam** (`test/hydrate.ts`). The page gains a
  server-rendered standalone toolbar and a bare editor. The toolbar
  keeps its nodes when it upgrades, a click formats the target, the
  class has no render statics, and an empty `<md-toolbar>` stays empty
  with no error. `test/_package.d.ts` declares the new exports.
- **Chaos regression seam** (`test/chaos/`, `npm run test:chaos`). No
  new property. The suite is updated to stay green:
  `window.__chaos.rendered()` and every selector for the toolbar, the
  mutants in `tooling.test.ts` that name source text, the literal
  lists of entries and minified files in the package suites, and the
  counts of build tool calls in the `-partial` test.

`npm test` and `npx stylelint src/*.css` must exit 0. The chaos files
that changed must pass on Chromium and on WebKit, and the whole chaos
suite is run once at the end.

## Out of Scope

- Customizing the toolbar of an `<md-input>`: an authored
  `<md-toolbar>` between its tags, or a `commands` attribute. It would
  change the content model of ADR-014.
- A `commands` attribute on `<md-toolbar>`.
- A toolbar that follows the `disabled` or `readonly` of its target.
- An observer for buttons added after setup.
- New chaos properties for the standalone toolbar. The toolbar holds
  no text and no form state. If it proves fragile, that is a follow-up
  spec.
- Reading server markup from 0.0.1.
- New commands, and the tabs, suggest and attach features.
- Preact bindings, and a shadow root for the toolbar.
- The version number of the release.

## Further Notes

**Read, not run.** These rest on the `microtags` 0.1.15 README and were
not prototyped. The first ticket should check them in a browser before
anything is built on them:

- A component with no `r.one` ref renders an empty host and leaves a
  host with content alone.
- A nested `<md-toolbar>` with buttons, written by the render function
  of `<md-input>`, upgrades as rendered markup. `microtags` 0.1.12 lost
  content around a nested custom element, and 0.1.13 fixed that for the
  editor.
- `ctx.emit(name, detail, options)` takes `cancelable` and returns
  `false` for a cancelled event.
- `for` works as a prop name.

**Details filled in.** The session did not ask these. They follow from
its answers, and the owner can change them:

- `buttonHtml()` writes no `tabindex` and throws on a command with no
  built-in button.
- `aria-controls` mirrors `for` exactly, as it mirrors `input-id`
  today, so a hand-written `aria-controls` without `for` is removed.
- `<md-input>` listens on itself, not on its toolbar, so that a page's
  listener on the toolbar runs first and can cancel.
- `<md-input>` writes `disabled` and `for` to its toolbar as
  attributes.
- The hydrate builds export neither `COMMANDS` nor `buttonHtml`.
- `MdToolbar.render()` called by a page writes no `role` or
  `aria-label` unless the caller passes them as `attrs`. Setup adds
  them in the browser.
- The generic suite gets one toolbar check.
