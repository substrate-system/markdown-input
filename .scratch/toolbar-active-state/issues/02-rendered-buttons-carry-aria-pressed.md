# 02: Rendered buttons carry `aria-pressed`

**What to build:** A page author who renders on a server gets buttons
that carry the state attribute already, so nothing changes in the
markup when the page loads. Every built-in button is rendered with
`aria-pressed="false"`, and `MdToolbar.render({ active })` renders the
named buttons as pressed. Setup then has nothing to write on a
rendered toolbar, in the browser or after an upgrade of server markup.

See "Rendered markup" in `.scratch/toolbar-active-state/spec.md`.

**Blocked by:** 01

**Touches:** `src/toolbar-buttons.ts` (`commandHtml()`,
`builtInButtonsHtml()`, `buttonHtml()`), `src/toolbar-define-full.ts`
(`renderToolbar()`), `src/render.ts` (`toolbarHtml()`, only if it has
to change), `test/ssr.ts`, `test/browser/md-toolbar.ts`,
`test/browser/toolbar.ts`, `test/hydrate.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] In Node, each of the nine buttons from `MdToolbar.render({})` has
      `aria-pressed="false"`.
- [ ] In Node, `buttonHtml('bold')` has `aria-pressed="false"`.
- [ ] In Node, `MdToolbar.render({ active: 'bold italic' })` writes
      `active` on the host, `aria-pressed="true"` on those two buttons
      and `"false"` on the other seven.
- [ ] In Node, `MdToolbar.render({ active: 'bold', disabled: true })`
      writes both attributes on the host and `aria-pressed="false"` on
      every button.
- [ ] In Node, `MdToolbar.render()` with `children` and `active` writes
      the children as given.
- [ ] In Node, the toolbar from `MdInput.render()` has no `active`
      attribute and `aria-pressed="false"` on each of its nine buttons,
      for any props.
- [ ] In the browser, setup writes no attribute on an empty
      `<md-toolbar>` that it rendered, with or without `active`, and
      none on the toolbar of an `<md-input>`.
- [ ] In the browser, a toolbar parsed from `MdToolbar.render({ active:
      'bold' })` gets no attribute write when it is appended.
- [ ] In the browser, a toolbar whose buttons have no `aria-pressed`,
      as server markup from before this change, gets the attribute on
      each command button and throws nothing.
- [ ] On the hydrate page, the server-rendered standalone toolbar keeps
      its nodes and gets no attribute write when it upgrades.
- [ ] The markup of `MdToolbar.render({ active: 'bold' }, { children:
      '' })` without a boolean prop parses as XML with no error.
- [ ] `npm test` exits 0.

## Notes

- Not prototyped: that `MdToolbar.render()` writes a prop it is given
  as an attribute of the host, as it does for `for`. Check this first.
  If microtags does not write it, say so in a comment here before
  working around it.
- A built-in button's markup is written in one place, `commandHtml()`.
  The render function has to write what setup writes, or setup shows
  up as an attribute write.
- "Disabled wins" is the rule of ticket 01: a disabled toolbar has no
  pressed button. The host still carries `active`.
- `children` of `MdToolbar.render()` is markup and is written as it
  is. Setup adds the attribute to those buttons in the browser.
- The hydrate suite tests `dist/`, and `test/build-hydrate.mjs` renders
  its page with the server build. The "no attribute write" check there
  needs an observer that is in place before the host upgrades, so keep
  `_server-page.js` imported before the package.
- To check that a test in `test/hydrate.ts` or `test/ssr.ts` can fail,
  change a file in `dist/` or a copy of `src`, as `AGENTS.md`
  describes.
- No test reads the text of rendered HTML beyond its structure. Use
  `attrsOf()` in `test/ssr.ts`, or parse into a `<template>` in the
  browser.
- Chaos files that compare the toolbar's markup follow in ticket 04.
