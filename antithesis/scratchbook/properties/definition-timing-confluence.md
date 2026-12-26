# definition-timing-confluence

## What led here
`src/index.ts:46-59` captures `this.children` at whatever moment
`connectedCallback` happens to run, then `render` (101-108) replaces the
subtree. `#slotted` (52) is never recaptured once non-empty. The moment of
`connectedCallback` relative to the parser is decided by when
`MarkdownInput.define()` (111) runs, which is decided by script arrival.
The README and `src/index.ts:38-41` claim the authored children are
captured; nothing states that a script loading mode is required.

## Property
For fixed markup, the DOM under `<md-input>` once the document has loaded
is the same whether the definition ran before the tag was parsed, while
its children were arriving, or after the document was parsed.

## Failure scenario
- After parse: all children are wrapped in `<li>`.
- Between two children: earlier ones in `<li>`, later ones as direct
  children of the host, outside the rendered `<div>`.
- Before the tag: empty `<ul>`, all children outside it.
- A later move of a partially captured element re-renders from `#slotted`
  and removes the stray later children permanently.

## Evidence (ran it)
`/private/tmp/claude-501/s/193664394812/scratchpad/exp-pd-concurrency/run.cjs`,
headless Chromium 1255 shell, bundle from the throwaway build, async module
script in `<head>`, server flushing HTML in two chunks 400 ms apart.
Sent `<md-input><i>a</i>` then `<i>b</i></md-input>`. Result: `a` in `<li>`,
`<i>b</i>` after the `</div>`. After moving the host to another parent, `b`
was gone. The after-parse run of equivalent markup listed every child.
The before-tag case was re-run later (`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run2.cjs`): async
module, response split between `<body>` and `<md-input>`, gave an empty
`<ul>` with `<i>a</i>` outside the `<div>`.

Current code: VIOLATES.

## Implementation notes
- A plain `<script type="module">` is deferred, so it always runs after
  parse and cannot show this. The workload needs `async` module scripts,
  an injected module script or dynamic `import()`. A classic `<script src>`
  cannot load the shipped file (it is an ES module).
- Network faults delay packets; on a tiny page the whole HTML arrives in
  one segment. The file server should flush the HTML in several chunks
  with random pauses (or serve a padded page) so that faults and timing
  have a window to act on.
- Compare a normalized element tree (ignore inter-element whitespace)
  against a reference page that defines after parse.

## Suggested assertions (all MISSING, per existing-assertions.md)
- Workload: `assertAlways(tree === referenceTree, 'md-input DOM is
  independent of definition timing', {chunks, scriptMode, tree})`.
- In page: `assertSometimes(definedWhileLoading, 'md-input was defined
  while the document was still parsing')`, where the flag is
  `document.readyState === 'loading'` at the `customElements.define` call.
- SUT side: in `connectedCallback`, record `document.readyState` and
  `this.childNodes.length` for replay context.

## Open Questions

- Is definition before or during parsing a supported deployment? Matters
  because the README does not restrict script placement. If only deferred
  loading is supported, the property narrows to "documented loading modes"
  and the violation becomes a documentation gap. `(needs human input)`

## Reference DOM

Use the result of the README's deferred module form as the reference. It is
a comparison baseline, not a claim that the output is correct: its content
losses belong to authored-content-conserved. If the intended output changes,
only the reference changes.

## Additional evidence (focus: Wildcard)

Which load orders can the shipped bundle reach? Four authored children
flushed 150 ms apart, script delayed by D
(`exp-pd-wildcard/run.cjs`, section E3, Chromium 1255). Children captured:

| Script tag | D=0 | D=350 | D=1500 |
|---|---|---|---|
| `type=module` at end of body (README form) | 4/4 | 4/4 | 4/4 |
| `type=module` in head | 4/4 | 4/4 | 4/4 |
| `type=module async` in head | 0/4 | 2/4 | 4/4 |
| classic `<script src>` in head | not defined | not defined | not defined |

- The classic row fails with "Unexpected token 'export'":
  `dist/index.min.js` is ESM, so the implementation notes above do not
  serve the shipped file that way.
- The before-tag order is still reachable with the shipped file and no
  re-bundle: an async module with a chunked response that pauses before the
  tag, or a classic inline `import()` followed by a parser-blocking script
  (`exp-oq-a/run.cjs` section A: `loading`, tag not yet parsed). Inline
  `<script type="module" async>`, inline `import()` and an injected module
  script also capture mid-parse. Inline module without `async` is deferred.
- With the README's deferred form, delay alone did not change the result.
  A workload that uses only that form would pass this property and every
  other parse-order property without testing them.

To make that visible, add three separate checks (all MISSING), evaluated
where the workload records the parse state at definition:
`assertSometimes(definedBeforeTag, 'md-input defined before its tag was
parsed')`, `assertSometimes(definedMidChildren, 'md-input defined while its
children were being parsed')`, `assertSometimes(definedAfterParse,
'md-input defined after parsing finished')`.

### Investigation Log

#### Is definition before or during parsing a supported deployment?

- Examined: README ("Use", "pre-built", FOUCE section), ADR-006, ADR-007,
  ADR-008, comments in `src/index.ts`, `example/`, `vite.config.js`.
- Found: the README shows a bare `import` ("Just import, then use the tag")
  and a `type="module"` script at the end of `<body>`. It restricts neither
  placement nor `async`. ADR-006 treats the element as inert until defined.
  The comment at `src/index.ts:49-51` assumes the parser has added children
  by the time of `connectedCallback`, which holds only for a late
  definition. The shipped file reaches the early orders through async
  module, inline `import()` and injected scripts.
- Not found: any list of supported or unsupported load modes.
- Conclusion: `(needs human input)`.

#### Should the reference DOM be the after-parse result?

- Examined: README load forms; the property statement.
- Found: the after-parse result is what the documented form produces at
  every delay tried. Confluence only needs one fixed baseline; correctness
  of that baseline is checked by another property.
- Not found: a statement of the intended output.
- Conclusion: resolved as a catalog choice, see "Reference DOM". Removed
  from Open Questions.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Fit 4 and 12, implementability I7.7: the equality check is now gated on an end-of-document sentinel, a finished response and a defined element, and the order anchors are derived from the server split offset. Without the gate an injected stall reports a false violation.
- Fit 1: responses must be served `no-store` (or each load uses a fresh context). Chromium fetched the script once across four navigations.
