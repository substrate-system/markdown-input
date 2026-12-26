# 12: The whole chaos suite is green

**What to build:** The last check of the feature. With every other
ticket merged, the whole chaos suite runs once on Chromium and once on
WebKit and passes, and so do `npm test`, the linter and stylelint. What
a run finds is fixed here.

See the last paragraph of "Testing Decisions" in
`.scratch/md-toolbar/spec.md`.

**Blocked by:** 02, 03, 04, 07, 10, 11

**Touches:** `test/chaos/` (whatever a run shows), `src/` (only for a
fault that a run finds), `AGENTS.md` (what the runs taught)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] `npm run test:chaos` exits 0 on Chromium.
- [ ] `CHAOS_BROWSER=webkit npm run test:chaos` exits 0.
- [ ] The only skipped tests are the ones `AGENTS.md` lists for each
      engine, plus any that ticket 11 skipped for a fault in a
      dependency, each with its reason.
- [ ] `npm test` exits 0.
- [ ] `npm run lint` and `npx stylelint src/*.css` exit 0.
- [ ] A fault that a run found in `src/` is fixed there, with a test at
      a browser seam in `npm test` that failed before the fix.
- [ ] The summary of each run (tests, passes, failures, skips, engine)
      is in a comment at the bottom of this file.

## Notes

- Run `npm install` first. A ticket adds a dev dependency in its own
  worktree, and `test:types` reports TS2307 in `test/chaos/bombadil/`
  when `@antithesishq/bombadil` is missing.
- One engine takes 30 to 50 minutes, and `tooling.test.ts` decides
  that. Do not put a time limit on a whole `npm test` run inside a
  chaos test.
- When a property times out, Hegel's report is cut off and the example
  it prints may come from an overlap. Find the limit before you read
  the example.
- A failure with "unconfirmed failure: failed 0 of 10 replays" is
  machine load. Run the file again, and once with another `CHAOS_SEED`.
- Skip a property only for a fault inside a dependency, as `AGENTS.md`
  says, and keep an `-others` twin running.
- No new property is asked for. If the standalone toolbar proves
  fragile, say so in a comment here. That is a follow-up spec.
