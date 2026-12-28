# 09: The whole chaos suite is green

**What to build:** The last check of the feature. With every other
ticket merged, on the editor's new release, the whole chaos suite runs
once on Chromium and once on WebKit and passes, and so do `npm test`,
the linter and stylelint. What a run finds is fixed here, and the docs
get a last check against what was built.

See the last paragraph of "Testing Decisions" in
`.scratch/toolbar-active-state/spec.md`.

**Blocked by:** 02, 03, 04, 05, 07, 08

**Touches:** `test/chaos/` (whatever a run shows, and
`tooling.test.ts` `MUTANTS`), `src/` (only for a fault that a run
finds), `AGENTS.md` (what the work taught), `docs/GLOSSARY.md`,
`docs/adr/ADR-025-<slug>.md` (only if what was built differs)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Every mutant in `tooling.test.ts` applies to the current source
      text and type-checks.
- [ ] `npm run test:chaos` exits 0 on Chromium.
- [ ] `CHAOS_BROWSER=webkit npm run test:chaos` exits 0.
- [ ] The only skipped tests are the ones `AGENTS.md` lists for each
      engine, each with its reason.
- [ ] No chaos property was added.
- [ ] `npm test` exits 0.
- [ ] `npm run lint` and `npx stylelint src/*.css` exit 0.
- [ ] A fault that a run found in `src/` is fixed there, with a test
      at a browser seam in `npm test` that failed before the fix.
- [ ] `AGENTS.md` has what tickets 06 to 08 taught, under "Source and
      browser suite".
- [ ] "Format", "Active" and "Pending format" in `docs/GLOSSARY.md`,
      and ADR-025, agree with what is built.
- [ ] The summary of each run (tests, passes, failures, skips, engine)
      is in a comment at the bottom of this file.

## Notes

- Run `npm install` first, so that `node_modules` has the editor's
  release that ticket 06 named.
- The editor's release changes what some commands do, such as a press
  at a bare caret. A host and its bare twin run the same editor, so
  most properties compare like with like. Look first at the ones that
  format through the toolbar on one side and through `format()` on the
  other, such as `useEditor()` in `test/chaos/wild-env/kit.ts`, and at
  the Bombadil specs, whose clicks on toolbar buttons now change
  `aria-pressed` and the toolbar's `active` between host operations.
- A property that compares all attributes of a host's toolbar with
  what the page left has to allow for `active`, which follows the
  selection.
- One engine takes 20 to 50 minutes, and `tooling.test.ts` decides
  that. Do not put a time limit on a whole `npm test` run inside a
  chaos test.
- When a property times out, Hegel's report is cut off and the example
  it prints may come from an overlap. Find the limit before you read
  the example.
- A failure with "unconfirmed failure: failed 0 of 10 replays" is
  machine load. Run the file again, and once with another
  `CHAOS_SEED`.
- Skip a property only for a fault inside a dependency, as `AGENTS.md`
  says, and keep an `-others` twin running. A fault in the editor's
  release gets an issue file in the `markdown-area` repo.
- If the active state proves fragile under the suite, say so in a
  comment here. A new property for it is a follow-up spec.
