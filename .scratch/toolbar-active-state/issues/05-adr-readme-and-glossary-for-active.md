# 05: ADR-025, the README and the glossary for `active`

**What to build:** A reader of the docs learns that a toolbar shows the
active commands, how to set them, and how to style an active button.
The decision is recorded with the alternative that was turned down.
The docs describe only what tickets 01 to 03 built: that a toolbar
follows its target by itself is added by ticket 07.

See "Documents" in `.scratch/toolbar-active-state/spec.md`.

**Blocked by:** 01, 02, 03

**Touches:** `docs/adr/ADR-025-<slug>.md` (new), `docs/adr/INDEX.md`,
`README.md` (the "Toolbar" section), `docs/GLOSSARY.md`, `AGENTS.md`
("Source and browser suite", "Docs")

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `docs/adr/ADR-025-<slug>.md` records the decision: the toolbar
      shows the active commands from one `active` attribute and
      carries them as `aria-pressed`, with no class and no `data-`
      attribute.
- [ ] The ADR records the alternative that was turned down, an
      `<md-input>` that writes the buttons of its toolbar directly,
      and why the wrapper and a standalone toolbar share one input.
- [ ] The ADR names the three writers of `active`: a toolbar with a
      `for` target, an `<md-input>`, and a page with a target of its
      own kind. It says that the first two need the editor's release
      and are built after it.
- [ ] `docs/adr/INDEX.md` has a row for ADR-025. ADR-023 and ADR-017
      stay current and unchanged.
- [ ] The README's "Toolbar" section describes the `active` attribute:
      names separated by spaces, an empty or missing one means no
      active command, and no button is active while the toolbar is
      `disabled`.
- [ ] The README says that every command button carries `aria-pressed`
      and shows an example of a page's own CSS that selects
      `[aria-pressed="true"]`.
- [ ] The README's part on rendering a toolbar on a server mentions
      `active` as a prop of `MdToolbar.render()`.
- [ ] The entries "Format", "Active" and "Pending format" in
      `docs/GLOSSARY.md` agree with what is built, and "Toolbar" or
      "Command button" mention the state if they describe attributes.
- [ ] `AGENTS.md` has what tickets 01 to 03 taught, under "Source and
      browser suite", and its "Docs" list names ADR-025 where a change
      to the `active` prop has to be followed.
- [ ] No em dash and no arrow character is in any changed doc.
- [ ] `npm run toc` was run if a README heading changed, and
      `npm test` exits 0.

## Notes

- No test is written for docs. The project rules forbid it.
- Read ADR-023 for the form of an ADR here, and the `adr` skill.
- `docs/GLOSSARY.md` has uncommitted edits from the design session
  with the three new entries. Keep them, and change only what the
  built behaviour contradicts.
- The README's example for CSS should be short, for example a
  background on `md-toolbar button[aria-pressed="true"]`.
- The README must not say yet that a standalone toolbar follows its
  target, or that the buttons of an `<md-input>` follow its editor.
  Until the editor's release, a page sets `active` by hand.
- Use the glossary's words: a button is "active", text has a "format".
  Not "selected", "on", "highlighted" or "style".
