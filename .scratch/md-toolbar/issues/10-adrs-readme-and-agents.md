# 10: ADR-023, ADR-024 and the docs

**What to build:** A reader of the docs finds one account of the
toolbar, and it matches the code. ADR-023 records that the toolbar is
an `<md-toolbar>` element and why, and supersedes ADR-015. ADR-024
restates ADR-012 with the new ref and supersedes it. The README
explains the element to a page author, and `AGENTS.md` no longer points
an agent at code that is gone.

See "Documents" in `.scratch/md-toolbar/spec.md`.

**Blocked by:** 05, 06, 07, 08

**Touches:** `docs/adr/ADR-023-md-toolbar-element.md` (new),
`docs/adr/ADR-024-light-dom-refs.md` (new),
`docs/adr/ADR-012-light-dom-refs.md` and
`docs/adr/ADR-015-toolbar-markup.md` (a status line only),
`docs/adr/INDEX.md`, `docs/adr/ADR-016-forwarded-attributes.md`,
`docs/adr/ADR-020-conditional-builds.md`,
`docs/adr/ADR-021-test-seams.md`, `docs/GLOSSARY.md`, `README.md`,
`AGENTS.md`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] ADR-023, "The toolbar is an `<md-toolbar>` element", gives the
      reason (the consumer gets control) and holds `for`, the event,
      built-in and authored buttons, the keyboard rules, `disabled`, and
      the table of the nine commands. It says that the toolbar's event
      is how a page tells a toolbar edit from typing.
- [ ] ADR-024 restates ADR-012 with the toolbar as `<md-toolbar>` and
      the ref `:scope > md-toolbar`.
- [ ] ADR-015 and ADR-012 each have a `**Status:** Superseded by ...`
      line under the title, and are otherwise as they were.
- [ ] `docs/adr/INDEX.md` has rows for ADR-023 and ADR-024, and the rows
      of ADR-012 and ADR-015 say what superseded them.
- [ ] ADR-016 says that `input-id` is also the toolbar's `for`. ADR-020
      lists the new entries. ADR-021 lists the new test modules. ADR-017
      and ADR-022 are unchanged.
- [ ] The Toolbar entry of `docs/GLOSSARY.md` links to ADR-023.
- [ ] The "Toolbar" section of the README covers the element, its
      entries and stylesheet, `for`, the `md-toolbar:format` event,
      authored buttons and `buttonHtml()`, `disabled`, and that server
      markup and the client script must come from the same version. Its
      examples run as written against the built package.
- [ ] `npm run toc` was run, and the table of contents matches the
      headings.
- [ ] `AGENTS.md` no longer names `toolbarHtml()`, `COMMANDS` in
      `src/toolbar.ts`, ADR-015 as the list of commands, or a
      `<span>` toolbar, and says where a new toolbar entry goes.
- [ ] No doc that this ticket wrote or changed has an em dash or an
      arrow character.
- [ ] `npm test` exits 0.

## Notes

- Write no test for docs. The criteria are checked by reading.
- The README has a "Toolbar" section already. Rewrite it; do not add a
  second one. The table of commands stays, and its example of finding a
  button by `data-command` still holds.
- A decision that changes gets a new ADR. Leave the body of a
  superseded one as it is.
- The paragraph under the table in `docs/adr/INDEX.md` cites ADR-015
  for `format()` and names the required versions. Point it at the
  current record and at the versions in `package.json`.
- The Toolbar, Command button, Built-in button and Target terms are in
  the glossary already. Use them as defined.
- Use `--` where a dash is wanted, and `->` for an arrow.
- Read the code before you describe it. Where the code and the spec
  differ, describe the code and say so in a comment at the bottom of
  this file.
