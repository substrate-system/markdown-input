# 08: The toolbar's stylesheet ships alone

**What to build:** A page with a standalone toolbar imports
`@substrate-system/md-input/toolbar/css` and gets the toolbar's style
without the editor's stylesheet. A page that imports `./css` still gets
everything, and an `<md-input>` looks as it did. The button rules now
apply to every `<button>` in a toolbar, so a page's own button matches
the rest.

See "Stylesheet" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 05

**Touches:** `src/toolbar.css` (new), `src/index.css`, `package.json`
(the `build-css` scripts, `build:steps`, and the `./toolbar/css` and
`./min/toolbar/css` exports), `test/dist.ts`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] The build emits `toolbar.css` and `toolbar.min.css` in `dist`,
      beside `index.css` and `index.min.css`.
- [ ] `./toolbar/css` and `./min/toolbar/css` resolve to files and have
      types.
- [ ] A TypeScript ES module that imports `./toolbar/css` type-checks.
- [ ] A build that fails in a stylesheet step still leaves no `dist`.
- [ ] `npx stylelint src/*.css` exits 0.
- [ ] Checked by hand, not by a test: `dist/index.css` holds the
      toolbar's rules and no `@import`, and `dist/toolbar.css` does not
      hold the editor's stylesheet.
- [ ] Checked by hand in the demo: an `<md-input>` looks as it did
      before this ticket.
- [ ] `npm test` exits 0.

## Notes

- Move the toolbar's rules from `src/index.css` to `src/toolbar.css`,
  under `md-toolbar`, with the declarations they have now. Change
  `button[data-command]` to `button`. No other CSS changes: leave every
  other rule and file as it is, `example/style.css` included.
- Keep the rules nested under one `md-toolbar` selector. Add no class
  names.
- `src/index.css` imports the new file with `@import url("...")`.
  Both `build-css` scripts need `--bundle`, or the path ships in `dist`.
- Put `./min/toolbar/css` before `./min/*` in `exports`, and
  `./toolbar/css` before `./*`.
- Add each new build step to `build:steps`.
- Do not write a test that reads a CSS value. The package seam checks
  that the files exist and resolve.
- To look at the demo without opening a browser, run
  `npx vite --open false --port <port> --strictPort`, and stop the
  server when done.
- Two more `lightningcss` calls change the counts in the `-partial`
  test of `test/chaos/package.test.ts`. Ticket 11 updates them.
