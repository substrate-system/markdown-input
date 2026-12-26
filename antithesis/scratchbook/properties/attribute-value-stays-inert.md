# attribute-value-stays-inert

## What led here
`render` interpolates `this.example` into `innerHTML` (src/index.ts:103).
`handleChange_example` writes the same value with `textContent`
(src/index.ts:98). One value has a text meaning on one path and a markup
meaning on the other. sut-analysis F3.

## Invariant
For any string set on `example`, after any sequence of connect, move,
clone, reparse and attribute writes, the component subtree holds no
element derived from that string, and the `<p>` text equals the value.

A single-call check passes: setting the value on a connected element is
inert. The failure needs a later render, so the check must run after
every step of a sequence.

## Paths that turn a stored value into markup
- move or remove/append: `connectedCallback` -> `super` -> `render`
- `cloneNode(true)`: new instance renders with the copied attribute
- ancestor `innerHTML` reassignment: same, via reparse
- upgrade of parsed markup carrying the attribute (first render)

## What was run
Throwaway bundle `sut-copy/dist/index.min.js`, headless Chromium
(revision 1255), script
`scratchpad/exp-pd-security/run.mjs`. Probe: an `img` with `data:,` src
and an `onerror` counter. For each of move, clone, reparse: after
`setAttribute` the counter was 0 and there was no `img`; after the second
operation the counter was 1 and one `img` existed.

Current code: VIOLATED (observed).

## Instrumentation (all MISSING, per existing-assertions.md)
- SUT: at the end of `render` (src/index.ts:101-108),
  `assertAlways(p.textContent === (this.example ?? 'example') &&
  p.childElementCount === 0, 'example value renders as text only', ...)`.
  Note that `this.querySelector('p')` must address the component's own
  `<p>`, not one in slotted content.
- Workload, after every operation:
  `assertAlways(hit === 0, 'md-input: a probe carried in the example
  value never executed')`, where `hit` is a global counter the probe
  increments. Displayed-text equality is asserted by
  example-text-matches-attribute.md.
- SUT, search guidance: `assertReachable('re-render with a
  markup-significant example value')` when the value contains `<`.

## Open Questions
- Is `example` meant to accept HTML? Matters because if rich markup is
  intended, the handler (textContent) is the wrong path and the invariant
  becomes "both paths agree" with sanitizing left to the host. If text,
  the invariant stands as written. No doc or comment in the repo says
  which. `(needs human input)`
- Will `example` survive a rewrite? If not, the invariant carries over to
  whichever attribute replaces it (value, placeholder).
  `(needs human input)`

### Investigation Log

#### Is `example` meant to accept HTML?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/.
- Found: no statement that the value is text or HTML. ADR-004 and
  src/index.ts:23-36 call it a reflected string attribute, which is a
  type and says nothing about markup. The code gives two signals that
  disagree: `render` interpolates it unescaped (src/index.ts:103) and
  `handleChange_example` writes it with `textContent` (src/index.ts:98).
  The default value is the plain word `example`.
- Not found: any statement of intent.
- Conclusion: `(needs human input)`.

#### Will `example` survive a rewrite?

- Examined: README.md (its "Attributes" section is the unfilled
  placeholder `<all attributes here>`), docs/adr/, docs/GLOSSARY.md, the
  comments in src/index.ts, package.json, CHANGELOG.md (no entries),
  WIP.md, test/, example/. `git log` for src/index.ts.
- Found: the README describes a markdown editor built on markdown-area,
  which the current code does not implement. `example` is a literal in
  the initial template commit.
- Not found: any document that plans a rewrite, or that keeps or removes
  the attribute.
- Conclusion: `(needs human input)`.

## Evaluation refinements (2026-12-23)

Changes applied to this property after the evaluation pass (see
`evaluation/synthesis.md`). Where this section differs from the text
above it, this section and the catalog entry are current.

- Implementability table: the SUT-side check must select the template paragraph, not the first `p`.
- Implementability I7.1: `cloneNode` in the live document re-fires `img onerror`, so snapshots must not be live clones, and the probe is read after async handlers have run.
