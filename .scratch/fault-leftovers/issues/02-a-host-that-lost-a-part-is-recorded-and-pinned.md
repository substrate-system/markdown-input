# 02: A host that lost a part is recorded and pinned

**What to build:** A page author can read what `<md-input>` does when a
script takes the toolbar or the editor out of it, and the browser suite
fails if that ever changes.

The owner chose on 2026-12-25 to accept the behaviour and document it
as unsupported. A new ADR records the decision, and the README tells a
page author to leave the two parts where they are and to use a bare
`<markdown-area>` when the editor is needed elsewhere. Tests in the
moves area of `npm test` pin the two halves of the rule: a move inside
one task leaves the host as the page left it, and a host that is
connected again after a lasting removal has one toolbar and one editor
that work.

The behaviour comes from `microtags` 0.1.15, not from this repo: on
connect it fills a host from its render function when a single ref does
not resolve, and treats what is left in the host as the page's content.
No file in `src/` changes. What the documents and tests state is listed
under "A host that lost a part" in the spec. Read that list before you
write either.

Every test here pins behaviour that already holds, so it passes when it
is written. Show that each one can fail: copy `src` and the test module
to a directory in `.redeye/`, break the copy and bundle from there. A
copy whose render function writes no editor is enough for the rebuilt
host. The statics on `MdInput` are read-only, so the broken copy
exports a wrapper to change `render`.

**Blocked by:** None (can start immediately)

**Touches:** `docs/adr/ADR-022-<slug>.md` (new),
`docs/adr/INDEX.md`, `README.md` (the section "Unsupported content"),
`test/browser/moves.ts` (prior art there: "a reinsert keeps the toolbar
and the editor", "a click after each reinsert fires one input" and "a
clone of a rendered host is not rendered again", with `roundTrip()`,
`settle()` and `boldInputs()`), `test/browser/_helpers.ts` (`mount()`,
`twin()`, `parts()`, `press()`, `select()`, `typeText()`; add a helper
here only if more than one test needs it)

**Status:** done

## A move inside one task

For each of three cases: the toolbar taken out, the editor taken out,
and both taken out.

- [x] After the part is removed and the host is moved inside one task
      (`appendChild` to another parent, and `insertBefore` among
      siblings), the host's children are the nodes the page left, in
      the same order, and nothing was rendered
- [x] No error reaches the window during the move

## A reinsert after a lasting removal

For each of the same three cases, the host is removed, left out for a
`setTimeout` of 0 and inserted again.

- [x] The host has one toolbar and one editor as its children
- [x] A Bold click with a word selected formats the new editor and
      fires one `input` on the host
- [x] The forwarded attributes that the host has are on the new editor
- [x] No error reaches the window (listen on the window `error` event:
      an error thrown while an element connects goes there)
- [x] When the editor was taken out, the new editor's value is empty
- [x] When only the toolbar was taken out, the editor is a new node,
      and the text that was typed is its `value` and also its
      `defaultValue`
- [x] When the page moved the old editor elsewhere in the same form and
      the host has a `name`, `FormData` of the form has that name twice

## The tests can fail

- [x] Each new test fails against a broken copy in `.redeye/`, and the
      ticket's comments name the break that was used
- [x] No new test reads the text of rendered HTML, a CSS value or the
      docs

## The decision record

- [x] A new ADR with the number 022 exists, with the date 2026-12-25
      and the status Current
- [x] It records the decision: the toolbar and the editor belong to the
      host, taking one out is unsupported, and a host that is connected
      again builds what is missing
- [x] It states both halves of the rule: a move inside one task renders
      nothing, and a connect after a lasting removal gives one toolbar
      and one editor
- [x] It names the `microtags` rule it rests on (a host is filled from
      its render function when a single ref does not resolve) and the
      version it was observed on
- [x] It says what is lost: the default value when the editor was taken
      out, and the reset value, undo history and selection when only
      the toolbar was
- [x] It says that an editor the page moved elsewhere in the form stays
      a form field, so the form submits the name twice
- [x] It says that the bare twin cannot agree here, since a `<div>`
      around a twin renders nothing, and that the twin parity of
      ADR-019 does not change
- [x] It refers to ADR-014 for how the left-over editor is read as text
- [x] It says that the owner chose not to ask `microtags` for a host
      that never renders twice
- [x] `docs/adr/INDEX.md` has a row for it

## The README

- [x] The section "Unsupported content" says that the toolbar and the
      editor must stay inside `<md-input>`
- [x] It says what happens otherwise, in words a page author can act
      on: a host that is put back in the document builds the missing
      part again, and an editor that was moved elsewhere in the form
      then gives a second field with the same name
- [x] It says to use a bare `<markdown-area>` when the editor is needed
      elsewhere
- [x] If a README heading was added or changed, `npm run toc` was run
- [x] The new prose in the ADR and the README has no em dash and no
      arrow character, as the owner's rules for docs require

## Whole ticket

- [x] `npx esbuild test/browser/moves.ts --bundle | npx tapout -t
      60000` passes
- [x] `npm test` exits 0
- [x] `git diff --stat` against the base shows no change under `src/`

## Comments

2026-12-25: every new test in `test/browser/moves.ts` was run against
broken copies of `src` in `.redeye/`, and against an unbroken copy, which
passes. The render breaks apply only after the first setup of a test, so
that mounting still works. The breaks, and what fails:

- Render writes no editor: every reinsert test and the second-field test.
- Render writes two toolbars: the working-host and empty-editor tests.
- Render drops the content: the typed text after the toolbar was taken
  out.
- Render invents content for an empty host: the empty editor after both
  parts were taken out.
- Attributes neither rendered nor forwarded: the forwarded attributes,
  and the second field.
- `wireToolbar()` not called on the second setup: the Bold click.
- An error event after the second setup: "no error" of each reinsert.
- A `MutationObserver` that adds a child when a part is missing: every
  move inside one task.
- A `MutationObserver` that dispatches an error event: "no error" of
  every move inside one task.
