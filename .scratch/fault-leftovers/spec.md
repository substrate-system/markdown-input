# Spec: settle the last open chaos fault reports

**Status:** ready-for-agent

Source: a review on 2026-12-25 of the 127 fault reports, now archived
in `.scratch/archive/faults/`, against branch `wip` at `512e059`, with
`microtags` 0.1.15 and `@substrate-system/markdown-area` 0.0.7
installed. The whole chaos suite was run on Chromium that day. The
owner's answer of the same day on a host that lost a part is recorded
under Implementation Decisions.

## Problem Statement

The rewrite settled 124 of the 127 reports. Their tests pass, or the
code they describe is gone, or the owner accepted them in ADR-020, or
their fault is filed in the dependency that has it. Three
reports are left in a state that a maintainer cannot read off the repo:

- **A host that lost a part builds it again, and nothing says so.**
  When a page takes the editor or the toolbar out of `<md-input>` and
  the host is later removed from the document, left out for a task and
  put back, the host renders the missing part again. If the page kept
  the old editor in the same form, the form now has two fields with one
  name and submits both. This was report
  `wrapped-editor-matches-bare-twin--extracted-editor-returns`. Its test
  was removed in the rewrite, no test took its place, and no document
  says whether the behaviour is meant.
- **A chaos property is skipped for a fault that is fixed.**
  `wild-dom-named-element-clobbering` is skipped with a reason that
  names two upstream issue files. Both upstream packages fixed the
  fault and released, and both issue files are deleted. The property
  passes all 150 cases when the skip is taken away.
- **A chaos property is skipped for a fault that is now a recorded
  limit.** `wild-dom-polluted-prototype` is skipped with a reason that
  names a deleted `microtags` issue file. `microtags` 0.1.15 fixed the
  `null` half of it. The other half is an inherited `value`,
  `writable`, `get` or `set` key on `Object.prototype`, and `microtags`
  ADR-019 records that as unsupported. With one of those keys on the
  page, `<md-input>` is never defined. A page author cannot learn that
  from this repo.

A reader of `AGENTS.md` is also told that the suite skips three tests
on Chromium, "each filed upstream". Only one of them still is.

## Solution

Each of the three ends in one of the states the repo already has names
for: tested, or recorded as unsupported.

- Taking a part out of the host is **unsupported, and recorded**. A new
  ADR and the README say what the host does: a move inside one task
  leaves the host as the page left it, and a host that is connected
  again after a lasting removal builds what is missing. Tests pin that
  the result is a working host, with one toolbar and one editor, and
  that no error is thrown.
- `wild-dom-named-element-clobbering` **runs again**, over every name.
- The four inherited keys are **unsupported, and recorded**. The README
  says so. The skipped property goes, and the property that runs covers
  every other key, with `null` as a value again.

After this, the only skip on Chromium is the `tapout` one, whose issue
is still open in that repo.

## User Stories

1. As a page author, I want the README to say that the toolbar and the
   editor must stay inside `<md-input>`, so that I do not move the
   editor somewhere else and get a second field with the same name.
2. As a page author whose script removed the toolbar or the editor, I
   want the host to work again after I put it back in the document, so
   that a mistake in my script does not leave a dead element or an
   error.
3. As a page author, I want a host that I move inside one task to stay
   exactly as I left it, so that a move never changes what is on the
   page.
4. As a page author with an old library that leaves a key on
   `Object.prototype`, I want the README to name the four keys that
   stop the element from being defined, so that I can tell a limit from
   a bug.
5. As a page author with a named element such as
   `<img name="importNode">`, I want the element to be defined and to
   work, and I want a test that keeps it so.
6. As a maintainer, I want every skipped chaos test to name an issue
   that is still open, so that a skip is never a fault that someone
   already fixed.
7. As a maintainer, I want a test to fail if a host that lost a part
   starts to throw, or ends with two editors of its own, so that a
   `microtags` update cannot change this without my noticing.

## Implementation Decisions

### A host that lost a part

The owner chose on 2026-12-25 to accept the behaviour and document it,
and not to ask `microtags` for a host that never renders twice.

The behaviour comes from `microtags`, not from this repo's source. On
connect, `microtags` fills a host from its render function when a
single ref does not resolve, and treats what is left in the host as the
page's content. Without that it could only throw "missing refs". No
source change is needed here. What follows was observed on
`microtags` 0.1.15 and is what the documents and tests state:

- A move inside one task does not tear the host down, so nothing is
  rendered. A host without its toolbar, its editor or both stays that
  way.
- A host that is connected again after a lasting removal has one
  toolbar and one editor as children, whichever parts were taken out.
  The toolbar formats the new editor, and the forwarded attributes are
  on it. No error reaches the window.
- When the editor was taken out, the new editor is empty. The default
  value went with the old editor.
- When only the toolbar was taken out, the editor is a new node as
  well. The old editor is moved into it and read as text, as any
  unsupported content is (ADR-014). The typed text is the new editor's
  value and also its default value, so a form reset no longer returns
  to the authored text. Undo history and the selection are gone.
- An editor that the page moved elsewhere in the form stays a form
  field. Together with the rebuilt one, the form submits the name
  twice.

Documents:

- A new ADR, with the next number, records the decision: the two parts
  belong to the host, taking one out is unsupported, and a host that
  is connected again builds what is missing. It names the `microtags`
  rule it rests on and says that the bare twin cannot agree here, since
  a `<div>` around a twin renders nothing. It refers to ADR-014 for how
  the left-over editor is read, and to ADR-019, whose twin parity it
  does not change. `docs/adr/INDEX.md` gets the row.
- The README says the same in the section on unsupported content, in
  words a page author can act on: leave the toolbar and the editor
  where they are, and if you need the editor elsewhere, use a bare
  `<markdown-area>`.

### The named-element property

The skip on `wild-dom-named-element-clobbering` is removed. The
property then draws from every name, so its `-others` twin and the list
of names called upstream are deleted. No source change.

### Inherited keys on `Object.prototype`

- The skipped property `wild-dom-polluted-prototype` is deleted. Its
  reason has no open issue to name: upstream closed it as a limit.
  ADR-021 allows a skip only for an open fault in a dependency.
- The `-others` twin becomes the property, and takes the plain id
  `wild-dom-polluted-prototype`. It keeps its ten keys, which leave out
  `value`, `writable`, `get` and `set`, and it draws `null` as a value
  again. All ten keys pass with `null` on `microtags` 0.1.15.
- The README names the limit: a page with an enumerable `value`,
  `writable`, `get` or `set` key on `Object.prototype` is not
  supported, and the element is not defined there. It says that the
  limit is that of `microtags` and of `@preact/signals-core`, and that
  any other inherited key is supported.
- No test asserts that the four keys fail. That would pin a fault of a
  dependency.

### Notes for agents

`AGENTS.md` says the suite skips three tests on Chromium. After this it
skips one, the `tapout` run with no assertion. The note is corrected. A
note is added that a host with a missing part is rebuilt by `microtags`
on a connect after a lasting removal, and that
`window.__chaos.rendered(el)` is how a chaos page checks the result.

### What does not change

No file in `src/` changes. No dependency version changes. The archived
reports are not edited.

## Testing Decisions

A good test here does what a page does (remove a node, move a host,
click a button, submit a form) and checks what the page can observe:
which nodes are children of the host, the editor's `value` and
`defaultValue`, `FormData`, and errors on the window. No test reads the
text of rendered HTML, a CSS value or the docs.

Every test in this spec pins behaviour that already holds, so each one
passes when it is written. Each has to be shown to fail against a
broken copy, as `AGENTS.md` describes: copy `src` and the test to a
directory in `.redeye/`, break the copy, and run the test there. For
the rebuilt host, a copy whose render function writes no editor is
enough.

Two existing seams are used, and no new one.

- **Browser element seam** (`test/index.ts`, in `npm test`). The moves
  area gains the rule the README states: for the toolbar, the editor
  and both taken out, a move inside one task leaves the host as it was,
  and a reinsert after a lasting removal gives one toolbar and one
  editor, a Bold click that formats and fires one `input`, and the
  forwarded attributes on the editor. Prior art: "a reinsert keeps the
  toolbar and the editor" and "a clone of a rendered host is not
  rendered again" in `test/browser/moves.ts`, with `mount()`, `press()`
  and `typeText()` from `test/browser/_helpers.ts`.
- **Chaos regression seam** (`test/chaos/`, `npm run test:chaos`).
  - A property restates the archived report with drawn steps: which
    part is taken out, whether it is removed or moved elsewhere in the
    form, whether text was typed first, and how the host then moves.
    After a lasting removal `window.__chaos.rendered(el)` is true and
    `__chaos.errors` is empty. After a move inside one task the host's
    children are what the page left. Its id is
    `missing-part-is-rebuilt`. It belongs with the rerender properties
    and uses `lab.move()` with `wait`, `lab.settle()` and `lab.read()`
    from `test/chaos/rerender/lab.ts`. Prior art:
    `post-capture-changes-survive-rerender` in
    `test/chaos/rerender.test.ts`.
  - `wild-dom-named-element-clobbering` and
    `wild-dom-polluted-prototype` run with no skip, as decided above.
    Prior art is the two properties themselves, in
    `test/chaos/wild-dom-fresh.test.ts`.

The properties run on Chromium and on WebKit. `npm test`, and
`node --test test/chaos/wild-dom-fresh.test.ts test/chaos/rerender.test.ts`
on both engines, must exit 0.

## Out of Scope

- A host that never renders twice. That needs a change in `microtags`,
  and the owner chose not to ask for it.
- Making the four inherited keys work. `microtags` ADR-019 records why
  it cannot.
- The `tapout` fault behind the one skip that stays. Its issue is open
  at `~/code/tapout/.scratch/md-input-chaos-faults/issues/`.
- The nine issues filed in `~/code/web-component`. This repo no longer
  depends on that package.
- The three release-order faults that ADR-020 accepts.
- Editing or restoring anything in `.scratch/archive/faults/`.

## Further Notes

How the 127 archived reports stood on 2026-12-25, on Chromium:

| State | Reports |
| --- | --- |
| A test with the report's id runs and passes | 73 |
| Restated under new ids, which pass | 5 |
| Test deleted with the code it described | 41 |
| Accepted in ADR-020, test deleted | 3 |
| Skipped for an open `tapout` issue | 1 |
| Skipped, upstream fixed it (this spec) | 1 |
| Skipped, upstream made it a limit (this spec) | 1 |
| Reproduces, no test and no record (this spec) | 1 |
| Timed out in the full run, see below | 1 |

The 41 are: 11 about the `example` attribute, 11 about slotted
children, 9 `wild-*` reports about child elements (now in the README
under unsupported content), 5 about the public `render()`, connect
recovery and the old observer, 4 about the `web-component` base class,
and 1 about the hiding rule. The 5 restated ones are the three
`published-types-resolve` reports, the CommonJS report and the mutant
test.

The full run had 222 tests: 216 passed, 3 were skipped and 3 failed.
The three failures were `green-test-run-means-assertions-ran`, its
`-prompt` test and the anchor that needs both. Each case of those is a
whole `npm test`, the run took 67 minutes on a loaded machine, and the
first stopped at 599 of its 600 seconds with "npm test was killed". That
is the load limit `AGENTS.md` describes, not a fault in the element.

The report ids in this spec are file names in
`.scratch/archive/faults/`. Their line references point at the scaffold
that the rewrite deleted.
