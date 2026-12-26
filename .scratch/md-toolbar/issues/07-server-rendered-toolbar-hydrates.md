# 07: A server-rendered toolbar hydrates

**What to build:** A server author renders a standalone toolbar with
`MdToolbar.render()` and a bare editor beside it, and ships the hydrate
build to the browser. The toolbar takes over the server's markup
without replacing a node, and its buttons work. An empty
`<md-toolbar>` on such a page stays empty and throws nothing, since a
toolbar without buttons is legal.

See the hydrate seam under "Testing Decisions" in
`.scratch/md-toolbar/spec.md`.

**Blocked by:** 06

**Touches:** `test/build-hydrate.mjs`, `test/_server-page.ts`,
`test/hydrate.ts`, `test/_package.d.ts` (declares `MdToolbar`,
`COMMANDS` and `buttonHtml`)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] The page holds a standalone toolbar that the server build
      rendered, and a bare editor that its `for` names.
- [ ] The toolbar is upgraded and still has every node that the parser
      made.
- [ ] A click on one of its buttons formats the bare editor, with one
      `input` event.
- [ ] Right moves focus from its first button to its second.
- [ ] `MdToolbar` in the hydrate build has no `render` and no
      `renderParts`.
- [ ] An empty `<md-toolbar>` on the page stays empty, and it adds no
      error to the errors that the page collects.
- [ ] The existing checks of the server-rendered `<md-input>` on the
      same page still pass.
- [ ] `npm test` exits 0.

## Notes

- The suite tests the hydrate build in `dist/`, not `src/`.
  `test/build-hydrate.mjs` renders the page with the server build, and
  the bundle resolves the same package name under the `hydrate`
  condition.
- Keep `_server-page.js` imported before the package, so that the
  parser's nodes are recorded before the hosts upgrade.
- `test/hydrate.html` stops only the missing-refs error of the empty
  `<md-input>`. Any other error fails the run, which is what the empty
  toolbar check relies on.
- The hydrate build of `markdown-area` needs server markup for the bare
  editor too. Render it in `test/build-hydrate.mjs` with that package's
  server build.
- `test:dist` and `test:hydrate` each rebuild `dist/`. Do not run them
  at the same time.
