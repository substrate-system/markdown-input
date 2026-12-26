# Slotted element round-trip fidelity

## What led here

`connectedCallback` (`src/index.ts:52-56`) serializes each element child
with `outerHTML`; `render` (`src/index.ts:101-108`) concatenates those
strings inside `<li>` and assigns `innerHTML`. Every authored element is
therefore serialized and re-parsed in a different parsing context
(`li` inside `ul`). HTML serialization is not a faithful inverse of HTML
parsing, and the DOM can hold trees that markup cannot express. The
docstring at `src/index.ts:38-41` says the field holds the children "as
they were authored".

## Property statement

After first render there is one `ul > li` per authored element child, in
order, and each `li` holds exactly one element that `isEqualNode` a
`cloneNode(true)` of the child taken before the element connected.

## Observed (ran it, headless Chromium rev 1255, built bundle)

Elements were built with DOM APIs on a detached `<md-input>`, snapshotted,
then connected. Violations seen (content of the resulting `li`s):

| Authored child | Result |
|---|---|
| `tr`, `td`, `caption` with text `x` | bare text `x`, element gone |
| `li` with text | an empty `li` plus a sibling `li` holding `x` |
| `pre` with text `\n\nhello` | `\nhello` |
| `textarea` with text `\nhello` | `hello` |
| `p` containing `div` (DOM-built) | `p`, `div`, `p` (three siblings) |
| `a` containing `a` (DOM-built) | two sibling anchors |
| `plaintext` followed by `b` | the `plaintext` swallows the template's own closing tags |

Unchanged in the same run: `option`, plain `input`, `textarea` with
ordinary text, checkbox without state, `noscript`, `form > input`, an SVG
`circle` compared by markup only.

Repeated generations: a `pre` authored with text `\n\n\nx` read `\n\nx`
after first render and `x` after one `body.innerHTML = body.innerHTML`
reparse. Loss accumulates per serialize and parse cycle until no leading
newline is left.

Script: exp-pd-data-integrity/run.mjs and run2.mjs in the session
scratchpad (temporary).

## Reachability by authoring route

- Writable in plain page markup: `<li>` children of `<md-input>`, and
  `pre` or `textarea` with leading blank lines.
- Needs DOM APIs (framework rendering): `tr`/`td` directly in the element,
  `div` inside `p`, nested anchors. The HTML parser would not build these
  from page markup.

## Not checked

The SVG and MathML namespace case: the authored `circle` was created with
`createElementNS` outside any `<svg>`, and re-parsing outside `<svg>`
yields an HTML-namespace element with identical markup. `isEqualNode`
would tell them apart; markup comparison did not. From reading only.
Firefox and WebKit were not run.

## Verdict

Violated by the current code.

## Instrumentation (all MISSING, per existing-assertions.md)

Workload side: `assertAlways(equal, 'md-input: each slotted element is
equal to its authored snapshot', {tag, before, after})` after first render.
SUT side, optional: in `render`, after the `innerHTML` assignment, compare
the `li` count with `#slotted.length`:
`assertAlways(count === n, 'md-input: render yields one list item per
captured child')`. This catches the split and breakout cases without
knowing the authored tree.

## Open Questions

- Which child element types is the component meant to accept? If only
  phrasing or flow content, the `tr`/`li` cases move out of the generator
  and the property covers less; the newline and breakout cases remain.
  `(needs human input)`
- Will a rewrite move nodes instead of serializing them? If so this
  property should pass and becomes a regression guard.
  `(needs human input)`
- May the component relocate children at all? A child that is already
  active connects twice when moved into a wrapper, which
  slotted-child-activates-once forbids. `(needs human input)`
  (log: Evaluation refinements, below)

### Investigation Log

#### Which child element types is the component meant to accept?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/.
- Found: src/index.ts:38-41 and ADR-003 speak of the authored light DOM
  children without restricting element types. `render` wraps each in
  `li`, which limits what survives but is not stated as a rule.
- Not found: any accepted or rejected content model.
- Conclusion: `(needs human input)`. Until answered, the invariant covers
  every element child, as the code comment does.

#### Will a rewrite move nodes instead of serializing them?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/. `git log` for src/index.ts.
- Found: the README describes a markdown editor built on markdown-area,
  which the current code does not implement.
- Not found: any design for how children are to be carried over.
- Conclusion: `(needs human input)`.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W2 and W3: the property no longer requires a list item per child. That clause named scaffold structure and, with slotted-child-activates-once, could not be satisfied for children that are already active.
- Implementability I7.1 and I7.2: the snapshot is made with `importNode` into an inert document (a live clone re-fires handlers); both sides are normalized (adjacent text nodes compare unequal otherwise) and `template.content` is compared separately (`isEqualNode` ignores it).
- Fit 13: relabelled from "Deterministic check" to "Operation sequences only", since the inputs are generated.
- Wildcard W3 (ran, Chromium and WebKit): a minimal element that moves existing children into `ul > li` on upgrade makes a custom-element child connect twice with `append` and with `moveBefore`, against once in a `div` twin; `append` also reloads an iframe and drops focus. Not tried: every possible design. New open question added, needs human input.
