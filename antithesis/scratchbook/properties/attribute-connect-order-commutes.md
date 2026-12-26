# attribute-connect-order-commutes

## What led here
`handleChange_example` (`src/index.ts:92-99`) writes to `this.qs('p')`, the
first descendant `<p>`. For parsed markup the browser calls
`attributeChangedCallback` before `connectedCallback`, when the only `<p>`
is an authored one. The comment at 85-87 assumes there is "nothing to query
yet".

## Property
Setting `example` before the element connects and setting it after produce
the same DOM, and in neither order is an authored `<p>` rewritten.

## Failure scenario
`<md-input example="X"><p>mine</p></md-input>` upgraded after parse: "mine"
is overwritten by "X" before capture and is unrecoverable.

## Evidence (ran it)
Same `run.cjs`.
- Attribute in markup: heading `<p>X</p>` and slotted `<li><p>X</p></li>`.
- Attribute set after upgrade: heading `<p>X</p>`, slotted
  `<li><p>mine</p></li>`.

Current code: VIOLATES. Also seen in sut-analysis.md ("Attribute callback
before connect"). Text versus HTML interpretation of the value is a
separate concern; use plain alphanumeric values here so it does not mix in.

Also run (`/private/tmp/claude-501/s/193664394812/scratchpad/exp-oq-a/run3.cjs`, element already defined):

- `innerHTML` insertion of the same markup: `mine` overwritten.
- Created detached with `<p>mine</p>`: set-then-append overwrites "mine",
  append-then-set keeps it.
- Created detached with no children: both orders give the same DOM.

The difference therefore needs an authored `<p>` present when the handler
runs. With the definition in place before the parser reaches the tag, the
handler runs with no children and the authored `<p>` survives (outside the
list).

## Implementation notes
Needs only operation sequences: {parse with attribute, create then
setAttribute then append, append then setAttribute}. No fault timing.

## Suggested assertions (all MISSING, per existing-assertions.md)
- Workload: `assertAlways(authoredPText === original && heading === value,
  'example attribute ordering does not rewrite authored paragraphs')`.
- SUT side: `assertUnreachable('handleChange_example wrote to an authored
  paragraph')` where the queried `p` exists but this instance has not
  rendered yet. That needs a rendered flag, which does not exist today.

## Open Questions

- Is an authored `<p>` child legitimate input? Nearly any prose is
  paragraphs, but if a rewrite stops reading authored elements the
  authored-content half of the property becomes vacuous.
  `(needs human input)`

### Investigation Log

#### Is an authored `<p>` child legitimate input?

- Examined: README (its "Example", "Attributes" and "Events" sections are
  placeholders), `docs/GLOSSARY.md`, ADR-003, ADR-004, comments in
  `src/index.ts`, `example/`, `test/`.
- Found: the docstring at `src/index.ts:38-41` says authored light DOM
  children are captured, with no restriction by element type. The handler
  comment (`:81-87`) treats the `<p>` it queries as the component's own.
- Not found: any list of allowed children, or any use of the `example`
  attribute beyond the scaffold.
- Conclusion: `(needs human input)`.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Wildcard W6: priority rationale restated as severity and narrowness of the trigger. Whether the scaffold stays is carried by the open questions, not by the priority.
