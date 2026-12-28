# 04: The chaos files follow the pressed state

**What to build:** The chaos suite is a regression suite outside
`npm test`. After tickets 01 and 02 the toolbar's `setup` has a new
step and every built-in button has a new attribute. After this ticket
every chaos file that those changes touched says what the code now
does, and passes on Chromium and on WebKit. No property is added.

See the chaos regression seam under "Testing Decisions" in
`.scratch/toolbar-active-state/spec.md`.

**Blocked by:** 01, 02

**Touches:** `test/chaos/tooling.test.ts` (`MUTANTS`), and whichever of
these compare the toolbar's markup or attributes:
`test/chaos/serialization.test.ts` (`Model`),
`test/chaos/serialization-tree.test.ts`,
`test/chaos/rerender-round-trip.test.ts`, `test/chaos/rerender/lab.ts`,
`test/chaos/host-env/page.ts`, `test/chaos/load-timing/lib.ts`,
`test/chaos/wild-env/kit.ts`, `test/chaos/bombadil/ops.html`

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Every mutant in `tooling.test.ts` applies to the current source
      text and type-checks. The mutant "toolbar not wired" still
      breaks what its name says.
- [ ] Every chaos file that reads the markup or the attributes of a
      toolbar or its buttons expects `aria-pressed` on each command
      button, where it compares them at all.
- [ ] `serialization.test.ts` models the toolbar as it is now, if its
      `Model` covers the buttons.
- [ ] `npx tsc --noEmit --noUnusedLocals -p test/chaos` reports nothing
      new.
- [ ] Each chaos file that this ticket changed passes with
      `node --test test/chaos/<name>.test.ts` on Chromium, and with
      `CHAOS_BROWSER=webkit` on WebKit.
- [ ] `tooling.test.ts` passes on Chromium.
- [ ] The files this ticket changed are named in a comment at the
      bottom of this file, with the result of each run.
- [ ] `npm test` exits 0.

## Notes

- Find the files first: search `test/chaos` for the toolbar's markup,
  for `aria-` and for `tabindex`. The list under "Touches" is where
  those words are today, not a list of files that must change. A file
  that compares a host with its bare twin through the editor only
  needs no change.
- A property that fails may show a real fault in `src/`. Fix it there,
  with a test at a browser seam in `npm test` that fails first. Skip a
  property only for a fault inside a dependency, as `AGENTS.md` says.
- `tooling.test.ts` takes over ten minutes. Run groups of its tests at
  the same time with `--test-name-pattern`, each in its own process.
- A mutant has to type-check, or the compiler rejects it before any
  suite runs.
- `copyRepo()` copies what `git ls-files` lists. `git add` new files
  before a run.
- On a loaded machine a property can fail with a `page.goto` timeout
  and "unconfirmed failure". Run the file again, and once with another
  `CHAOS_SEED`, before you look for a fault.
- Hegel shrinks a failure for minutes. To see one soon, run one test
  id under `timeout` with a small `CHAOS_CASES`.
- The whole suite is run in ticket 09. Here, run the changed files.
