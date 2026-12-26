<!-- redeye:entry ticket=fault-leftovers:2 attempt=1 outcome=done -->
## 2026-12-25 17:21 -- fault-leftovers/02 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.20. Checked items: "After the part is removed and the host is moved inside one task (`appendChild` to another parent, and `insertBefore` among siblings), the host's children are the nodes the page left, in the same order, and nothing was rendered", "No error reaches the window during the move", "The host has one toolbar and one editor as its children", "A Bold click with a word selected formats the new editor and fires one `input` on the host", "The forwarded attributes that the host has are on the new editor", "No error reaches the window (listen on the window `error` event: an error thrown while an element connects goes there)", "When the editor was taken out, the new editor's value is empty", "When only the toolbar was taken out, the editor is a new node, and the text that was typed is its `value` and also its `defaultValue`", "When the page moved the old editor elsewhere in the same form and the host has a `name`, `FormData` of the form has that name twice", "Each new test fails against a broken copy in `.redeye/`, and the ticket's comments name the break that was used", "No new test reads the text of rendered HTML, a CSS value or the docs", "A new ADR with the number 022 exists, with the date 2026-12-25 and the status Current", "It records the decision: the toolbar and the editor belong to the host, taking one out is unsupported, and a host that is connected again builds what is missing", "It states both halves of the rule: a move inside one task renders nothing, and a connect after a lasting removal gives one toolbar and one editor", "It names the `microtags` rule it rests on (a host is filled from its render function when a single ref does not resolve) and the version it was observed on", "It says what is lost: the default value when the editor was taken out, and the reset value, undo history and selection when only the toolbar was", "It says that an editor the page moved elsewhere in the form stays a form field, so the form submits the name twice", "It says that the bare twin cannot agree here, since a `<div>` around a twin renders nothing, and that the twin parity of ADR-019 does not change", "It refers to ADR-014 for how the left-over editor is read as text", "It says that the owner chose not to ask `microtags` for a host that never renders twice", "`docs/adr/INDEX.md` has a row for it", "The section "Unsupported content" says that the toolbar and the editor must stay inside `<md-input>`", "It says what happens otherwise, in words a page author can act on: a host that is put back in the document builds the missing part again, and an editor that was moved elsewhere in the form then gives a second field with the same name", "It says to use a bare `<markdown-area>` when the editor is needed elsewhere", "If a README heading was added or changed, `npm run toc` was run", "The new prose in the ADR and the README has no em dash and no arrow character, as the owner's rules for docs require", "`npx esbuild test/browser/moves.ts --bundle | npx tapout -t 60000` passes", "`npm test` exits 0", "`git diff --stat` against the base shows no change under `src/`".

### Agent notes
# Ticket 02 notes

- Added tests at the end of `test/browser/moves.ts`: 3 cases (toolbar,
  editor, both) x moves inside one task, 3 rebuilt-host tests, 2 empty
  editor tests, 1 toolbar-only text test, 1 second-field test.
- Added ADR-022, its INDEX row, README text (no heading changed, so no
  toc run), an AGENTS.md note and ticket comments naming the breaks.
- Docs items had no test-first, by the no-docs-tests rule.
- The tests pin existing behaviour, so red was shown with
  `.redeye/mutants.mjs` (10 copies, logs in `.redeye/mut/`).
- The in-task tests also cover `moveBefore` where the browser has it.
- The final gate ran the parts of `npm test` in parallel lanes with one
  shared build, not as a single `npm test` command.
- No change under `src/`. No blockers.
- Gate passed: types, ssr 26, dist 179, browser 777, generic 14, hydrate 20, lint.

---
<!-- redeye:entry ticket=fault-leftovers:1 attempt=1 outcome=done -->
## 2026-12-25 17:24 -- fault-leftovers/01 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.19. Checked items: "`wild-dom-named-element-clobbering` has no `skip` and draws from every name in `NAMES`, `importNode`, `createRange` and `addEventListener` included", "The property `wild-dom-named-element-clobbering-others` and the list `CALLED_UPSTREAM` are deleted", "The property passes all 150 cases on Chromium and on WebKit (`CHAOS_BROWSER=webkit`)", "The property is shown to fail on a broken copy in `.redeye/`, as `AGENTS.md` describes, for example a copy whose `src` reads a member of `document` that a named element can hide. Stop the run at the first failing case", "The skipped property that drew `value`, `get`, `set` and `writable` is deleted", "The former `-others` property has the id `wild-dom-polluted-prototype`, and no property has the id `wild-dom-polluted-prototype-others`", "It draws its key from the same ten keys as before, which leave out `value`, `writable`, `get` and `set`", "It draws its value from `1`, `'x'`, `true` and `null`", "It passes on Chromium and on WebKit", "No test asserts that a page with one of the four keys fails. That would pin a fault of a dependency", "The comments above the two properties describe what they now draw, and name no deleted issue file", "The README says that a page with an enumerable `value`, `writable`, `get` or `set` key on `Object.prototype` is not supported and that `<md-input>` is not defined there", "The README says that the limit is that of `microtags` and of `@preact/signals-core`, and that any other inherited key is supported", "If a README heading was added or changed, `npm run toc` was run", "`AGENTS.md` says that the suite skips one test on Chromium, the `tapout` run with no assertion, and no longer says three", "The new prose has no em dash and no arrow character, as the owner's rules for docs require", "`grep -n "skip:" test/chaos/wild-dom-fresh.test.ts` finds no reason that names a file under `~/code/microtags/.scratch/` or `~/code/markdown-area/.scratch/`", "`node --test test/chaos/wild-dom-fresh.test.ts` exits 0 on Chromium, and again with `CHAOS_BROWSER=webkit`", "`CHAOS_REPRO='none=x' node --test test/chaos/wild-dom-fresh.test.ts` lists the file's properties, and the two ids above are among them", "`npm run test:types` exits 0, and `npx tsc --noEmit --noUnusedLocals -p test/chaos` reports no unused local in `wild-dom-fresh.test.ts`".

### Agent notes
# Notes: ticket 01

## Done
- `test/chaos/wild-dom-fresh.test.ts`: named-element property has no skip,
  its `-others` twin and `CALLED_UPSTREAM` are deleted. The skipped
  polluted-prototype property is deleted, its twin has the plain id and
  draws `null` too.
- `README.md` "Unsupported content": the four-key limit. No heading
  changed, so `npm run toc` was not run.
- `AGENTS.md`: one Chromium skip, and a note on load timeouts.
- Docs items are not test-first (owner: no tests for docs).

## Evidence
- Tests pin existing behaviour. Red was shown in a broken copy: setup
  called `document.createRange()` (named property failed on
  `<embed name="createRange">`) and looped over inherited keys
  (polluted property failed on `name` = null). Each stopped at the first
  failing case.
- Chromium, whole file: 9 of 9, 0 skipped.
- WebKit, whole file: first run had one `page.goto` 30 s timeout in the
  named-element property (case 19, 0 of 10 replays failed, load average
  about 440 on 8 cores). Second run 9 of 9, exit 0. The property also
  passed with CHAOS_SEED=2.
- test:types, --noUnusedLocals, lint, npm test: exit 0.

## Worth knowing
- microtags' README also calls inherited option names (`reflect`,
  `inner`, `key`) unsupported. A Chromium probe of 20 other keys, those
  three included, with 'x', null and 1 found no effect on `<md-input>`,
  so the README's "any other inherited key is supported" matches.

---
<!-- redeye:entry ticket=fault-leftovers:3 attempt=1 outcome=done -->
## 2026-12-25 17:24 -- fault-leftovers/03 attempt 1 -- done

Effort: medium. Agent exit: 0. Subagents: 0. Cost: $1.40. Checked items: "A property with the id `missing-part-is-rebuilt` is in `test/chaos/rerender.test.ts`", "It draws the part that is taken out: the toolbar, the editor or both", "It draws how the part leaves: removed from the document, or moved elsewhere in the same form", "It draws whether text is typed into the editor first", "It draws how the host then moves and whether the move waits, with `lab.move()` and its `wait`", "After a move inside one task, the host's children are the nodes the page left, in the same order", "After a lasting removal, `rendered()` of the host is true: one toolbar and one editor as children", "After every step, `errors()` is empty. Wait for a `setTimeout` of 0 before the read, since policy violations are queued as tasks", "When the editor was taken out and the host was rebuilt, the new editor's value is empty", "When only the toolbar was taken out and the host was rebuilt, the new editor's value is the text the old editor had", "When the old editor was moved elsewhere in the form and the host has a `name`, `FormData` of the form has that name twice after the host is rebuilt", "The property has no `skip`", "An anchor test in the file fails when a run did not take out each of the three parts, did not make both a waiting and a non-waiting move, or never typed text. Like the other anchors, it is skipped under `CHAOS_REPRO` and when the property did not run", "The property fails against a broken copy in `.redeye/` whose render function writes no editor, and the ticket's comments name the break and the failing case", "`node --test --test-name-pattern 'missing-part-is-rebuilt' test/chaos/rerender.test.ts` passes on Chromium, and again with `CHAOS_BROWSER=webkit`", "If WebKit does not behave as the spec lists, the property is not weakened and no file in `src/` is changed: what was seen goes under a `## Comments` heading in this file, and the ticket ends incomplete", "`AGENTS.md` has a note that `microtags` rebuilds a host with a missing part on a connect after a lasting removal, that a move inside one task leaves it as it is, and that `window.__chaos.rendered(el)` is how a chaos page checks the result", "The note says that the bare twin is no oracle for such a host", "The new note has no em dash and no arrow character", "`node --test test/chaos/rerender.test.ts` exits 0 on Chromium, and again with `CHAOS_BROWSER=webkit`", "`npm run test:types` exits 0, and `npx tsc --noEmit --noUnusedLocals -p test/chaos` reports no unused local in the two chaos files this ticket touches", "`git diff --stat` against the base shows no change under `src/`".

### Agent notes
# Notes: ticket 03

- Added property `missing-part-is-rebuilt` and its anchor at the end of
  test/chaos/rerender.test.ts. lab.ts needed no change.
- Existing behaviour, so red was shown on two broken copies (see the
  ticket's Comments). Copies removed afterwards.
- "Lasting removal" read as: host in no document while waiting.
- The anchor also requires each part to be rebuilt and a double submit.
- `cases` is left unset so that CHAOS_CASES applies.
- `ancestor-move` takes the lane out of the form; the test puts it back.
- Docs items (AGENTS.md) skipped test-first.
- Checklist boxes are left for the orchestrator to tick.
- Final results: rerender.test.ts 13/13 on Chromium and WebKit, npm test
  exit 0, eslint clean, no unused locals. No blockers.

---
