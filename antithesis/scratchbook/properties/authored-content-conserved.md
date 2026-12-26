# Authored content is conserved

## What led here

`src/index.ts:52-56` reads `this.children`, so text and comment nodes are
never captured, and `render` (`src/index.ts:101-108`) then replaces all
child nodes. `handleChange_example` (`src/index.ts:95-98`) writes into the
first `p` it finds, which before first render is an authored one. The
docstring at `src/index.ts:38-41` claims the authored children are kept.
For a markdown input, bare text is the natural payload.

This is the deterministic case, with the whole element present before it
renders. Children lost to parser timing are covered by
mid-parse-upgrade-conserves-content and definition-timing-confluence.

## Property statement

After first render of a fully parsed or fully built element, every authored
element and every non-whitespace text node is present inside the element
exactly once, in authored order, with its text unchanged.

## Observed (ran it, headless Chromium rev 1255, built bundle)

- `<md-input># hello</md-input>`: rendered template only, `# hello` gone.
- `a <b>b</b> c`: only `<b>b</b>` kept.
- `<md-input example="X"><p>mine</p></md-input>` upgraded after parse, or
  inserted with `innerHTML` after definition: the list item holds
  `<p>X</p>`; `mine` is gone. (With the definition in place before the
  parser reaches the tag, the authored `<p>` survives outside the list.)
- Detached element with authored `<p>mine</p>`, `el.example = 'over'`, never
  connected: `<p>over</p>`.

## Intent signals (not a statement of intent)

The README calls this "a web component for editing markdown text" that
"builds on markdown-area". The declared dependency
`@substrate-system/markdown-area` (0.0.5) documents that its default value
is the element's text content, as with `<textarea>`, with an optional
`<textarea>` child as a fallback. Nothing says `md-input` follows the same
convention; `src/index.ts` passes nothing to `markdown-area` and does not
import it. So the text clause rests on an assumption the owner has to
confirm. The element clause rests on the docstring at `src/index.ts:38-41`
and does not depend on it.

## Verdict

Violated by the current code.

## Instrumentation (all MISSING, per existing-assertions.md)

Workload: generate child lists mixing text, comments and elements, tag each
with a unique token, and assert
`assertAlways(everyTokenOnceInOrder, 'md-input: every authored node appears
exactly once after render', {missing, duplicated})`.
Needs only random content and operation sequences, no faults.
SUT side: at capture,
`assertAlways(noNonBlankTextChild, 'md-input: capture leaves no authored
text behind')`, evaluated over `this.childNodes` (valid only on the first
capture).

## Open Questions

- Is authored text meant to be the initial markdown value? If so this is the
  central property; if the component will accept element children only, the
  text clause drops out. `(needs human input)`
- Should comment nodes count? They carry no user data; this statement leaves
  them out. `(needs human input)`
- If children are consumed into a value, as `markdown-area` does with a
  fallback `<textarea>`, should this be restated over the value? An editor
  built that way would fail the property as written. `(needs human input)`
  (log: Evaluation refinements, below)

### Investigation Log

#### Is authored text meant to be the initial markdown value?

- Examined: `src/index.ts`, `README.md`, `docs/GLOSSARY.md`, ADR-001 to
  ADR-009, `WIP.md`, `CHANGELOG.md`, `package.json`, `example/`, `test/`,
  git log subjects, the README of the installed `markdown-area`.
- Found: README "editing markdown text" and "builds on markdown-area";
  `markdown-area` takes its default value from text content; the
  `src/index.ts:38-41` docstring speaks of "light DOM children" and the
  code reads `this.children` (elements only); ADR-003 says children are
  destroyed on re-render unless read first.
- Not found: any statement about what `md-input` does with authored text,
  or what its value is.
- Conclusion: `(needs human input)`. Family convention suggests text is the
  value, but no document says so for this element.

#### Should comment nodes count?

- Examined: same sources; `markdown-area` "Server rendering".
- Found: `this.children` excludes comments. The only meaningful comment in
  a sibling package (`<!--md-trimmed-->`) sits inside a `markdown-area`
  element, so `outerHTML` capture of that child would keep it.
- Not found: any meaning given to a comment that is a direct child of
  `md-input`.
- Conclusion: `(needs human input)`. The statement keeps excluding comments.

## Additional evidence (evaluation gap: re-entrancy)

Ran `/private/tmp/claude-501/s/193664394812/scratchpad/exp-gap-streaming/taskb.cjs`,
section B2, Chromium 1255 and WebKit 2388. A defined custom element slotted
first, middle or last among two other children acts on its host from its
`connectedCallback`, which runs inside the host's `innerHTML` assignment.
Hosts were created by `innerHTML`, built detached, or filled from a
template. Every text was tagged.

| Child's action | Content | Renders |
|---|---|---|
| move host once | every token once, in place | 2 |
| remove and re-append host | every token once | 2 |
| remove host | every token once, also after re-append | 1, then 2 |
| move host on every connect | every token once, then a stack overflow error | 22 (Chromium), about 1400 (WebKit) |

SATISFIED for a fully parsed or built element. By reading, the reason is
that capture completes before `innerHTML` is assigned, so the nested
render uses the same strings. This is a guard: an implementation that
captures lazily, or moves nodes instead of strings, could break it.

VIOLATED when the parser creates the host after both definitions: a child
that moves the host is still open, and loses its own text. That case is
outside this property ("fully parsed or fully built") and is covered by
`host-operations-during-streaming-conserve-content`.

Generator change: add a custom-element child that moves, removes, or
removes and re-appends its host once. Leave out the every-connect mover,
whose recursion the child causes.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability I6: the SUT-side capture check needs a has-rendered flag because `src/index.ts:52` is also taken on an empty reconnect.
- Wildcard W2: `node_modules/@substrate-system/markdown-area/README.md` (lines 162-216, 558-590) documents removing a fallback `<textarea>` and flattening element children into a value. An editor built that way would fail this property as stated. Examined: that README. Not found: any statement in this repo of what `md-input` does with children. New open question added, needs human input.
- Gap fill (coverage 13): the generator now includes a custom-element child that moves or removes its host once on connect. For fully parsed or built elements every token was present once (satisfied); the lossy variant, both elements defined before parsing, belongs to host-operations-during-streaming-conserve-content.
