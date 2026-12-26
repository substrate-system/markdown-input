# test-suite-rejects-broken-component

## What led here
sut-analysis.md reports that the only test passes with `define()` removed.
`test/index.ts:5-14` asserts that `document.querySelector` finds a tag the
test itself inserted. An undefined `<md-input>` satisfies that.

This is separate from `green-test-run-means-assertions-ran`. There the
assertion never runs. Here it runs, passes, and says nothing about the
component. Fixing the runner leaves this one violated.

## Property
For each component mutant in a fixed list, the project's test command
exits non-zero.

## Evidence (ran it)
Scratch copy of `src/` and the patched runner copy (`exp-pd-wildcard/r`).

| Mutant of src/index.ts | Exit |
|---|---|
| none (control) | 0 |
| `MarkdownInput.define()` removed (111) | 0 |
| `render` body emptied (102-107) | 0 |
| `super.connectedCallback()` removed (59) | 0 |
| attribute DOM update removed (98) | 0 |
| capture returns empty strings (54) | 0 |
| connect schedules a throw after 1500 ms | 0 |

Six of six mutants survive. The last is also cut off by the auto-finish
window. sut-analysis.md records that a synchronous throw in `render` is
caught, through the page error listener rather than an assertion.

Current state: VIOLATED.

## Instrumentation (all MISSING, per existing-assertions.md)
- Workload: apply one mutant to a scratch source tree, run the test
  command, `assertAlways(exit !== 0, 'project tests reject a broken
  md-input', {mutant})`.
- Also run the unmutated control. A suite that always fails would satisfy
  the assertion above.

## Angle
Deterministic. No fault timing is needed, so a plain mutation script in CI
is the cheaper home. It is in the catalog because it measures whether the
other properties would be noticed if they regressed outside Antithesis.

## Open Questions

- Which mutants must be killed? If the scaffold rendering is about to be
  replaced, only "never defined" and "renders nothing" outlive the
  rewrite, and the list should start with those two. `(needs human
  input)`
- Will the planned `@hegeldev/hegel` tests replace this test? If so, point
  the mutant list at them instead. `(needs human input)`

### Investigation Log

#### Which mutants must be killed?

- Examined: README, ADR-008, `docs/GLOSSARY.md`, `test/index.ts`,
  `src/index.ts` comments.
- Found: ADR-008 says tests run in a real browser because a suite that
  passes wrongly is "worse than no suite". It states no coverage goal.
- Not found: a list of behaviors the tests must protect.
- Conclusion: needs human input.

#### Will the planned `@hegeldev/hegel` tests replace this test?

- Examined: `WIP.md`, `package.json`, `test/`.
- Found: `WIP.md` says a property list is being generated with hegel.
  `test/` holds only `index.ts`; nothing imports hegel.
- Not found: whether hegel tests will replace or join the current test.
- Conclusion: needs human input.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability practicality note: throttling can fail the control run; treat that as inconclusive.
