# 05: `<md-input>` renders an `<md-toolbar>` (breaking)

**What to build:** An `<md-input>` renders an `<md-toolbar>` before its
editor in place of the `<span role="toolbar">`, and looks and works as
it did: the same nine buttons, the same keyboard navigation, one undo
step and one `input` event for each click. A page can now listen for
`md-toolbar:format` on the toolbar of an `<md-input>`, and cancel a
command. `input-id` reaches the toolbar as `for`, and `disabled` or
`readonly` on the host reaches it as `disabled`.

This is the breaking change: server markup from 0.0.1 is no longer
taken as rendered. See "Inside `<md-input>`" and "Breaking change" in
`.scratch/md-toolbar/spec.md`.

**Blocked by:** 01, 03, 04

**Touches:** `src/render.ts` (`renderMdInput`), `src/element.ts` (`Refs`,
the toolbar ref, `setupParts`, the format listener), `src/adopt.ts`
(`isToolbar`), `src/define-full.ts`, `src/define-hydrate.ts`,
`src/toolbar-define-hydrate.ts` (new: `MdToolbar` without a render
function), `src/toolbar.ts` (deleted once nothing imports it),
`scripts/build-cjs.mjs` (`esmOnly`), `test/browser/_helpers.ts`,
`test/browser/toolbar.ts`, `test/browser/attributes.ts`,
`test/browser/forms.ts`, `test/browser/element.ts`,
`test/browser/content.ts`, `test/browser/moves.ts`,
`test/browser/server-markup.ts`, `test/ssr.ts`, `test/generic.ts`,
`test/hydrate.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `MdInput.render({})` returns a host with two children: an
      `<md-toolbar>` with `role="toolbar"`, an `aria-label` and nine
      buttons, and then the editor.
- [ ] `MdInput.render()` with `input-id` writes `for` and
      `aria-controls` with that value on the toolbar. With `disabled` or
      `readonly` it writes `disabled` on the toolbar and on its nine
      buttons.
- [ ] Server markup from `MdInput.render()` keeps its nodes when it
      connects, and setup writes no attribute and adds no node on its
      toolbar.
- [ ] An empty `<md-input>` in the browser has an upgraded `<md-toolbar>`
      first and the editor second, and stays in one piece inside a
      `<p>`.
- [ ] A click on a toolbar button formats the editor once: one `input`
      event, one undo step, and the value of a bare twin that got the
      same `format()` call. This also holds when `input-id` is set.
- [ ] A click fires one `md-toolbar:format` event whose target is the
      toolbar. A listener above the host sees it with `defaultPrevented`
      true.
- [ ] A listener on the toolbar that calls `preventDefault()` cancels
      the command: the editor keeps its value and no `input` fires. A
      capturing listener above the toolbar can do the same.
- [ ] An `md-toolbar:format` event that does not come from the host's
      own toolbar formats nothing.
- [ ] `input-id` on the host is the `for` attribute of its toolbar. It
      follows a change and is removed with it, and `aria-controls`
      follows.
- [ ] The toolbar has the `disabled` attribute while the host is
      `disabled` or `readonly`, and loses it when the host is neither.
      The nine buttons follow.
- [ ] A clone and a reparsed copy of a host have the toolbar's `for` and
      `disabled` attributes of the original.
- [ ] The existing tests of the toolbar of `<md-input>` pass with the
      selector changed: the nine buttons in order, the names, the icons,
      well-formed XML, the tab stop, Left, Right, Home and End, undo and
      redo, and a focused button.
- [ ] A host that lost its toolbar still builds it again after a lasting
      removal (ADR-022).
- [ ] The hydrate build defines `<md-toolbar>` without render code: the
      hydrate suite passes, and the package suite's check that a hydrate
      build registers no render support passes.
- [ ] The generic suite passes on its own signal engine.
- [ ] `<md-input>` dispatches no event of its own (ADR-017).
- [ ] The commit that changes the ref has a `BREAKING CHANGE:` line in
      its message. It says that server markup and the client script must
      come from the same version.
- [ ] `npm test` exits 0.

## Notes

- Checked on 2026-12-26 in headless Chromium with `microtags` 0.1.15: a
  nested toolbar element with buttons, written by the render function of
  an outer element that has refs for it and for a `<markdown-area>`,
  upgrades as rendered markup. It is set up once, its buttons are not
  rendered again, content between the outer tags still becomes the
  editor's value, and a `<p>` around the host is not split.
- The render function writes the toolbar through `MdToolbar.render()`
  and passes `role`, `aria-label` and, with `input-id`, `aria-controls`
  as `attrs`.
- `<md-input>` listens on itself, not on its toolbar, so that a page's
  listener on the toolbar runs first. After it formats, it calls
  `preventDefault()`, so the toolbar's own `for` path does not format a
  second time.
- `ctx.refs` can go stale while the document loads, because
  `src/adopt.ts` replaces the rendered parts with served ones. The
  listener has to use the toolbar and the editor that the host has at
  the time of the event. The load-timing chaos files check this, and
  ticket 11 runs them.
- Write `disabled` and `for` to the toolbar as attributes. A property
  write does not reach the attribute, and a clone needs the attribute.
- The module of `<md-input>` imports the toolbar module first, so
  `<md-toolbar>` is defined before `<md-input>`. The full builds import
  `src/toolbar-define-full.js` and the hydrate builds
  `src/toolbar-define-hydrate.js`, which must not import render support.
- `test/browser/attributes.ts` and `test/browser/forms.ts` author server
  markup with `toolbarHtml()`. Use `MdToolbar.render()` there. Tests
  that build a host by hand with a `<div role="toolbar">` need an
  `<md-toolbar>`, since the ref no longer matches a role.
- `src/index.css` still styles `md-input [role="toolbar"]`, which the
  new toolbar matches. Do not change CSS here. Ticket 08 moves it.
- Markup from 0.0.1, with a `<span role="toolbar">`, is not read. That
  is accepted, and no test is asked for it.
- A new test that passes at once has to be shown to fail against a
  broken copy of `src`, as `AGENTS.md` describes.
- The mutants in `test/chaos/tooling.test.ts` that name text in
  `src/render.ts` and `src/toolbar.ts` stop applying. Ticket 11 updates
  them.
