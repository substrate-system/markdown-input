# 11: The chaos files follow the new toolbar

**What to build:** The chaos suite is a regression suite outside
`npm test`. It still describes the toolbar as a `<span>` inside the
host, the package as two entries, and the build as a fixed number of
tool calls. After this ticket every chaos file that the toolbar change
touched says what the code now does, and passes on Chromium and on
WebKit. No property is added.

See the chaos regression seam under "Testing Decisions" in
`.scratch/md-toolbar/spec.md`.

**Blocked by:** 05, 06, 08, 09

**Touches:** `test/chaos/harness/browser.ts` (`__chaos.rendered`),
`test/chaos/bombadil/lab.ts`, `test/chaos/host-env/page.ts`,
`test/chaos/load-timing/lib.ts`,
`test/chaos/editor-forms-surface.test.ts`,
`test/chaos/rerender-round-trip.test.ts`, `test/chaos/harness.test.ts`,
`test/chaos/wild-env-late.test.ts`, `test/chaos/serialization.test.ts`
(`Model`), `test/chaos/tooling.test.ts` (the mutants),
`test/chaos/tooling/lib.ts`, `test/chaos/package.test.ts` (`MINIFIED`,
`ENTRIES`, the `-conditions` and `-partial` tests),
`test/chaos/package-types.test.ts` (`ENTRIES`, the stylesheet imports)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `window.__chaos.rendered(el)` is true for a host with one
      `<md-toolbar>` and one editor as children, and false for a host
      whose first child is another element with `role="toolbar"`.
- [ ] Every selector for the toolbar in `test/chaos` matches
      `md-toolbar`, not a role.
- [ ] Every mutant in `tooling.test.ts` applies to the current source
      text and type-checks. The mutants "renders nothing" and "toolbar
      not wired" still break what their names say.
- [ ] The literal lists in `package.test.ts` and `package-types.test.ts`
      hold the two toolbar entries, their four minified files and the
      two toolbar stylesheets.
- [ ] The `-partial` test in `package.test.ts` fails the build at every
      step that `build:steps` now has, with the right call numbers.
- [ ] The check that every build exports the element and nothing else
      names the toolbar exports that each build now has.
- [ ] `serialization.test.ts` models the `for` and `disabled` attributes
      that `<md-input>` writes on its toolbar, if its `Model` covers
      the toolbar.
- [ ] `npx tsc --noEmit --noUnusedLocals -p test/chaos` reports nothing
      new.
- [ ] Each chaos file that this ticket changed passes with
      `node --test test/chaos/<name>.test.ts` on Chromium, and with
      `CHAOS_BROWSER=webkit` on WebKit.
- [ ] The load-timing files pass on both engines, so a click formats the
      served editor after `src/adopt.ts` replaced the rendered parts.
- [ ] `npm test` exits 0.

## Notes

- A property that fails may show a real fault in `src/`. Fix it there,
  with a test at a browser seam in `npm test` that fails first. Skip a
  property only for a fault inside a dependency, with a reason that
  names an issue file in that package's repo, as `AGENTS.md` says.
- The host carries `role="toolbar"`, so many role selectors still match
  by luck. Change them anyway, so that the suite tests the element.
- `tooling.test.ts` takes over ten minutes. Run groups of its tests at
  the same time with `--test-name-pattern`, each in its own process.
- If ticket 01 gave `test:browser` an `--html` page, check
  `LAST_STEP`, `LAST_SUITE` and `EARLIER_SUITES` in
  `test/chaos/tooling/lib.ts` against the scripts in `package.json`.
- Tools in `.bin` are counted per call, so a new `esbuild` or
  `lightningcss` call moves the numbers after it.
- `copyRepo()` copies what `git ls-files` lists. `git add` new files
  before a run.
- On a loaded machine a property can fail with a `page.goto` timeout
  and "unconfirmed failure". Run the file again, and once with another
  `CHAOS_SEED`, before you look for a fault.
- Hegel shrinks a failure for minutes. To see one soon, run one test id
  under `timeout` with a small `CHAOS_CASES`.
- The whole suite is run in ticket 12. Here, run the changed files.
