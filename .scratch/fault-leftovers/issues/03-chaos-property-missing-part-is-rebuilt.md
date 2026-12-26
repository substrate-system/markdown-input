# 03: Chaos property `missing-part-is-rebuilt`

**What to build:** The chaos suite restates the archived report
`wrapped-editor-matches-bare-twin--extracted-editor-returns` as a
property with drawn steps, so that a `microtags` update cannot change
what a host does after it lost a part without a maintainer noticing.

A case draws which part is taken out of the host (the toolbar, the
editor or both), whether it is removed or moved elsewhere in the form,
whether text was typed first, and how the host then moves. After a move
inside one task the host's children are what the page left. After a
lasting removal the host has one toolbar and one editor and no error
was thrown.

The rule is the one ADR-022 records (ticket 02 writes it, and this
ticket does not wait for it). It was observed on `microtags` 0.1.15,
and the list under "A host that lost a part" in the spec says what
holds. The bare twin is no oracle here: a `<div>` around a twin renders
nothing. Compare the host with what the page left and with
`rendered()`, not with a twin. No file in `src/` changes.

The property passes when it is written. Show that it can fail on a
broken copy in `.redeye/`, as `AGENTS.md` describes: a copy whose
render function writes no editor is enough. Hegel shrinks a failure for
minutes, so run the one id under `timeout` with a small `CHAOS_CASES`
and stop at the first failing case.

**Blocked by:** None (can start immediately)

**Touches:** `test/chaos/rerender.test.ts` (a new property with the id
`missing-part-is-rebuilt`, beside
`post-capture-changes-survive-rerender`, which is the prior art, and an
anchor test like the three in that file),
`test/chaos/rerender/lab.ts` (`lab.lane()`, `lab.move()` with `wait`,
`lab.settle()`, `lab.read()`, `lab.rendered()` and `lab.errors()`; add
a step here only if the page needs one that is not there),
`AGENTS.md` (the notes on `window.__chaos.rendered(el)` and on
`test/chaos/rerender/lab.ts`)

**Status:** done

## The property

- [x] A property with the id `missing-part-is-rebuilt` is in
      `test/chaos/rerender.test.ts`
- [x] It draws the part that is taken out: the toolbar, the editor or
      both
- [x] It draws how the part leaves: removed from the document, or
      moved elsewhere in the same form
- [x] It draws whether text is typed into the editor first
- [x] It draws how the host then moves and whether the move waits, with
      `lab.move()` and its `wait`
- [x] After a move inside one task, the host's children are the nodes
      the page left, in the same order
- [x] After a lasting removal, `rendered()` of the host is true: one
      toolbar and one editor as children
- [x] After every step, `errors()` is empty. Wait for a `setTimeout` of
      0 before the read, since policy violations are queued as tasks
- [x] When the editor was taken out and the host was rebuilt, the new
      editor's value is empty
- [x] When only the toolbar was taken out and the host was rebuilt, the
      new editor's value is the text the old editor had
- [x] When the old editor was moved elsewhere in the form and the host
      has a `name`, `FormData` of the form has that name twice after
      the host is rebuilt
- [x] The property has no `skip`

## Coverage

- [x] An anchor test in the file fails when a run did not take out each
      of the three parts, did not make both a waiting and a
      non-waiting move, or never typed text. Like the other anchors, it
      is skipped under `CHAOS_REPRO` and when the property did not run

## It can fail, and it runs on both engines

- [x] The property fails against a broken copy in `.redeye/` whose
      render function writes no editor, and the ticket's comments name
      the break and the failing case
- [x] `node --test --test-name-pattern 'missing-part-is-rebuilt'
      test/chaos/rerender.test.ts` passes on Chromium, and again with
      `CHAOS_BROWSER=webkit`
- [x] If WebKit does not behave as the spec lists, the property is not
      weakened and no file in `src/` is changed: what was seen goes
      under a `## Comments` heading in this file, and the ticket ends
      incomplete

## Notes for agents

- [x] `AGENTS.md` has a note that `microtags` rebuilds a host with a
      missing part on a connect after a lasting removal, that a move
      inside one task leaves it as it is, and that
      `window.__chaos.rendered(el)` is how a chaos page checks the
      result
- [x] The note says that the bare twin is no oracle for such a host
- [x] The new note has no em dash and no arrow character

## Whole ticket

- [x] `node --test test/chaos/rerender.test.ts` exits 0 on Chromium,
      and again with `CHAOS_BROWSER=webkit`
- [x] `npm run test:types` exits 0, and `npx tsc --noEmit
      --noUnusedLocals -p test/chaos` reports no unused local in the
      two chaos files this ticket touches
- [x] `git diff --stat` against the base shows no change under `src/`

## Comments

- The property was run on a copy of the repo in `.redeye/` whose
  `renderMdInput()` in `src/render.ts` returns the toolbar and no
  editor. It failed with "Cannot read properties of null (reading
  'value')", since no host ever had an editor. The failing case, after
  shrinking: no content, no attributes, route `detached`, nothing typed,
  part `toolbar` removed, one move `remove-append` that waits.
- That break fails at the first connect, before a part is taken out. A
  second copy covers the rebuild itself: its `setup()` in
  `src/element.ts` removes the toolbar when it runs again for the same
  host. The same case failed there with "toolbar and editor, after
  move 0".
- A removal counts as lasting when the host waits in no document
  (`remove-append`, `fragment`, `adopt-only`, `inert-template`). A host
  that waits in another document or in a shadow root is still connected,
  and `microtags` does not tear it down.
