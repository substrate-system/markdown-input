# 06: The package builds on the editor release with active formats

**What to build:** The package depends on the `markdown-area` release
that has `activeFormats()` and the `markdown-area:formatchange` event.
Everything that worked before still works on it, and the two tickets
that follow an editor can start.

See "What waits for the editor" in
`.scratch/toolbar-active-state/spec.md`, and the editor's own spec at
`~/code/markdown-area/.scratch/active-formats/spec.md`.

**Blocked by:** None (it waits for a `markdown-area` release, which no
ticket in this repo builds)

**Touches:** `package.json` (the range of
`@substrate-system/markdown-area`), `docs/adr/INDEX.md` (the line
under the table), `AGENTS.md` ("Upstream packages"), `test/generic.ts`,
`test/browser/toolbar.ts`, `test/browser/md-toolbar.ts`,
`test/hydrate.ts` (only where the editor's new behaviour changes a
result)

**Status:** needs-info

## What is missing

The release does not exist. On 2026-12-26 npm and the `markdown-area`
repo were both at 0.0.10, which has no `activeFormats()`, and the
editor's spec had no tickets. When the release is on npm, write its
version in a comment here and set the status to `ready-for-agent`.

## Acceptance criteria

- [ ] The range of `@substrate-system/markdown-area` in `package.json`
      names the release, and `npm install` puts that version in
      `node_modules`.
- [ ] In the browser, a `<markdown-area>` from this package has an
      `activeFormats()` method that returns an array.
- [ ] In the browser, a `markdown-area:formatchange` event from an
      editor reaches a listener on the document.
- [ ] In the browser, the event from an editor inside a shadow root
      reaches a listener on that shadow root.
- [ ] Every existing test whose result the editor's new behaviour
      changes is updated to that behaviour, and each such change is
      listed in a comment at the bottom of this file with the rule of
      the editor's spec that explains it.
- [ ] No test was deleted or weakened to pass.
- [ ] The line under the table in `docs/adr/INDEX.md` names the
      versions that `package.json` has.
- [ ] "Upstream packages" in `AGENTS.md` names the release and what it
      holds.
- [ ] `npm test` exits 0.

## Notes

- A `^` range on a `0.0.x` version matches that one version, and there
  is no lockfile, so the range is edited by hand.
- The editor's release changes what some commands do. A command that
  is pressed at a bare caret now changes no text and fires no `input`:
  the format is pending. A press on an active button takes the format
  off. `format()` returns `true` and takes focus. Read the editor's
  spec and its changelog before you read a failing test here.
- The two event criteria were not prototyped. They are the check that
  tickets 07 and 08 build on. Put them where the suite keeps them, as
  tests of what this package relies on. If the event does not bubble
  or is not composed as the spec expects, stop and say so in a comment
  here: that is a fault in the editor's release, and the issue goes in
  its repo.
- The toolbar modules still import only types from `markdown-area`.
- Nothing in `src/` should have to change for this ticket. If
  something does, say why in a comment.
- The line in `docs/adr/INDEX.md` said 0.0.8 while `package.json` had
  0.0.10. Write what `package.json` has, for both packages.
- Do not run the chaos suite here. Ticket 09 does, and fixes what the
  new editor changed there.
